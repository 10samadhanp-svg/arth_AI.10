import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { AUDIO_DAILY_LIMIT, bumpDailyUsage } from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import { generateSpeechWithGeminiTts } from "@/lib/ai/gemini";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/ai/schemas";
import { buildTutorSpeechText } from "@/lib/audio/tts-text";

const audioGenerateRequestSchema = z.object({
  messageId: z.string().uuid("Invalid message ID."),
});

const SIGNED_URL_TTL_SECONDS = 3600;

function normalizeLanguage(value: unknown): SupportedLanguage {
  return SUPPORTED_LANGUAGES.includes(value as SupportedLanguage)
    ? (value as SupportedLanguage)
    : "en";
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, audioGenerateRequestSchema);

    // Check message ownership (must belong to the signed-in user)
    const { data: message, error: msgError } = await supabase
      .from("messages")
      .select("id, conversation_id, role, content")
      .eq("id", body.messageId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (msgError) {
      console.error("Failed to load message for audio:", msgError);
      throw new ApiError("SERVER", "Could not load message.", true);
    }
    if (!message || message.role !== "assistant") {
      throw new ApiError("NOT_FOUND", "Tutor answer not found.", false);
    }

    // Load parent conversation to get document_id (for storage path) and language
    const { data: conv, error: convError } = await supabase
      .from("conversations")
      .select("id, document_id, language")
      .eq("id", message.conversation_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (convError) {
      console.error("Failed to load conversation for audio:", convError);
      throw new ApiError("SERVER", "Could not load conversation.", true);
    }
    if (!conv || !conv.document_id) {
      throw new ApiError("NOT_FOUND", "Conversation not found.", false);
    }

    const language = normalizeLanguage(conv.language);
    const speechText = buildTutorSpeechText(message.content, language);
    if (!speechText) {
      throw new ApiError(
        "VALIDATION",
        "This tutor answer has no readable text to speak.",
        false
      );
    }

    const ttsModel = process.env.GEMINI_TTS_MODEL?.trim() ?? "";
    const hash = createHash("sha256")
      .update(`v1|${body.messageId}|${language}|${ttsModel}|${speechText}`)
      .digest("hex")
      .slice(0, 32);

    const folder = `${user.id}/${conv.document_id}/audio`;
    const fileName = `${hash}.wav`;
    const storagePath = `${folder}/${fileName}`;

    // Return cached WAV without charging daily quota
    const { data: existingFiles } = await supabase.storage
      .from("documents")
      .list(folder, { search: fileName, limit: 10 });

    const alreadyCached = (existingFiles ?? []).some(
      (item) => item.name === fileName
    );

    if (alreadyCached) {
      const { data: cachedSigned, error: signErr } = await supabase.storage
        .from("documents")
        .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

      if (!signErr && cachedSigned?.signedUrl) {
        return NextResponse.json({
          audioUrl: cachedSigned.signedUrl,
          mimeType: "audio/wav",
          cached: true,
        });
      }
    }

    // Charge 1 of 10 daily audio generations only when generating new speech
    await bumpDailyUsage({
      userId: user.id,
      kind: "audio_tts",
      limit: AUDIO_DAILY_LIMIT,
    });

    const ttsResult = await generateSpeechWithGeminiTts({
      text: speechText,
      language,
    });

    if (!ttsResult.ok) {
      if (ttsResult.code === "AI_QUOTA") {
        throw new ApiError("AI_QUOTA", ttsResult.message, false);
      }
      if (ttsResult.code === "AI_BUSY") {
        return NextResponse.json(
          {
            error: {
              code: "AI_BUSY",
              message: ttsResult.message,
              retryable: true,
            },
          },
          { status: 503 }
        );
      }
      if (ttsResult.code === "NOT_CONFIGURED") {
        throw new ApiError("SERVER", ttsResult.message, false);
      }
      throw new ApiError("AI_BAD_OUTPUT", ttsResult.message, true);
    }

    const { error: uploadError } = await supabase.storage
      .from("documents")
      .upload(storagePath, ttsResult.wavBytes, {
        contentType: "audio/wav",
        upsert: false,
      });

    if (uploadError) {
      const msgLower = uploadError.message.toLowerCase();
      if (!msgLower.includes("already exists") && !msgLower.includes("duplicate")) {
        console.error("Failed to upload TTS WAV:", uploadError);
        throw new ApiError(
          "SERVER",
          "Could not save generated audio to storage.",
          true
        );
      }
    }

    const { data: signed, error: signError } = await supabase.storage
      .from("documents")
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    if (signError || !signed?.signedUrl) {
      console.error("Failed to sign TTS WAV URL:", signError);
      throw new ApiError(
        "SERVER",
        "Audio was created but could not be loaded. Please try again.",
        true
      );
    }

    return NextResponse.json({
      audioUrl: signed.signedUrl,
      mimeType: "audio/wav",
      cached: false,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
