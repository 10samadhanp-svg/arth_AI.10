"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  GitFork,
  MessageSquare,
  Network,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Badge, Button, Card, ProgressBar } from "@/components/ui";
import { LANGUAGE_LABELS, type SupportedLanguage } from "@/lib/ai/schemas";
import type { PublicQuizQuestion, QuizQuestionResult } from "@/lib/ai/quiz";

export interface RecentQuizScore {
  id: string;
  topic: string;
  language: string;
  attempts: number;
  lastScore: number;
  total: number;
  lastTime: string | null;
}

export interface QuizViewProps {
  quizId: string;
  documentId: string;
  topic: string;
  language: SupportedLanguage;
  questions: PublicQuizQuestion[];
  initialAttempts: number;
  initialLastScore: number | null;
  recentScores?: RecentQuizScore[];
}

interface SubmitResultState {
  score: number;
  total: number;
  results: QuizQuestionResult[];
  weakConcepts: string[];
  allCorrect: boolean;
}

interface GeneratedDiagramState {
  title: string;
  nodes: Array<{ id: string; label: string; detail: string }>;
  links: Array<{ from: string; to: string; label: string }>;
  aiGenerated: boolean;
}

export function QuizView({
  quizId,
  documentId,
  topic,
  language,
  questions,
  initialAttempts,
  initialLastScore,
  recentScores = [],
}: QuizViewProps) {
  const router = useRouter();
  const { t } = useI18n();
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [generatingNext, setGeneratingNext] = useState(false);
  const [generatingDiagram, setGeneratingDiagram] = useState(false);
  const [generatedDiagram, setGeneratedDiagram] =
    useState<GeneratedDiagramState | null>(null);
  const [result, setResult] = useState<SubmitResultState | null>(null);
  const [attempts, setAttempts] = useState(initialAttempts);
  const [lastScore, setLastScore] = useState<number | null>(initialLastScore);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const total = questions.length;
  const answeredCount = questions.filter(
    (q) => typeof selected[q.id] === "number"
  ).length;
  const allAnswered = answeredCount === total && total > 0;
  const progressPercent = total > 0 ? Math.round((answeredCount / total) * 100) : 0;

  const resultById = new Map<number, QuizQuestionResult>();
  if (result) {
    for (const r of result.results) {
      resultById.set(r.id, r);
    }
  }

  const handleSelect = (questionId: number, optionIndex: number) => {
    if (result) return;
    setSelected((prev) => ({ ...prev, [questionId]: optionIndex }));
    setErrorMsg(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!allAnswered || submitting || result) return;

    setSubmitting(true);
    setErrorMsg(null);
    setAnnouncement("Checking your answers...");

    try {
      const answers = questions.map((q) => ({
        id: q.id,
        choice: selected[q.id],
      }));

      const res = await fetch(`/api/quiz/${quizId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        score?: number;
        total?: number;
        results?: QuizQuestionResult[];
        weakConcepts?: string[];
        allCorrect?: boolean;
        error?: { message?: string };
      };

      if (
        !res.ok ||
        typeof json.score !== "number" ||
        typeof json.total !== "number" ||
        !Array.isArray(json.results)
      ) {
        const msg =
          json.error?.message ?? "Could not submit your quiz. Please try again.";
        setErrorMsg(msg);
        setAnnouncement(`Error: ${msg}`);
        return;
      }

      setResult({
        score: json.score,
        total: json.total,
        results: json.results,
        weakConcepts: Array.isArray(json.weakConcepts) ? json.weakConcepts : [],
        allCorrect:
          typeof json.allCorrect === "boolean"
            ? json.allCorrect
            : json.score === json.total,
      });
      setAttempts((a) => a + 1);
      setLastScore(json.score);
      setAnnouncement(
        `Quiz submitted. You scored ${json.score} out of ${json.total}. Review the explanations below.`
      );
    } catch {
      const msg = "Network error. Please check your connection and try again.";
      setErrorMsg(msg);
      setAnnouncement(`Error: ${msg}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    setSelected({});
    setResult(null);
    setErrorMsg(null);
    setAnnouncement("Quiz reset. Choose your answers and submit again.");
  };

  const handleGenerateFollowUp = async (difficulty: "standard" | "harder") => {
    if (generatingNext) return;
    setGeneratingNext(true);
    setErrorMsg(null);
    setAnnouncement(
      difficulty === "harder"
        ? "Creating a harder quiz from your document..."
        : "Creating a new quiz focused on your weak topics..."
    );

    try {
      const res = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          topic,
          language,
          fromQuizId: quizId,
          difficulty,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        quizId?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.quizId) {
        const msg =
          json.error?.message ?? "Could not generate a new quiz. Please try again.";
        setErrorMsg(msg);
        setAnnouncement(`Error: ${msg}`);
        return;
      }
      router.push(`/quiz/${json.quizId}`);
    } catch {
      const msg = "Network error while creating your next quiz. Please try again.";
      setErrorMsg(msg);
      setAnnouncement(`Error: ${msg}`);
    } finally {
      setGeneratingNext(false);
    }
  };

  const handleGenerateWeakDiagram = async (targetTopic: string) => {
    if (generatingDiagram) return;
    setGeneratingDiagram(true);
    setErrorMsg(null);
    setAnnouncement(`Generating concept diagram for ${targetTopic}...`);
    try {
      const res = await fetch("/api/diagram/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          topic: targetTopic,
          language,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as GeneratedDiagramState & {
        error?: { message?: string };
      };
      if (!res.ok || !Array.isArray(json.nodes)) {
        const msg =
          json.error?.message ?? "Could not generate concept diagram right now.";
        setErrorMsg(msg);
        return;
      }
      setGeneratedDiagram({
        title: json.title,
        nodes: json.nodes,
        links: Array.isArray(json.links) ? json.links : [],
        aiGenerated: true,
      });
      setAnnouncement(`AI-generated diagram ready for ${targetTopic}.`);
    } catch {
      setErrorMsg("Network error while generating diagram.");
    } finally {
      setGeneratingDiagram(false);
    }
  };

  const langMeta = LANGUAGE_LABELS[language] ?? LANGUAGE_LABELS.en;
  const scoreVariant = !result
    ? "neutral"
    : result.score >= Math.ceil(result.total * 0.8)
      ? "success"
      : result.score >= Math.ceil(result.total * 0.4)
        ? "warning"
        : "error";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      {/* Screen-reader live region */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Header card */}
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary text-white"
                aria-hidden="true"
              >
                <ClipboardCheck className="h-4 w-4" />
              </span>
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                {t("quiz.title")}
              </h1>
              <Badge variant="primary">{topic}</Badge>
              <Badge variant="neutral">{langMeta.native}</Badge>
            </div>
            <p className="text-sm text-ink-muted">
              {t("quiz.subtitle")}
              {attempts > 0 && lastScore !== null && (
                <span>
                  {" "}
                  · Attempts: {attempts} · Last score: {lastScore}/{total}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/tutor?documentId=${encodeURIComponent(documentId)}&topic=${encodeURIComponent(topic)}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-control border border-border-subtle bg-card px-3.5 text-xs font-medium text-ink hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <MessageSquare className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span>{t("quiz.askTutor")}</span>
            </Link>
            <Link
              href={`/studio/${encodeURIComponent(documentId)}`}
              className="inline-flex h-10 items-center rounded-control border border-border-subtle bg-card px-3.5 text-xs font-medium text-ink hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {t("quiz.backToStudio")}
            </Link>
          </div>
        </div>

        <ProgressBar
          label={
            result
              ? `Score: ${result.score} of ${result.total} correct`
              : `Progress: ${answeredCount} of ${total} answered`
          }
          value={
            result
              ? Math.round((result.score / Math.max(1, result.total)) * 100)
              : progressPercent
          }
          showValue
          tone={
            !result
              ? "primary"
              : scoreVariant === "success"
                ? "success"
                : scoreVariant === "warning"
                  ? "warning"
                  : "error"
          }
        />
      </Card>

      {/* Score banner after submit */}
      {result && (
        <Card className="flex flex-col gap-4 border-primary/30 bg-highlight/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={scoreVariant}>
                  Score: {result.score} / {result.total}
                </Badge>
                <span className="font-heading text-base font-semibold text-ink">
                  {result.allCorrect
                    ? t("quiz.allCorrectTitle")
                    : result.score >= 3
                      ? "Good job — review the topics to revise below."
                      : "Keep practicing — revise your weak topics and try again."}
                </span>
              </div>
              <p className="text-xs text-ink-muted">
                {result.allCorrect
                  ? t("quiz.allCorrectSubtitle")
                  : "Each answer below shows the correct choice and a short reason from your document."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {result.allCorrect ? (
                <Button
                  variant="primary"
                  loading={generatingNext}
                  onClick={() => void handleGenerateFollowUp("harder")}
                  className="h-10 px-4"
                >
                  {!generatingNext && (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {generatingNext
                      ? t("common.creatingQuiz")
                      : t("quiz.harderQuiz")}
                  </span>
                </Button>
              ) : (
                <Button
                  variant="primary"
                  loading={generatingNext}
                  onClick={() => void handleGenerateFollowUp("standard")}
                  className="h-10 px-4"
                >
                  {!generatingNext && (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {generatingNext
                      ? t("common.creatingQuiz")
                      : t("quiz.quizAgain")}
                  </span>
                </Button>
              )}
              <Button
                variant="outline"
                onClick={handleRetry}
                className="h-10 px-4"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{t("quiz.retrySame")}</span>
              </Button>
            </div>
          </div>

          {!result.allCorrect && (
            <div className="flex flex-col gap-3 rounded-control border border-border-subtle bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-heading text-sm font-semibold text-ink">
                  {t("quiz.topicsToRevise")}
                </h2>
                <Link
                  href={`/tutor?quizId=${encodeURIComponent(quizId)}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-control bg-primary px-3.5 text-xs font-medium text-white hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t("quiz.explainWeak")}</span>
                </Link>
              </div>
              <div className="flex flex-col gap-2">
                {(result.weakConcepts.length > 0
                  ? result.weakConcepts
                  : [topic]
                ).map((concept) => (
                  <div
                    key={concept}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border-subtle bg-surface px-3 py-2"
                  >
                    <Badge variant="warning">{concept}</Badge>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/tutor?quizId=${encodeURIComponent(quizId)}&topic=${encodeURIComponent(concept)}`}
                        className="inline-flex h-8 items-center gap-1 rounded-badge border border-border-subtle bg-card px-2.5 text-[11px] font-medium text-ink hover:border-primary"
                      >
                        <MessageSquare className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                        <span>Explain</span>
                      </Link>
                      <Link
                        href={`/concept-bridge?concept=${encodeURIComponent(concept)}&documentId=${encodeURIComponent(documentId)}`}
                        className="inline-flex h-8 items-center gap-1 rounded-badge border border-border-subtle bg-card px-2.5 text-[11px] font-medium text-ink hover:border-primary"
                      >
                        <GitFork className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                        <span>Concept Bridge</span>
                      </Link>
                      <Link
                        href={`/studio/${encodeURIComponent(documentId)}`}
                        className="inline-flex h-8 items-center gap-1 rounded-badge border border-border-subtle bg-card px-2.5 text-[11px] font-medium text-ink hover:border-primary"
                      >
                        <Network className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                        <span>View diagram</span>
                      </Link>
                      <Button
                        variant="outline"
                        loading={generatingDiagram}
                        disabled={generatingDiagram}
                        onClick={() => void handleGenerateWeakDiagram(concept)}
                        className="h-8 px-2.5 text-[11px]"
                      >
                        <span>
                          {generatingDiagram ? "Generating..." : "AI diagram"}
                        </span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {generatedDiagram && (
                <div className="rounded-control border border-navy-border bg-sidebar p-4 text-on-sidebar">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-heading text-sm font-semibold text-white">
                      {generatedDiagram.title}
                    </h3>
                    <Badge variant="warning">AI-generated</Badge>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {generatedDiagram.nodes.map((node) => (
                      <div
                        key={node.id}
                        className="rounded-control border border-navy-border bg-navy-surface p-3"
                      >
                        <p className="font-mono text-xs font-semibold text-white">
                          {node.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-sidebar-muted">
                          {node.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                  {generatedDiagram.links.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t border-navy-border/70 pt-2.5 text-[11px] text-sidebar-muted">
                      {generatedDiagram.links.map((link, idx) => {
                        const fromLabel =
                          generatedDiagram.nodes.find((n) => n.id === link.from)
                            ?.label ?? link.from;
                        const toLabel =
                          generatedDiagram.nodes.find((n) => n.id === link.to)
                            ?.label ?? link.to;
                        return (
                          <li key={idx}>
                            {fromLabel} → {toLabel}
                            {link.label ? `: ${link.label}` : ""}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control border border-error/30 bg-error-bg px-4 py-3 text-xs font-medium text-error"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Question cards */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {questions.map((q, qIdx) => {
          const picked = selected[q.id];
          const res = resultById.get(q.id);

          return (
            <Card key={q.id} className="p-5">
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-1 flex w-full flex-wrap items-start justify-between gap-2">
                  <span className="font-heading text-base font-semibold text-ink">
                    <span className="mr-2 font-mono text-sm text-primary">
                      Q{qIdx + 1}.
                    </span>
                    {q.text}
                  </span>
                  {res &&
                    (res.correct ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>{t("quiz.correct")}</span>
                      </Badge>
                    ) : (
                      <Badge variant="error">
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                        <span>{t("quiz.incorrect")}</span>
                      </Badge>
                    ))}
                </legend>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = picked === optIdx;
                    const isCorrectOption = res?.correctChoice === optIdx;
                    const isWrongPick = Boolean(res && isSelected && !res.correct);

                    let optionStyle =
                      "border-border-subtle bg-surface hover:border-border-strong";
                    if (!res && isSelected) {
                      optionStyle =
                        "border-primary bg-highlight text-on-highlight";
                    } else if (res && isCorrectOption) {
                      optionStyle =
                        "border-success bg-success-bg text-ink";
                    } else if (isWrongPick) {
                      optionStyle =
                        "border-error bg-error-bg text-ink";
                    }

                    const inputId = `quiz-${quizId}-q-${q.id}-opt-${optIdx}`;
                    return (
                      <label
                        key={inputId}
                        htmlFor={inputId}
                        className={`flex items-start gap-2.5 rounded-control border p-3.5 text-sm transition-colors ${
                          res ? "cursor-default" : "cursor-pointer"
                        } has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${optionStyle}`}
                      >
                        <input
                          id={inputId}
                          type="radio"
                          name={`question-${q.id}`}
                          value={optIdx}
                          checked={isSelected}
                          disabled={Boolean(res) || submitting}
                          onChange={() => handleSelect(q.id, optIdx)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                        />
                        <span className="leading-snug">
                          <span className="mr-1.5 font-mono text-xs font-semibold text-ink-muted">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          {opt}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {res && (
                  <div className="mt-1 rounded-control border border-border-subtle bg-surface p-3.5">
                    <p className="mb-0.5 text-xs font-semibold text-primary">
                      {t("quiz.reason")}
                    </p>
                    <p className="text-xs leading-relaxed text-ink-muted">
                      {res.why}
                    </p>
                  </div>
                )}
              </fieldset>
            </Card>
          );
        })}

        {!result && (
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-xs text-ink-muted">
              {allAnswered
                ? "All 5 questions answered. Submit to see your score and reasons."
                : `Answer ${total - answeredCount} more ${
                    total - answeredCount === 1 ? "question" : "questions"
                  } to submit.`}
            </p>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              disabled={!allAnswered}
              className="h-11 px-5"
            >
              <span>{submitting ? t("quiz.scoring") : t("quiz.submit")}</span>
            </Button>
          </Card>
        )}
      </form>

      {/* Recent scores for this document */}
      {recentScores.length > 0 && (
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-heading text-sm font-semibold text-ink">
            {t("quiz.recentScores")}
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {recentScores.map((entry) => {
              const isCurrent = entry.id === quizId;
              const badgeTone =
                entry.lastScore >= Math.ceil(entry.total * 0.8)
                  ? "success"
                  : entry.lastScore >= Math.ceil(entry.total * 0.4)
                    ? "warning"
                    : "error";
              return (
                <Link
                  key={entry.id}
                  href={`/quiz/${encodeURIComponent(entry.id)}`}
                  className={`flex items-center justify-between gap-3 rounded-control border px-3.5 py-2.5 text-xs transition-colors hover:border-border-strong ${
                    isCurrent
                      ? "border-primary/40 bg-highlight/50"
                      : "border-border-subtle bg-surface"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {entry.topic}
                      {isCurrent ? " (current)" : ""}
                    </p>
                    <p className="text-ink-muted">
                      {entry.attempts} {entry.attempts === 1 ? "attempt" : "attempts"}
                      {entry.lastTime
                        ? ` · ${new Date(entry.lastTime).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  <Badge variant={badgeTone}>
                    {entry.lastScore}/{entry.total}
                  </Badge>
                </Link>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
