import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  DIAGRAM_DAILY_LIMIT,
  bumpDailyUsage,
  checkDailyQuotaAvailable,
} from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import {
  buildGeneratedDiagramAnalysis,
  sanitizedDiagramAnalysisSchema,
} from "@/lib/ai/diagram";
import { generateConceptDiagramFromText } from "@/lib/ai/gemini";
import { retrieveDocumentContext } from "@/lib/ai/retrieval";
import { SUPPORTED_LANGUAGES } from "@/lib/ai/schemas";

const requestSchema = z.object({
  documentId: z.string().uuid("Invalid document ID."),
  topic: z.string().trim().min(1).max(160).optional(),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
  force: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, requestSchema);

    const { data: doc } = await supabase
      .from("documents")
      .select("id, title, file_type")
      .eq("id", body.documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!doc) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    // Reuse previously saved AI-generated diagram for this document unless force=true.
    if (!body.force) {
      const { data: existingList } = await supabase
        .from("diagrams")
        .select("id, analysis")
        .eq("document_id", body.documentId)
        .eq("user_id", user.id)
        .eq("model", "ai-generated")
        .order("created_at", { ascending: false })
        .limit(1);

      const saved = existingList?.[0];
      if (saved?.id && saved.analysis) {
        const parsed = sanitizedDiagramAnalysisSchema.safeParse(saved.analysis);
        if (parsed.success) {
          return NextResponse.json(
            {
              diagramId: saved.id as string,
              ...parsed.data,
              aiGenerated: true,
              cached: true,
            },
            { headers: { "Cache-Control": "no-store" } }
          );
        }
      }
    }

    const { data: pageRows, error: pagesError } = await supabase
      .from("document_pages")
      .select("page_number, text")
      .eq("document_id", body.documentId)
      .eq("user_id", user.id)
      .order("page_number", { ascending: true });

    if (pagesError) {
      throw new ApiError("SERVER", "Could not read document pages.", true);
    }

    const pages = (pageRows ?? []).map((p) => ({
      pageNumber: p.page_number as number,
      text: (p.text as string) ?? "",
    }));
    const totalChars = pages.reduce((sum, p) => sum + p.text.trim().length, 0);
    if (totalChars < 80) {
      throw new ApiError(
        "VALIDATION",
        "There is too little text or transcript in this item to create a spatial diagram without inventing facts. Add more notes or pick a different item.",
        false
      );
    }

    const firstPageText = pages[0]?.text ?? "";
    const urlMatch = /^Source:\s*(https?:\/\/\S+)/im.exec(firstPageText);
    const sourceUrl = urlMatch ? urlMatch[1] : null;
    const effectiveTopic = body.topic?.trim() || (doc.title as string) || "Key concepts";

    const retrieved = retrieveDocumentContext({
      pages,
      message: effectiveTopic,
      topic: effectiveTopic,
    });

    await checkDailyQuotaAvailable({
      userId: user.id,
      kind: "diagram_generate",
      limit: DIAGRAM_DAILY_LIMIT,
    });

    const result = await generateConceptDiagramFromText({
      topic: effectiveTopic,
      language: body.language,
      contextText: retrieved.contextText,
      sourceUrl,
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

    await bumpDailyUsage({
      userId: user.id,
      kind: "diagram_generate",
      limit: DIAGRAM_DAILY_LIMIT,
    });

    const normalized = buildGeneratedDiagramAnalysis(result.diagram, {
      sourceUrl,
      defaultSourceRef: sourceUrl ?? "Page 1",
    });

    // Save into existing `diagrams` table without colliding with Mode 1 image diagrams.
    const { data: existingDiagrams } = await supabase
      .from("diagrams")
      .select("id, page_number, model")
      .eq("document_id", body.documentId)
      .eq("user_id", user.id);

    const existingGenerated = (existingDiagrams ?? []).find(
      (d) => d.model === "ai-generated"
    );

    let savedId: string | null = null;
    if (existingGenerated?.id) {
      const { data: updated } = await supabase
        .from("diagrams")
        .update({
          title: normalized.title,
          analysis: normalized,
        })
        .eq("id", existingGenerated.id as string)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle();
      savedId = (updated?.id as string | undefined) ?? (existingGenerated.id as string);
    } else {
      const usedPages = new Set(
        (existingDiagrams ?? []).map((d) => d.page_number as number)
      );
      const isTextOnlyType =
        doc.file_type === "youtube" ||
        doc.file_type === "web" ||
        doc.file_type === "mp4" ||
        doc.file_type === "webm" ||
        doc.file_type === "mov";
      let pageNumber = isTextOnlyType && !usedPages.has(1) ? 1 : 900;
      while (usedPages.has(pageNumber)) {
        pageNumber += 1;
      }

      const { data: inserted, error: insertErr } = await supabase
        .from("diagrams")
        .insert({
          user_id: user.id,
          document_id: body.documentId,
          page_number: pageNumber,
          title: normalized.title,
          analysis: normalized,
          model: "ai-generated",
        })
        .select("id")
        .maybeSingle();

      if (insertErr) {
        console.error("Failed to save generated diagram:", insertErr);
      } else {
        savedId = (inserted?.id as string | undefined) ?? null;
      }
    }

    return NextResponse.json(
      {
        diagramId: savedId,
        ...result.diagram,
        analysis: normalized,
        aiGenerated: true,
        cached: false,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
