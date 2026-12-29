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
import { generateConceptDiagramFromText } from "@/lib/ai/gemini";
import { retrieveDocumentContext } from "@/lib/ai/retrieval";
import { SUPPORTED_LANGUAGES } from "@/lib/ai/schemas";

const requestSchema = z.object({
  documentId: z.string().uuid("Invalid document ID."),
  topic: z.string().trim().min(1).max(160),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, requestSchema);

    const { data: doc } = await supabase
      .from("documents")
      .select("id")
      .eq("id", body.documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!doc) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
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
    const hasText = pages.some((p) => p.text.trim().length > 20);
    if (!hasText) {
      throw new ApiError(
        "VALIDATION",
        "This document does not have enough extracted text to generate a diagram.",
        false
      );
    }

    const retrieved = retrieveDocumentContext({
      pages,
      message: body.topic,
      topic: body.topic,
    });

    await checkDailyQuotaAvailable({
      userId: user.id,
      kind: "diagram_generate",
      limit: DIAGRAM_DAILY_LIMIT,
    });

    const result = await generateConceptDiagramFromText({
      topic: body.topic,
      language: body.language,
      contextText: retrieved.contextText,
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

    return NextResponse.json(
      { ...result.diagram, aiGenerated: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
