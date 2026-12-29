import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  VISION_PAGES_DAILY_LIMIT,
  consumeDailyQuota,
} from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import {
  extractTextWithGeminiVision,
  isGeminiVisionConfigured,
} from "@/lib/ai/gemini";
import {
  MAX_PDF_PAGES,
  detectFileSignature,
} from "@/lib/documents/file-signature";
import { removeDocumentFiles } from "@/lib/documents/storage-cleanup";

const uuidSchema = z.string().uuid();

const pageInputSchema = z.object({
  pageNumber: z.number().int().min(1).max(MAX_PDF_PAGES),
  text: z.string().max(100000).default(""),
  imagePath: z.string().min(1).max(500),
  textSource: z.enum(["pdf", "tesseract", "gemini"]).default("pdf"),
  needsOcr: z.boolean().optional(),
});

const processBodySchema = z.object({
  pages: z.array(pageInputSchema).min(1).max(MAX_PDF_PAGES),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const body = await parseJson(request, processBodySchema);

    const { data: doc, error: docError } = await supabase
      .from("documents")
      .select("id, file_path, file_type")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (docError) {
      console.error("Failed to fetch document for processing:", docError);
      throw new ApiError("SERVER", "Could not load document.", true);
    }

    if (!doc) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const requiredPrefix = `${user.id}/${id}/`;
    for (const page of body.pages) {
      if (!page.imagePath.startsWith(requiredPrefix) || page.imagePath.includes("..")) {
        throw new ApiError(
          "VALIDATION",
          "Invalid page image path.",
          false
        );
      }
    }

    // Re-check real file signature from the stored original file on the server.
    const { data: originalBlob, error: downloadError } = await supabase.storage
      .from("documents")
      .download(doc.file_path as string);

    if (downloadError || !originalBlob) {
      throw new ApiError(
        "VALIDATION",
        "Uploaded file could not be found in storage. Please upload again.",
        false
      );
    }

    const originalBytes = new Uint8Array(await originalBlob.arrayBuffer());
    const detectedType = detectFileSignature(originalBytes);
    const expectedType =
      doc.file_type === "jpeg" ? "jpg" : (doc.file_type as string);

    if (!detectedType || detectedType !== expectedType) {
      await removeDocumentFiles(supabase, user.id, id);
      await supabase
        .from("documents")
        .update({
          status: "failed",
          error_message:
            "Unsupported or invalid file content. Only real PDF, JPG, and PNG files are allowed.",
        })
        .eq("id", id)
        .eq("user_id", user.id);

      throw new ApiError(
        "UNSUPPORTED_TYPE",
        "The uploaded file content does not match a valid PDF, JPG, or PNG file. It has been deleted.",
        false
      );
    }

    await supabase
      .from("documents")
      .update({ status: "processing", error_message: null })
      .eq("id", id)
      .eq("user_id", user.id);

    const pagesNeedingReview: number[] = [];
    const visionConfigured = isGeminiVisionConfigured();

    // Pre-check how many pages want Gemini vision OCR.
    const ocrCandidates = body.pages.filter(
      (page) => page.needsOcr && page.text.trim().length < 30
    );

    let visionAllowed = false;
    if (ocrCandidates.length > 0 && visionConfigured) {
      await consumeDailyQuota({
        userId: user.id,
        kind: "vision_page",
        amount: ocrCandidates.length,
        limit: VISION_PAGES_DAILY_LIMIT,
      });
      visionAllowed = true;
    }

    const rowsToUpsert: Array<{
      document_id: string;
      user_id: string;
      page_number: number;
      text: string;
      image_path: string;
      text_source: "pdf" | "tesseract" | "gemini";
    }> = [];

    for (const page of body.pages) {
      let finalText = page.text.trim();
      let finalSource: "pdf" | "tesseract" | "gemini" = page.textSource;

      if (page.needsOcr && finalText.length < 30) {
        if (!visionAllowed) {
          pagesNeedingReview.push(page.pageNumber);
        } else {
          const { data: pageBlob } = await supabase.storage
            .from("documents")
            .download(page.imagePath);

          if (!pageBlob) {
            pagesNeedingReview.push(page.pageNumber);
          } else {
            const pageBytes = new Uint8Array(await pageBlob.arrayBuffer());
            const ocrResult = await extractTextWithGeminiVision({
              imageBytes: pageBytes,
              mimeType: "image/png",
            });

            if (ocrResult.errorCode === "QUOTA") {
              throw new ApiError(
                "AI_QUOTA",
                "Gemini vision quota is reached. Try again later.",
                false
              );
            }

            if (ocrResult.text.length > 0) {
              finalText = ocrResult.text;
              finalSource = "gemini";
            } else {
              pagesNeedingReview.push(page.pageNumber);
            }
          }
        }
      }

      rowsToUpsert.push({
        document_id: id,
        user_id: user.id,
        page_number: page.pageNumber,
        text: finalText,
        image_path: page.imagePath,
        text_source: finalSource,
      });
    }

    const { error: upsertError } = await supabase
      .from("document_pages")
      .upsert(rowsToUpsert, { onConflict: "document_id,page_number" });

    if (upsertError) {
      console.error("Failed to save document pages:", upsertError);
      await supabase
        .from("documents")
        .update({
          status: "failed",
          error_message: "Could not save extracted pages.",
        })
        .eq("id", id)
        .eq("user_id", user.id);

      throw new ApiError("SERVER", "Could not save extracted pages.", true);
    }

    // Count ALL saved pages so resumable batch processing sets the true total page_count.
    const { count: totalSavedCount } = await supabase
      .from("document_pages")
      .select("page_number", { count: "exact", head: true })
      .eq("document_id", id)
      .eq("user_id", user.id);

    const effectivePageCount =
      typeof totalSavedCount === "number" && totalSavedCount > 0
        ? totalSavedCount
        : rowsToUpsert.length;

    const { error: updateDocError } = await supabase
      .from("documents")
      .update({
        status: "ready",
        page_count: effectivePageCount,
        error_message: null,
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (updateDocError) {
      console.error("Failed to finalize document status:", updateDocError);
      throw new ApiError("SERVER", "Could not finalize document.", true);
    }

    return NextResponse.json({
      status: "ready",
      pageCount: effectivePageCount,
      pagesNeedingReview,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
