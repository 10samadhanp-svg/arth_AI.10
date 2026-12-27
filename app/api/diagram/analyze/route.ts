import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { DIAGRAM_DAILY_LIMIT, bumpDailyUsage } from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import {
  diagramAnalyzeRequestSchema,
  sanitizedDiagramAnalysisSchema,
} from "@/lib/ai/diagram";
import { analyzeDiagramWithGemini } from "@/lib/ai/gemini";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, diagramAnalyzeRequestSchema);

    // Verify document & page ownership (returns 404 for another user's ID).
    const { data: page, error: pageError } = await supabase
      .from("document_pages")
      .select("document_id, page_number, image_path")
      .eq("document_id", body.documentId)
      .eq("page_number", body.pageNumber)
      .eq("user_id", user.id)
      .maybeSingle();

    if (pageError) {
      console.error("Failed to verify page ownership:", pageError);
      throw new ApiError("SERVER", "Could not load page details.", true);
    }

    if (!page || !page.image_path) {
      throw new ApiError("NOT_FOUND", "Document page not found.", false);
    }

    // Return cached analysis unless force=true.
    if (!body.force) {
      const { data: existing } = await supabase
        .from("diagrams")
        .select("id, title, analysis, model")
        .eq("document_id", body.documentId)
        .eq("page_number", body.pageNumber)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existing && existing.analysis) {
        const parsedCache = sanitizedDiagramAnalysisSchema.safeParse(
          existing.analysis
        );
        if (parsedCache.success) {
          return NextResponse.json({
            diagramId: existing.id as string,
            ...parsedCache.data,
            model: (existing.model as string | null) ?? null,
            cached: true,
          });
        }
      }
    }

    // Enforce 10 diagram analyses per day via bump_ai_usage (with fallback).
    await bumpDailyUsage({
      userId: user.id,
      kind: "diagram_analyze",
      limit: DIAGRAM_DAILY_LIMIT,
    });

    const { data: imageBlob, error: downloadError } = await supabase.storage
      .from("documents")
      .download(page.image_path as string);

    if (downloadError || !imageBlob) {
      throw new ApiError(
        "NOT_FOUND",
        "Page image could not be found in storage.",
        false
      );
    }

    const imageBytes = new Uint8Array(await imageBlob.arrayBuffer());
    const aiResult = await analyzeDiagramWithGemini({
      imageBytes,
      mimeType: "image/png",
    });

    if (!aiResult.ok) {
      if (aiResult.code === "AI_QUOTA") {
        throw new ApiError("AI_QUOTA", aiResult.message, false);
      }
      if (aiResult.code === "NOT_CONFIGURED") {
        throw new ApiError("SERVER", aiResult.message, false);
      }
      throw new ApiError("AI_BAD_OUTPUT", aiResult.message, true);
    }

    const { data: saved, error: saveError } = await supabase
      .from("diagrams")
      .upsert(
        {
          document_id: body.documentId,
          user_id: user.id,
          page_number: body.pageNumber,
          title: aiResult.data.title,
          analysis: aiResult.data,
          model: aiResult.model,
        },
        { onConflict: "document_id,page_number" }
      )
      .select("id")
      .single();

    if (saveError) {
      console.error("Failed to save diagram analysis:", saveError);
      throw new ApiError("SERVER", "Could not save diagram analysis.", true);
    }

    return NextResponse.json({
      diagramId: saved.id as string,
      ...aiResult.data,
      model: aiResult.model,
      cached: false,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
