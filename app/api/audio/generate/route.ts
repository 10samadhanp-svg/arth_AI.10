import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  AUDIO_DAILY_LIMIT,
  bumpDailyUsage,
  checkDailyQuotaAvailable,
} from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import { generateSpeechWithGeminiTts } from "@/lib/ai/gemini";
import {
  EXPLANATION_LEVELS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/ai/schemas";
import { buildTutorSpeechText, sanitizeForSpeech } from "@/lib/audio/tts-text";

const EXPLANATION_PARTS = [
  "localized",
  "simpleEnglish",
  "analogy",
  "takeaway",
  "original",
] as const;

const explanationAudioSchema = z.object({
  explanationId: z.string().uuid("Invalid explanation ID."),
  part: z.enum(EXPLANATION_PARTS).default("localized"),
  nodeId: z.string().trim().min(1).max(80).optional(),
});

const messageAudioSchema = z.object({
  messageId: z.string().uuid("Invalid message ID."),
});

const diagramComponentAudioSchema = z.object({
  diagramId: z.string().uuid("Invalid diagram ID."),
  componentId: z.string().trim().min(1).max(80),
  language: z.enum(SUPPORTED_LANGUAGES).optional().default("en"),
});

const diagramWalkthroughAudioSchema = z.object({
  diagramId: z.string().uuid("Invalid diagram ID."),
  walkthrough: z.literal(true),
  language: z.enum(SUPPORTED_LANGUAGES).optional().default("en"),
});

const documentLessonAudioSchema = z.object({
  documentId: z.string().uuid("Invalid document ID."),
  pageNumber: z.number().int().positive(),
  language: z.enum(SUPPORTED_LANGUAGES).optional().default("en"),
  level: z.enum(EXPLANATION_LEVELS).optional().default("simple"),
});

const audioGenerateRequestSchema = z.union([
  explanationAudioSchema,
  messageAudioSchema,
  diagramComponentAudioSchema,
  diagramWalkthroughAudioSchema,
  documentLessonAudioSchema,
]);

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

    let language: SupportedLanguage = "en";
    let speechText = "";
    let folder = "";
    let cacheKeyBase = "";
    let explanationToUpdate: { id: string; part: string } | null = null;

    if ("explanationId" in body) {
      // Saved Concept Bridge explanation (Section E contract)
      const { data: explanation, error: expError } = await supabase
        .from("explanations")
        .select("id, document_id, language, content")
        .eq("id", body.explanationId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (expError) {
        console.error("Failed to load explanation for audio:", expError);
        throw new ApiError("SERVER", "Could not load explanation.", true);
      }
      if (!explanation) {
        throw new ApiError("NOT_FOUND", "Explanation not found.", false);
      }

      const content =
        explanation.content && typeof explanation.content === "object"
          ? (explanation.content as Record<string, unknown>)
          : null;

      let text = "";
      if (body.nodeId && Array.isArray(content?.nodes)) {
        const node = (
          content.nodes as Array<{
            id?: string;
            label?: string;
            simpleExplanation?: string;
            howItWorks?: string;
            everydayExample?: string;
            keyTakeaway?: string;
          }>
        ).find((n) => n.id === body.nodeId);
        if (!node) {
          throw new ApiError("NOT_FOUND", "Concept node not found.", false);
        }
        const savedMapDetails =
          content.nodeDetails && typeof content.nodeDetails === "object"
            ? (
                content.nodeDetails as Record<
                  string,
                  {
                    simpleExplanation?: string;
                    howItWorks?: string;
                    everydayExample?: string;
                    extraBackground?: string | null;
                    keyTakeaway?: string;
                  }
                >
              )[body.nodeId]
            : undefined;
        const resolved = savedMapDetails ?? node;
        text = [
          node.label,
          resolved.simpleExplanation,
          resolved.howItWorks,
          resolved.everydayExample ? `Example: ${resolved.everydayExample}` : "",
          savedMapDetails?.extraBackground
            ? `Extra explanation: ${savedMapDetails.extraBackground}`
            : "",
          resolved.keyTakeaway ? `Key point: ${resolved.keyTakeaway}` : "",
        ]
          .filter(Boolean)
          .join(". ");
        language = normalizeLanguage(explanation.language);
      } else {
        const rawPart = content ? content[body.part] : null;
        text = typeof rawPart === "string" ? rawPart : "";
        language =
          body.part === "simpleEnglish" || body.part === "original"
            ? "en"
            : normalizeLanguage(explanation.language);
      }

      speechText = sanitizeForSpeech(text, language);
      if (!speechText) {
        throw new ApiError(
          "VALIDATION",
          "This explanation section has no readable text to speak.",
          false
        );
      }

      const docId =
        typeof explanation.document_id === "string" && explanation.document_id
          ? explanation.document_id
          : null;
      folder = docId ? `${user.id}/${docId}/audio` : `${user.id}/audio`;
      cacheKeyBase = body.nodeId
        ? `exp|${body.explanationId}|node|${body.nodeId}`
        : `exp|${body.explanationId}|${body.part}`;
      if (!body.nodeId && body.part === "localized") {
        explanationToUpdate = { id: body.explanationId, part: body.part };
      }
    } else if ("messageId" in body) {
      // Saved AI Tutor assistant message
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

      language = normalizeLanguage(conv.language);
      speechText = buildTutorSpeechText(message.content, language);
      if (!speechText) {
        throw new ApiError(
          "VALIDATION",
          "This tutor answer has no readable text to speak.",
          false
        );
      }

      folder = `${user.id}/${conv.document_id}/audio`;
      cacheKeyBase = `msg|${body.messageId}`;
    } else if ("documentId" in body) {
      // Saved Document Studio teaching board (or fallback to extracted page text)
      const { data: doc, error: docErr } = await supabase
        .from("documents")
        .select("id, title")
        .eq("id", body.documentId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (docErr) {
        console.error("Failed to verify document for audio:", docErr);
        throw new ApiError("SERVER", "Could not load document.", true);
      }
      if (!doc) {
        throw new ApiError("NOT_FOUND", "Document not found.", false);
      }

      language = normalizeLanguage(body.language);
      let rawText = "";

      const boardRes = await supabase
        .from("documents")
        .select("teaching_board")
        .eq("id", body.documentId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!boardRes.error && boardRes.data?.teaching_board) {
        const boardMap = boardRes.data.teaching_board as Record<
          string,
          {
            title?: string;
            explanation?: string;
            analogy?: string | null;
            example?: string | null;
            steps?: string[];
            takeaways?: string[];
          }
        >;
        const exactKey = `p${body.pageNumber}:${language}:${body.level}`;
        const saved = boardMap[exactKey];
        if (saved) {
          rawText = [
            saved.title ?? "",
            saved.explanation ?? "",
            ...(Array.isArray(saved.steps) ? saved.steps : []),
            saved.analogy ? `Analogy: ${saved.analogy}` : "",
            saved.example ? `Example: ${saved.example}` : "",
            ...(Array.isArray(saved.takeaways) ? saved.takeaways : []),
          ]
            .filter(Boolean)
            .join(". ");
        }
      }

      if (!rawText) {
        const { data: page } = await supabase
          .from("document_pages")
          .select("text")
          .eq("document_id", body.documentId)
          .eq("page_number", body.pageNumber)
          .eq("user_id", user.id)
          .maybeSingle();
        rawText = typeof page?.text === "string" ? page.text : "";
      }

      speechText = sanitizeForSpeech(rawText, language);
      if (!speechText) {
        throw new ApiError(
          "VALIDATION",
          "This page has no readable text to speak.",
          false
        );
      }

      folder = `${user.id}/${body.documentId}/audio`;
      cacheKeyBase = `doc|${body.documentId}|p${body.pageNumber}|${body.level}`;
    } else if ("walkthrough" in body) {
      // Full diagram guided narration walkthrough (read server-side)
      const { data: diagram, error: diagErr } = await supabase
        .from("diagrams")
        .select("id, document_id, title, analysis")
        .eq("id", body.diagramId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (diagErr) {
        console.error("Failed to load diagram walkthrough for audio:", diagErr);
        throw new ApiError("SERVER", "Could not load diagram.", true);
      }
      if (!diagram) {
        throw new ApiError("NOT_FOUND", "Diagram not found.", false);
      }

      const rawAnalysis = diagram.analysis as {
        narration?: Array<{ step: number; text: string }>;
      } | null;

      const steps = Array.isArray(rawAnalysis?.narration)
        ? rawAnalysis.narration
        : [];
      if (steps.length === 0) {
        throw new ApiError(
          "VALIDATION",
          "This diagram does not have guided narration steps yet.",
          false
        );
      }

      language = normalizeLanguage(body.language);
      const rawText = steps
        .map((s) => s.text.trim())
        .filter(Boolean)
        .join(" ");

      speechText = sanitizeForSpeech(rawText, language);
      if (!speechText) {
        throw new ApiError(
          "VALIDATION",
          "This walkthrough has no readable text to speak.",
          false
        );
      }

      folder = `${user.id}/${diagram.document_id}/audio`;
      cacheKeyBase = `diag-walk|${body.diagramId}`;
    } else {
      // Saved diagram component explanation (Mode 1 or Mode 2)
      const { data: diagram, error: diagErr } = await supabase
        .from("diagrams")
        .select("id, document_id, analysis")
        .eq("id", body.diagramId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (diagErr) {
        console.error("Failed to load diagram for audio:", diagErr);
        throw new ApiError("SERVER", "Could not load diagram.", true);
      }
      if (!diagram) {
        throw new ApiError("NOT_FOUND", "Diagram not found.", false);
      }

      const rawAnalysis = diagram.analysis as {
        components?: Array<{
          id: string;
          name: string;
          explanation?: string;
          sourceRef?: string;
        }>;
      } | null;

      const comp = rawAnalysis?.components?.find(
        (c) => c.id === body.componentId
      );
      if (!comp) {
        throw new ApiError("NOT_FOUND", "Component not found.", false);
      }

      language = normalizeLanguage(body.language);
      const rawText = [
        comp.name,
        comp.explanation ?? "",
        comp.sourceRef ? `Source: ${comp.sourceRef}` : "",
      ]
        .filter(Boolean)
        .join(". ");

      speechText = sanitizeForSpeech(rawText, language);
      if (!speechText) {
        throw new ApiError(
          "VALIDATION",
          "This component has no readable text to speak.",
          false
        );
      }

      folder = `${user.id}/${diagram.document_id}/audio`;
      cacheKeyBase = `diag|${body.diagramId}|${body.componentId}`;
    }

    const ttsModel = process.env.GEMINI_TTS_MODEL?.trim() ?? "";
    const hash = createHash("sha256")
      .update(`v1|${cacheKeyBase}|${language}|${ttsModel}|${speechText}`)
      .digest("hex")
      .slice(0, 32);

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

    // Check daily limit BEFORE calling Gemini, but do NOT increment yet so failed
    // generations never count against the student's quota.
    await checkDailyQuotaAvailable({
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

    // Only increment daily quota after Gemini + upload succeed
    await bumpDailyUsage({
      userId: user.id,
      kind: "audio_tts",
      limit: AUDIO_DAILY_LIMIT,
    });

    // Best-effort save of audio_path on the explanation row
    if (explanationToUpdate) {
      const { error: pathErr } = await supabase
        .from("explanations")
        .update({ audio_path: storagePath })
        .eq("id", explanationToUpdate.id)
        .eq("user_id", user.id);
      if (pathErr) {
        console.warn("Could not save audio_path on explanation:", pathErr.message);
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
