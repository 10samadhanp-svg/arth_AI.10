import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { EXPLAIN_DAILY_LIMIT, bumpDailyUsage, checkDailyQuotaAvailable } from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import { generateConceptExplanation } from "@/lib/ai/gemini";
import {
  CONCEPT_PROMPT_VERSION,
  selectRelevantPages,
  type PageChunk,
} from "@/lib/ai/prompts";
import {
  conceptExplainOutputSchema,
  conceptExplainRequestSchema,
} from "@/lib/ai/schemas";

function computeInputHash(params: {
  userId: string;
  documentId: string | null;
  concept: string;
  language: string;
  level: string;
}): string {
  const normalized = [
    CONCEPT_PROMPT_VERSION,
    params.userId,
    params.documentId ?? "",
    params.concept.trim().toLowerCase(),
    params.language,
    params.level,
  ].join("|");

  return createHash("sha256").update(normalized).digest("hex");
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, conceptExplainRequestSchema);
    const documentId = body.documentId ?? null;

    let relevantPages: PageChunk[] = [];
    let validPageNumbers = new Set<number>();

    if (documentId) {
      const { data: doc, error: docError } = await supabase
        .from("documents")
        .select("id")
        .eq("id", documentId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (docError) {
        console.error("Failed to verify document ownership:", docError);
        throw new ApiError("SERVER", "Could not verify document access.", true);
      }
      if (!doc) {
        throw new ApiError("NOT_FOUND", "Document not found.", false);
      }

      const { data: pages, error: pagesError } = await supabase
        .from("document_pages")
        .select("page_number, text")
        .eq("document_id", documentId)
        .eq("user_id", user.id)
        .order("page_number", { ascending: true });

      if (pagesError) {
        console.error("Failed to load document pages:", pagesError);
        throw new ApiError("SERVER", "Could not read document pages.", true);
      }

      const allPages: PageChunk[] = (pages ?? []).map((p) => ({
        pageNumber: p.page_number as number,
        text: (p.text as string) ?? "",
      }));
      validPageNumbers = new Set(allPages.map((p) => p.pageNumber));
      relevantPages = selectRelevantPages(allPages, body.concept);
    }

    const inputHash = computeInputHash({
      userId: user.id,
      documentId,
      concept: body.concept,
      language: body.language,
      level: body.level,
    });

    // Cache lookup in `explanations`
    const { data: cached } = await supabase
      .from("explanations")
      .select("id, language, content")
      .eq("user_id", user.id)
      .eq("input_hash", inputHash)
      .maybeSingle();

    if (cached && cached.content) {
      const parsedCache = conceptExplainOutputSchema.safeParse(cached.content);
      if (parsedCache.success) {
        return NextResponse.json({
          explanationId: cached.id as string,
          language: cached.language as string,
          ...parsedCache.data,
          cached: true,
        });
      }
    }

    // Check 40 explanations/day limit BEFORE calling Gemini
    await checkDailyQuotaAvailable({
      userId: user.id,
      kind: "concept_explain",
      limit: EXPLAIN_DAILY_LIMIT,
    });

    const tAi = performance.now();
    const aiResult = await generateConceptExplanation({
      concept: body.concept,
      language: body.language,
      level: body.level,
      pages: relevantPages,
    });
    const aiMs = Math.round(performance.now() - tAi);

    if (!aiResult.ok) {
      if (aiResult.code === "AI_QUOTA") {
        throw new ApiError("AI_QUOTA", aiResult.message, false);
      }
      if (aiResult.code === "NOT_CONFIGURED") {
        throw new ApiError("SERVER", aiResult.message, false);
      }
      throw new ApiError("AI_BAD_OUTPUT", aiResult.message, true);
    }

    // Charge quota ONLY after Gemini returns a valid explanation
    await bumpDailyUsage({
      userId: user.id,
      kind: "concept_explain",
      limit: EXPLAIN_DAILY_LIMIT,
    });

    // Sanitize pageRefs against actual pages of the user's document
    const cleanPageRefs = documentId
      ? Array.from(
          new Set(aiResult.data.pageRefs.filter((num) => validPageNumbers.has(num)))
        ).sort((a, b) => a - b)
      : [];

    const finalContent = {
      ...aiResult.data,
      original: documentId ? aiResult.data.original : null,
      pageRefs: cleanPageRefs,
    };

    const { data: saved, error: saveError } = await supabase
      .from("explanations")
      .upsert(
        {
          user_id: user.id,
          document_id: documentId,
          concept: body.concept,
          language: body.language,
          level: body.level,
          content: finalContent,
          input_hash: inputHash,
        },
        { onConflict: "user_id,input_hash" }
      )
      .select("id")
      .single();

    if (saveError) {
      console.error("Failed to cache explanation:", saveError);
    }

    return NextResponse.json(
      {
        explanationId: (saved?.id as string | undefined) ?? null,
        language: body.language,
        ...finalContent,
        cached: false,
      },
      { headers: { "Server-Timing": `ai;dur=${aiMs}` } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
