"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import {
  buildMonthGrid,
  formatFullDateLabel,
  formatMonthHeading,
  shiftMonthKey,
  toIstMonthKey,
  type CalendarDayData,
} from "@/lib/learning/calendar";
import { toIstDateKey } from "@/lib/learning/topics";

interface LearningLogResponse {
  month: string;
  todayIst: string;
  timeZone: string;
  days: Record<string, CalendarDayData>;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const SOURCE_LABEL: Record<string, string> = {
  tutor: "AI Tutor",
  concept: "Concept Bridge",
  diagram: "Spatial Diagram Explorer",
  quiz: "Quiz",
  log: "Studied",
};

function buildTutorHref(documentId: string | null, topic: string): string {
  const params = new URLSearchParams();
  if (documentId) params.set("documentId", documentId);
  if (topic) params.set("topic", topic);
  const qs = params.toString();
  return qs ? `/tutor?${qs}` : "/tutor";
}

function buildReviewHref(documentId: string | null, topic: string): string {
  const params = new URLSearchParams();
  if (documentId) params.set("documentId", documentId);
  if (topic) params.set("concept", topic);
  const qs = params.toString();
  return qs ? `/concept-bridge?${qs}` : "/concept-bridge";
}

function buildQuizHref(documentId: string | null, quizId?: string | null): string {
  if (quizId) return `/quiz/${quizId}`;
  if (documentId) return `/studio/${documentId}`;
  return "/studio";
}

export function LearningLogCalendar() {
  const initialTodayIst = useMemo(() => toIstDateKey(new Date()), []);
  const initialMonth = useMemo(() => toIstMonthKey(new Date()), []);

  const [month, setMonth] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState(initialTodayIst);
  const [todayIst, setTodayIst] = useState(initialTodayIst);
  const [days, setDays] = useState<Record<string, CalendarDayData>>({});
  const [loadedMonth, setLoadedMonth] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const cellRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/learning-log?month=${encodeURIComponent(month)}`)
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as Partial<LearningLogResponse> & {
          error?: { message?: string };
        };
        if (cancelled) return;
        if (!res.ok) {
          setErrorMsg(json.error?.message ?? "Could not load Learning Log.");
          setLoadedMonth(month);
          return;
        }
        setDays(json.days ?? {});
        if (json.todayIst) setTodayIst(json.todayIst);
        setErrorMsg(null);
        setLoadedMonth(month);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg("Network error while loading Learning Log.");
        setLoadedMonth(month);
      });

    return () => {
      cancelled = true;
    };
  }, [month, retryTick]);

  const loading = loadedMonth !== month;
  const grid = useMemo(() => buildMonthGrid(month), [month]);

  const handleGoMonth = useCallback(
    (nextMonth: string, targetDate?: string) => {
      setMonth(nextMonth);
      setErrorMsg(null);
      if (targetDate) {
        setSelectedDate(targetDate);
      } else {
        setSelectedDate(
          nextMonth === todayIst.slice(0, 7) ? todayIst : `${nextMonth}-01`
        );
      }
    },
    [todayIst]
  );

  const handleToday = () => {
    handleGoMonth(todayIst.slice(0, 7), todayIst);
  };

  const handleCellKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    let nextIdx = -1;
    if (event.key === "ArrowRight") nextIdx = idx + 1;
    else if (event.key === "ArrowLeft") nextIdx = idx - 1;
    else if (event.key === "ArrowDown") nextIdx = idx + 7;
    else if (event.key === "ArrowUp") nextIdx = idx - 7;
    else return;

    const target = grid[nextIdx];
    if (!target) return;
    event.preventDefault();
    setSelectedDate(target.dateKey);
    cellRefs.current[target.dateKey]?.focus();
  };

  const activeDay: CalendarDayData | null = days[selectedDate] ?? null;
  const hasAnyActivity = Boolean(
    activeDay &&
      (activeDay.learnedTopics.length > 0 ||
        activeDay.studiedTopics.length > 0 ||
        activeDay.quizzes.length > 0 ||
        activeDay.revisionsDue.length > 0)
  );

  return (
    <section
      id="learning-log"
      aria-label="Learning Log Calendar"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="font-heading text-base font-semibold text-ink">
            Learning Log
          </h2>
          <Badge variant="neutral">IST · Asia/Kolkata</Badge>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            aria-label="Previous month"
            onClick={() => handleGoMonth(shiftMonthKey(month, -1))}
            className="h-9 px-2.5 text-xs"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Prev</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleToday}
            className="h-9 px-3 text-xs"
          >
            Today
          </Button>
          <Button
            variant="outline"
            aria-label="Next month"
            onClick={() => handleGoMonth(shiftMonthKey(month, 1))}
            className="h-9 px-2.5 text-xs"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <Card className="flex flex-col gap-4 p-3 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-lg font-semibold text-ink">
            {formatMonthHeading(month)}
          </h3>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
              <span>Loading month…</span>
            </span>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-error/30 bg-error-bg px-3 py-2 text-xs text-error"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setLoadedMonth("");
                setRetryTick((n) => n + 1);
              }}
              className="h-8 px-2.5 text-xs"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        )}

        {/* Weekday header */}
        <div
          role="grid"
          aria-label={`${formatMonthHeading(month)} calendar`}
          className="flex flex-col gap-1"
        >
          <div role="row" className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((dayName) => (
              <div
                key={dayName}
                role="columnheader"
                className="py-1 text-[11px] font-semibold text-ink-muted"
              >
                <span className="hidden sm:inline">{dayName}</span>
                <span className="sm:hidden" aria-hidden="true">
                  {dayName.slice(0, 2)}
                </span>
                <span className="sr-only sm:hidden">{dayName}</span>
              </div>
            ))}
          </div>

          {/* Month day cells */}
          <div className="grid grid-cols-7 gap-1">
            {grid.map((cell, idx) => {
              const info = cell.inMonth ? days[cell.dateKey] : undefined;
              const hasLearned = Boolean(info && info.learnedTopics.length > 0);
              const hasStudied = Boolean(info && info.studiedTopics.length > 0);
              const hasQuiz = Boolean(info && info.quizzes.length > 0);
              const hasRevision = Boolean(info && info.revisionsDue.length > 0);
              const isSelected = selectedDate === cell.dateKey;
              const isToday = todayIst === cell.dateKey;

              const ariaParts = [formatFullDateLabel(cell.dateKey)];
              if (isToday) ariaParts.push("Today");
              if (hasLearned) ariaParts.push(`${info!.learnedTopics.length} learned`);
              if (hasQuiz) ariaParts.push(`${info!.quizzes.length} quizzes`);
              if (hasStudied) ariaParts.push(`${info!.studiedTopics.length} studied`);
              if (hasRevision) ariaParts.push(`${info!.revisionsDue.length} revision due`);

              return (
                <button
                  key={cell.dateKey}
                  ref={(el) => {
                    cellRefs.current[cell.dateKey] = el;
                  }}
                  type="button"
                  disabled={!cell.inMonth}
                  aria-pressed={isSelected}
                  aria-label={ariaParts.join(", ")}
                  onClick={() => setSelectedDate(cell.dateKey)}
                  onKeyDown={(e) => handleCellKeyDown(e, idx)}
                  className={`flex min-h-[52px] flex-col items-center justify-between rounded-control border p-1 text-center transition-colors cursor-pointer sm:min-h-[64px] sm:p-1.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                    !cell.inMonth
                      ? "cursor-default border-transparent bg-transparent text-ink-muted/35"
                      : isSelected
                        ? "border-primary bg-highlight text-on-highlight"
                        : isToday
                          ? "border-primary/70 bg-surface text-ink hover:bg-highlight/50"
                          : "border-border-subtle bg-card text-ink hover:border-border-strong hover:bg-surface-muted"
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] font-semibold sm:text-xs ${
                      isToday && !isSelected ? "text-primary underline" : ""
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {/* Non-colour-only activity symbols */}
                  {cell.inMonth && (hasLearned || hasQuiz || hasStudied || hasRevision) ? (
                    <span
                      aria-hidden="true"
                      className="flex flex-wrap items-center justify-center gap-0.5 text-[10px] font-bold leading-none sm:text-[11px]"
                    >
                      {hasLearned && <span className="text-success">★</span>}
                      {hasQuiz && <span className="text-primary">◆</span>}
                      {hasStudied && <span className="text-ink-muted">●</span>}
                      {hasRevision && <span className="text-warning">!</span>}
                    </span>
                  ) : (
                    <span className="h-3" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Legend that does NOT rely on colour alone */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border-subtle pt-3 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <span className="font-bold text-success" aria-hidden="true">★</span>
            <span>Learned (80%+ quiz)</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="font-bold text-primary" aria-hidden="true">◆</span>
            <span>Quiz taken</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="font-bold text-ink-muted" aria-hidden="true">●</span>
            <span>Studied</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="font-bold text-warning" aria-hidden="true">!</span>
            <span>Revision due</span>
          </span>
        </div>
      </Card>

      {/* Selected day detail panel */}
      <Card className="flex flex-col gap-4 p-4 sm:p-5" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-base font-semibold text-ink">
            {formatFullDateLabel(selectedDate)}
          </h3>
          {selectedDate === todayIst && <Badge variant="primary">Today (IST)</Badge>}
        </div>

        {loading ? (
          <p className="text-xs text-ink-muted">Loading activity for this date…</p>
        ) : !hasAnyActivity ? (
          <p className="rounded-control border border-border-subtle bg-surface px-4 py-5 text-center text-xs text-ink-muted">
            No learning activity recorded on this day in India time (Asia/Kolkata).
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {/* Topics learned (80%+ quiz score) */}
            <div className="flex flex-col gap-2 rounded-control border border-border-subtle bg-surface p-3.5">
              <h4 className="text-xs font-semibold text-ink">
                ★ Topics learned (80%+ quiz) ({activeDay!.learnedTopics.length})
              </h4>
              {activeDay!.learnedTopics.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No quiz reached 80% or higher on this day.
                </p>
              ) : (
                <ul className="space-y-2">
                  {activeDay!.learnedTopics.map((item, idx) => (
                    <li
                      key={`${item.quizId}-${idx}`}
                      className="flex flex-col gap-1.5 rounded-badge border border-border-subtle bg-card p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-ink">
                          {item.topic}
                        </span>
                        <Badge variant="success">{item.percent}%</Badge>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Link
                          href={buildReviewHref(item.documentId, item.topic)}
                          className="rounded-control border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                        >
                          Review
                        </Link>
                        <Link
                          href={buildQuizHref(item.documentId, item.quizId)}
                          className="rounded-control border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                        >
                          Take quiz
                        </Link>
                        <Link
                          href={buildTutorHref(item.documentId, item.topic)}
                          className="rounded-control bg-primary px-2 py-1 text-[11px] font-medium text-white hover:bg-primary-hover"
                        >
                          Revise
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Quizzes with score & IST time */}
            <div className="flex flex-col gap-2 rounded-control border border-border-subtle bg-surface p-3.5">
              <h4 className="text-xs font-semibold text-ink">
                ◆ Quizzes ({activeDay!.quizzes.length})
              </h4>
              {activeDay!.quizzes.length === 0 ? (
                <p className="text-xs text-ink-muted">No quizzes taken on this day.</p>
              ) : (
                <ul className="space-y-2">
                  {activeDay!.quizzes.map((q, idx) => (
                    <li
                      key={`${q.quizId}-${q.timeIso}-${idx}`}
                      className="flex flex-col gap-1.5 rounded-badge border border-border-subtle bg-card p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-ink">{q.topic}</span>
                        <Badge variant={q.learned ? "success" : "warning"}>
                          {q.score}/{q.total} ({q.percent}%)
                        </Badge>
                      </div>
                      <p className="font-mono text-[10px] text-ink-muted">
                        {q.timeIstLabel}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <Link
                          href={buildQuizHref(q.documentId, q.quizId)}
                          className="rounded-control border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                        >
                          Review
                        </Link>
                        <Link
                          href={buildQuizHref(q.documentId, null)}
                          className="rounded-control border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                        >
                          Take quiz
                        </Link>
                        <Link
                          href={buildTutorHref(q.documentId, q.topic)}
                          className="rounded-control bg-primary px-2 py-1 text-[11px] font-medium text-white hover:bg-primary-hover"
                        >
                          Revise
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Topics studied */}
            <div className="flex flex-col gap-2 rounded-control border border-border-subtle bg-surface p-3.5">
              <h4 className="text-xs font-semibold text-ink">
                ● Topics studied ({activeDay!.studiedTopics.length})
              </h4>
              {activeDay!.studiedTopics.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No additional study sessions recorded on this day.
                </p>
              ) : (
                <ul className="space-y-2">
                  {activeDay!.studiedTopics.map((item, idx) => (
                    <li
                      key={`${item.source}-${item.timeIso}-${idx}`}
                      className="flex flex-col gap-1.5 rounded-badge border border-border-subtle bg-card p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-ink">
                          {item.topic}
                        </span>
                        <Badge variant="neutral">
                          {SOURCE_LABEL[item.source] ?? item.source}
                        </Badge>
                      </div>
                      <p className="font-mono text-[10px] text-ink-muted">
                        {item.timeIstLabel}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <Link
                          href={buildReviewHref(item.documentId, item.topic)}
                          className="rounded-control border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                        >
                          Review
                        </Link>
                        <Link
                          href={buildQuizHref(item.documentId, null)}
                          className="rounded-control border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                        >
                          Take quiz
                        </Link>
                        <Link
                          href={buildTutorHref(item.documentId, item.topic)}
                          className="rounded-control bg-primary px-2 py-1 text-[11px] font-medium text-white hover:bg-primary-hover"
                        >
                          Revise
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Topics needing revision */}
            <div className="flex flex-col gap-2 rounded-control border border-warning/30 bg-warning-bg/40 p-3.5">
              <h4 className="text-xs font-semibold text-ink">
                ! Topics needing revision ({activeDay!.revisionsDue.length})
              </h4>
              {activeDay!.revisionsDue.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No spaced revision due on this day.
                </p>
              ) : (
                <ul className="space-y-2">
                  {activeDay!.revisionsDue.map((rev, idx) => (
                    <li
                      key={`${rev.topic}-${idx}`}
                      className="flex flex-col gap-1.5 rounded-badge border border-warning/30 bg-card p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-ink">
                          {rev.topic}
                        </span>
                        <Badge variant="warning">
                          {rev.overdue ? "Overdue" : rev.status}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Link
                          href={buildReviewHref(rev.documentId, rev.topic)}
                          className="rounded-control border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                        >
                          Review
                        </Link>
                        <Link
                          href={buildQuizHref(rev.documentId, null)}
                          className="rounded-control border border-border-subtle bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-muted"
                        >
                          Take quiz
                        </Link>
                        <Link
                          href={buildTutorHref(rev.documentId, rev.topic)}
                          className="rounded-control bg-primary px-2 py-1 text-[11px] font-medium text-white hover:bg-primary-hover"
                        >
                          Revise
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
