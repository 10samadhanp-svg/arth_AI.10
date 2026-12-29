import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AlertCircle } from "lucide-react";
import { Card } from "@/components/ui";
import { QuizView } from "@/components/features/quiz/quiz-view";
import {
  toPublicQuizQuestions,
  type StoredQuizQuestion,
} from "@/lib/ai/quiz";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/ai/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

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

function QuizLoadingFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 animate-pulse">
      <div className="h-28 rounded-card border border-border-subtle bg-card" />
      <div className="h-44 rounded-card border border-border-subtle bg-card" />
      <div className="h-44 rounded-card border border-border-subtle bg-card" />
    </div>
  );
}

function NotFoundCard({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-3xl">
      <Card className="flex flex-col items-center gap-3 py-12 text-center">
        <AlertCircle className="h-8 w-8 text-error" aria-hidden="true" />
        <h1 className="font-heading text-xl font-semibold text-ink">
          Quiz not found
        </h1>
        <p className="max-w-md text-sm text-ink-muted">{message}</p>
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
        >
          Back to Dashboard
        </Link>
      </Card>
    </div>
  );
}

async function QuizLoader({
  params,
}: {
  params: Promise<{ quizId: string }>;
}) {
  const { quizId } = await params;
  const supabase = await createClient();
  if (!supabase) {
    redirect("/login/student");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login/student");
  }

  if (!uuidSchema.safeParse(quizId).success) {
    return (
      <NotFoundCard message="This quiz link is invalid or you do not have access to it." />
    );
  }

  const admin = createAdminClient();
  const { data: quiz, error } = await admin
    .from("quizzes")
    .select("id, document_id, topic, language, questions, attempts, last_score")
    .eq("id", quizId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !quiz) {
    return (
      <NotFoundCard message="We could not find this quiz in your account." />
    );
  }

  const parsed = storedQuizArraySchema.safeParse(quiz.questions);
  if (!parsed.success) {
    return (
      <NotFoundCard message="This saved quiz is incomplete. Please generate a new quiz from your document." />
    );
  }

  // Load recent scores for this document (same owner only)
  const { data: recentRows } = await admin
    .from("quizzes")
    .select("id, topic, language, attempts, last_score, results")
    .eq("document_id", quiz.document_id as string)
    .eq("user_id", user.id)
    .order("id", { ascending: false })
    .limit(6);

  const recentScores = (recentRows ?? [])
    .filter((row) => typeof row.last_score === "number")
    .map((row) => {
      const arr = Array.isArray(row.results) ? row.results : [];
      const lastEntry = arr.length > 0 ? arr[arr.length - 1] : null;
      const lastTime =
        lastEntry &&
        typeof lastEntry === "object" &&
        typeof (lastEntry as { time?: unknown }).time === "string"
          ? (lastEntry as { time: string }).time
          : null;
      const total =
        lastEntry &&
        typeof lastEntry === "object" &&
        typeof (lastEntry as { total?: unknown }).total === "number"
          ? (lastEntry as { total: number }).total
          : 5;
      return {
        id: row.id as string,
        topic: (row.topic as string) || "Knowledge Check",
        language: (row.language as string) || "en",
        attempts: typeof row.attempts === "number" ? row.attempts : 0,
        lastScore: row.last_score as number,
        total,
        lastTime,
      };
    });

  const storedQuestions: StoredQuizQuestion[] = parsed.data;
  const lang: SupportedLanguage = SUPPORTED_LANGUAGES.includes(
    quiz.language as SupportedLanguage
  )
    ? (quiz.language as SupportedLanguage)
    : "en";

  // Pass ONLY public questions — never send correctChoice or why before submit
  const publicQuestions = toPublicQuizQuestions(storedQuestions);

  return (
    <QuizView
      quizId={quiz.id as string}
      documentId={quiz.document_id as string}
      topic={(quiz.topic as string) || "Knowledge Check"}
      language={lang}
      questions={publicQuestions}
      initialAttempts={typeof quiz.attempts === "number" ? quiz.attempts : 0}
      initialLastScore={
        typeof quiz.last_score === "number" ? quiz.last_score : null
      }
      recentScores={recentScores}
    />
  );
}

export default function QuizPage({
  params,
}: {
  params: Promise<{ quizId: string }>;
}) {
  return (
    <Suspense fallback={<QuizLoadingFallback />}>
      <QuizLoader params={params} />
    </Suspense>
  );
}
