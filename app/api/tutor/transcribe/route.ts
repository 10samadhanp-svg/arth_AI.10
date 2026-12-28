import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { TRANSCRIBE_DAILY_LIMIT, bumpDailyUsage } from "@/lib/api/quota";
import { transcribeAudioWithGemini } from "@/lib/ai/gemini";
import { SUPPORTED_LANGUAGES } from "@/lib/ai/schemas";

const MAX_AUDIO_BYTES = 3 * 1024 * 1024; // 3 MB (~960 KB for 30s 16 kHz mono WAV)
const languageSchema = z.enum(SUPPORTED_LANGUAGES).default("en");

function isWavSignature(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  const riff =
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46; // F
  const wave =
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45; // E
  return riff && wave;
}

export async function POST(request: Request) {
  try {
    const { user } = await requireUser();

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ApiError("VALIDATION", "Expected multipart form data with an audio file.", false);
    }

    const audio = formData.get("audio");
    if (!(audio instanceof Blob)) {
      throw new ApiError("VALIDATION", "Please attach a WAV audio recording.", false);
    }

    if (audio.size > MAX_AUDIO_BYTES) {
      throw new ApiError(
        "FILE_TOO_LARGE",
        "Recording is too large. Please keep voice questions under 30 seconds.",
        false
      );
    }

    if (audio.size < 44) {
      throw new ApiError(
        "VALIDATION",
        "Recording was too short or empty. Please try again.",
        false
      );
    }

    const rawLang = formData.get("language");
    const parsedLang = languageSchema.safeParse(
      typeof rawLang === "string" ? rawLang : undefined
    );
    if (!parsedLang.success) {
      throw new ApiError("VALIDATION", "Unsupported language selected.", false);
    }

    const bytes = new Uint8Array(await audio.arrayBuffer());
    if (!isWavSignature(bytes)) {
      throw new ApiError(
        "UNSUPPORTED_TYPE",
        "Only WAV audio recordings are supported.",
        false
      );
    }

    await bumpDailyUsage({
      userId: user.id,
      kind: "tutor_transcribe",
      limit: TRANSCRIBE_DAILY_LIMIT,
    });

    const result = await transcribeAudioWithGemini({
      audioBytes: bytes,
      mimeType: "audio/wav",
      language: parsedLang.data,
    });

    if (!result.ok) {
      if (result.code === "AI_QUOTA") {
        throw new ApiError("AI_QUOTA", result.message, false);
      }
      if (result.code === "NOT_CONFIGURED") {
        throw new ApiError("SERVER", result.message, false);
      }
      throw new ApiError("AI_BAD_OUTPUT", result.message, true);
    }

    return NextResponse.json({ text: result.text });
  } catch (error) {
    return errorResponse(error);
  }
}
