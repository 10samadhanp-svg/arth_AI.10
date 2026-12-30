import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  VIDEO_DAILY_LIMIT,
  bumpDailyUsage,
  checkDailyQuotaAvailable,
} from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import { SUPPORTED_LANGUAGES } from "@/lib/ai/schemas";
import {
  MAX_VIDEO_SIZE_BYTES,
  detectVideoSignature,
  videoTypeToMime,
} from "@/lib/documents/file-signature";
import { removeDocumentFiles } from "@/lib/documents/storage-cleanup";
import {
  VIDEO_DISCLAIMER,
  analyzeUploadedVideoWithGemini,
  buildVideoDocumentPages,
} from "@/lib/video/analyze";

export const maxDuration = 120;

const processVideoSchema = z.object({
  documentId: z.string().uuid("Invalid document ID."),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, processVideoSchema);

    const { data: doc, error: docError } = await supabase
      .from("documents")
      .select("id, file_path, file_type, title")
      .eq("id", body.documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (docError) {
      console.error("Failed to load video document:", docError);
      throw new ApiError("SERVER", "Could not load video document.", true);
    }
    if (!doc) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const filePath = typeof doc.file_path === "string" ? doc.file_path : "";
    if (!filePath || !filePath.startsWith(`${user.id}/${body.documentId}/`)) {
      throw new ApiError("NOT_FOUND", "Uploaded video file was not found.", false);
    }

    await checkDailyQuotaAvailable({
      userId: user.id,
      kind: "video_analyze",
      limit: VIDEO_DAILY_LIMIT,
    });

    const { data: downloaded, error: dlErr } = await supabase.storage
      .from("documents")
      .download(filePath);

    if (dlErr || !downloaded) {
      console.error("Failed to download stored video:", dlErr);
      throw new ApiError(
        "SERVER",
        "Could not read the uploaded video from private storage.",
        true
      );
    }

    if (downloaded.size > MAX_VIDEO_SIZE_BYTES) {
      await removeDocumentFiles(supabase, user.id, body.documentId);
      await supabase
        .from("documents")
        .update({ status: "failed", error_message: "Video exceeds 50 MB limit." })
        .eq("id", body.documentId)
        .eq("user_id", user.id);
      throw new ApiError("FILE_TOO_LARGE", "Video file is larger than 50 MB.", false);
    }

    const headerBytes = new Uint8Array(await downloaded.slice(0, 32).arrayBuffer());
    const detectedVideo = detectVideoSignature(headerBytes);
    if (!detectedVideo) {
      await removeDocumentFiles(supabase, user.id, body.documentId);
      await supabase
        .from("documents")
        .update({
          status: "failed",
          error_message: "Unsupported or corrupted video file.",
        })
        .eq("id", body.documentId)
        .eq("user_id", user.id);
      throw new ApiError(
        "UNSUPPORTED_TYPE",
        "This file is not a valid MP4, WebM, or MOV video.",
        false
      );
    }

    const mimeType = videoTypeToMime(detectedVideo);
    const analysis = await analyzeUploadedVideoWithGemini({
      blob: downloaded,
      mimeType,
      language: body.language,
    });

    if (!analysis.ok) {
      await supabase
        .from("documents")
        .update({ status: "failed", error_message: analysis.message })
        .eq("id", body.documentId)
        .eq("user_id", user.id);

      if (analysis.code === "AI_QUOTA") {
        throw new ApiError("AI_QUOTA", analysis.message, false);
      }
      if (analysis.code === "NOT_CONFIGURED") {
        throw new ApiError("SERVER", analysis.message, false);
      }
      if (analysis.code === "VALIDATION") {
        throw new ApiError("VALIDATION", analysis.message, false);
      }
      throw new ApiError("AI_BAD_OUTPUT", analysis.message, true);
    }

    await bumpDailyUsage({
      userId: user.id,
      kind: "video_analyze",
      limit: VIDEO_DAILY_LIMIT,
    });

    const pages = buildVideoDocumentPages({
      data: analysis.data,
      sourceUrl: null,
      rawVideoDeletedNotice: true,
    });

    const rows = pages.map((p) => ({
      document_id: body.documentId,
      user_id: user.id,
      page_number: p.pageNumber,
      text: p.text,
      image_path: null,
      text_source: "gemini",
    }));

    const { error: upsertErr } = await supabase
      .from("document_pages")
      .upsert(rows, { onConflict: "document_id,page_number" });

    if (upsertErr) {
      console.error("Failed to save video document pages:", upsertErr);
      throw new ApiError("SERVER", "Could not save analyzed video sections.", true);
    }

    const { error: updateErr } = await supabase
      .from("documents")
      .update({
        title: analysis.data.title.slice(0, 120) || (doc.title as string),
        status: "ready",
        page_count: rows.length,
        error_message: null,
      })
      .eq("id", body.documentId)
      .eq("user_id", user.id);

    if (updateErr) {
      console.error("Failed to update video document status:", updateErr);
      throw new ApiError("SERVER", "Could not finalize video document.", true);
    }

    // Remove raw video file from private storage after successful analysis.
    let rawVideoDeleted = false;
    try {
      await removeDocumentFiles(supabase, user.id, body.documentId);
      rawVideoDeleted = true;
    } catch (cleanErr) {
      console.warn("Could not delete raw video after analysis:", cleanErr);
    }

    return NextResponse.json({
      documentId: body.documentId,
      status: "ready",
      pageCount: rows.length,
      title: analysis.data.title,
      disclaimer: VIDEO_DISCLAIMER,
      rawVideoDeleted,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
