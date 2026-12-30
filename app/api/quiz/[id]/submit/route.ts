import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";
import {
  buildQuizAttemptResult,
  scoreQuiz,
  type StoredQuizQuestion,
} from "@/lib/ai/quiz";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordLearningLogEvent } from "@/lib/learning/log-event";

const uuidSchema = z.string().uuid();

const storedQuestionSchema = z.object({
  id: z.number().int().positive(),
  text: z.string().min(1),
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  correctChoice: z.number().int().min(0).max(3),
  why: z.string(),
  concept: z.string().optional(),
  pageRef: z.number().int().positive().nullable().optional(),
});

const storedQuizArraySchema = z.array(storedQuestionSchema).min(1);

const submitQuizSchema = z.object({
  answers: z
    .array(
      z.object({
        id: z.number().int().positive(),
        choice: z.number().int().min(0).max(3),
      })
    )
    .length(5, "Please answer all 5 questions before submitting."),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { user } = await requireUser();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new ApiError("NOT_FOUND", "Quiz not found.", false);
    }

    const body = await parseJson(request, submitQuizSchema);

    // Ensure all 5 answers target distinct question IDs
    const uniqueIds = new Set(body.answers.map((a) => a.id));
    if (uniqueIds.size !== 5) {
      throw new ApiError(
        "VALIDATION",
        "Each of the 5 questions must be answered once.",
        false
      );
    }

    const admin = createAdminClient();
    const { data: quiz, error: readError } = await admin
      .from("quizzes")
      .select("id, user_id, document_id, topic, questions, attempts, results")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (readError) {
      console.error("Failed to load quiz for submit:", readError);
      throw new ApiError("SERVER", "Could not load quiz.", true);
    }
    if (!quiz) {
      throw new ApiError("NOT_FOUND", "Quiz not found.", false);
    }

    const parsedQuestions = storedQuizArraySchema.safeParse(quiz.questions);
    if (!parsedQuestions.success) {
      throw new ApiError("SERVER", "Saved quiz data is invalid.", false);
    }

    const storedQuestions: StoredQuizQuestion[] = parsedQuestions.data;
    const result = scoreQuiz(storedQuestions, body.answers);
    const attemptEntry = buildQuizAttemptResult(
      storedQuestions,
      body.answers,
      result.score
    );

    const prevResults = Array.isArray(quiz.results) ? quiz.results : [];
    const nextResults = [...prevResults, attemptEntry];

    const nextAttempts =
      (typeof quiz.attempts === "number" ? quiz.attempts : 0) + 1;

    const { error: updateError } = await admin
      .from("quizzes")
      .update({
        attempts: nextAttempts,
        last_score: result.score,
        results: nextResults,
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (updateError) {
      console.error("Failed to update quiz attempts and results:", updateError);
    }

    // Best-effort log into `public.learning_log` (silently skips if migration 009 not applied)
    await recordLearningLogEvent({
      userId: user.id,
      documentId: (quiz.document_id as string | null) ?? null,
      eventType: "quiz",
      topic: ((quiz.topic as string | null) ?? "General").trim() || "General",
      source: "quiz",
      sourceId: id,
      score: result.score,
      total: result.total,
      occurredAtIso: attemptEntry.time,
    });

    return NextResponse.json({
      score: result.score,
      total: result.total,
      results: result.results,
      weakConcepts: result.weakConcepts,
      allCorrect: result.allCorrect,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
