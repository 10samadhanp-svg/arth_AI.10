import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { QUIZ_DAILY_LIMIT, bumpDailyUsage, checkDailyQuotaAvailable } from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import { generateQuizWithGemini } from "@/lib/ai/gemini";
import {
  getLatestWrongAnswers,
  toPublicQuizGenerateResponse,
} from "@/lib/ai/quiz";
import { retrieveDocumentContext } from "@/lib/ai/retrieval";
import { SUPPORTED_LANGUAGES } from "@/lib/ai/schemas";
import { createAdminClient } from "@/lib/supabase/admin";

const quizGenerateRequestSchema = z.object({
  documentId: z.string().uuid("Invalid document ID."),
  topic: z.string().trim().max(160).optional().default(""),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
  fromQuizId: z.string().uuid().optional(),
  difficulty: z.enum(["standard", "harder"]).optional().default("standard"),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, quizGenerateRequestSchema);

    // Check document ownership (404 for another user's document)
    const { data: doc, error: docError } = await supabase
      .from("documents")
      .select("id, title")
      .eq("id", body.documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (docError) {
      console.error("Failed to verify document ownership:", docError);
      throw new ApiError("SERVER", "Could not load document.", true);
    }
    if (!doc) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const admin = createAdminClient();
    let focusConcepts: string[] = [];
    let previousQuestions: string[] = [];

    // When "Quiz me again" sends fromQuizId, load previous questions and weak concepts server-side
    if (body.fromQuizId) {
      const { data: prevQuiz, error: prevErr } = await admin
        .from("quizzes")
        .select("id, document_id, questions, results")
        .eq("id", body.fromQuizId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (prevErr) {
        console.error("Failed to load previous quiz:", prevErr);
        throw new ApiError("SERVER", "Could not load previous quiz.", true);
      }
      if (!prevQuiz) {
        throw new ApiError("NOT_FOUND", "Previous quiz not found.", false);
      }

      if (Array.isArray(prevQuiz.questions)) {
        previousQuestions = prevQuiz.questions
          .map((q) =>
            q && typeof q === "object" && typeof (q as { text?: unknown }).text === "string"
              ? ((q as { text: string }).text).trim()
              : ""
          )
          .filter(Boolean);
      }

      const wrong = getLatestWrongAnswers(prevQuiz.results);
      focusConcepts = Array.from(new Set(wrong.map((w) => w.concept).filter(Boolean)));
    }

    const { data: pageRows, error: pagesError } = await supabase
      .from("document_pages")
      .select("page_number, text")
      .eq("document_id", body.documentId)
      .eq("user_id", user.id)
      .order("page_number", { ascending: true });

    if (pagesError) {
      console.error("Failed to read document pages for quiz:", pagesError);
      throw new ApiError("SERVER", "Could not read document text.", true);
    }

    const pages = (pageRows ?? []).map((p) => ({
      pageNumber: p.page_number as number,
      text: (p.text as string) ?? "",
    }));
    const validPageNumbers = new Set(pages.map((p) => p.pageNumber));

    const hasReadableText = pages.some((p) => p.text.trim().length > 20);
    if (!hasReadableText) {
      throw new ApiError(
        "VALIDATION",
        "This document does not have enough extracted text to create a quiz.",
        false
      );
    }

    const effectiveTopic =
      body.topic ||
      (focusConcepts.length > 0 ? focusConcepts.join(", ").slice(0, 160) : "") ||
      (doc.title as string) ||
      "Key concepts";

    const retrieved = retrieveDocumentContext({
      pages,
      message: focusConcepts.length > 0 ? focusConcepts.join(" ") : effectiveTopic,
      topic: effectiveTopic,
    });

    // Check quota BEFORE Gemini so failed generations do not burn daily quota.
    await checkDailyQuotaAvailable({
      userId: user.id,
      kind: "quiz_generate",
      limit: QUIZ_DAILY_LIMIT,
    });

    const tStart = performance.now();
    const aiResult = await generateQuizWithGemini({
      topic: effectiveTopic,
      language: body.language,
      contextText: retrieved.contextText,
      validPageNumbers,
      focusConcepts,
      previousQuestions,
      difficulty: body.difficulty,
    });
    const aiMs = Math.round(performance.now() - tStart);

    if (!aiResult.ok) {
      if (aiResult.code === "AI_QUOTA") {
        throw new ApiError("AI_QUOTA", aiResult.message, false);
      }
      if (aiResult.code === "NOT_CONFIGURED") {
        throw new ApiError("SERVER", aiResult.message, false);
      }
      const busy =
        /503|busy|overload|unavailable|timeout/i.test(aiResult.message);
      throw new ApiError(
        busy ? "AI_BUSY" : "AI_BAD_OUTPUT",
        busy
          ? "The AI model is busy right now. Your daily quiz quota was not used. Please try again in a moment."
          : aiResult.message,
        true
      );
    }

    // Charge daily quota ONLY after Gemini returns a valid quiz.
    await bumpDailyUsage({
      userId: user.id,
      kind: "quiz_generate",
      limit: QUIZ_DAILY_LIMIT,
    });

    // Save quiz (including hidden answer key) using the server-only admin client
    const { data: savedQuiz, error: saveError } = await admin
      .from("quizzes")
      .insert({
        user_id: user.id,
        document_id: body.documentId,
        topic: effectiveTopic,
        language: body.language,
        questions: aiResult.questions,
        attempts: 0,
        last_score: null,
      })
      .select("id")
      .single();

    if (saveError || !savedQuiz) {
      console.error("Failed to save quiz:", saveError);
      throw new ApiError("SERVER", "Could not save your quiz. Please try again.", true);
    }

    // Return ONLY quizId, questions, and options — NEVER the answer key
    return NextResponse.json(
      toPublicQuizGenerateResponse(savedQuiz.id as string, aiResult.questions),
      {
        headers: {
          "Server-Timing": `ai;dur=${aiMs}`,
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
