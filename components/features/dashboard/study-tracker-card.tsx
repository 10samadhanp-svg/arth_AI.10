"use client";

import { useEffect, useState } from "react";
import { Calendar, CheckCircle2, RefreshCw } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";

interface TopicItem {
  topic: string;
  status: "weak" | "practicing" | "learned";
  attempts: number;
  wrongCount: number;
  intervalDays: 1 | 3 | 7;
  nextRevisionDayIst: string;
  revisionDue: boolean;
  documentId?: string | null;
}

interface TrackerData {
  todayIst: string;
  timeZone: string;
  quizzesTodayByTopic: Array<{ topic: string; count: number }>;
  topicsDiscussedToday: string[];
  topicStatuses: TopicItem[];
  dueRevisions: TopicItem[];
  counts: {
    learned: number;
    weak: number;
    due: number;
  };
}

interface RevisionCardData {
  topic: string;
  summary: string;
  questions: Array<{ question: string; answerHint: string }>;
}

export function StudyTrackerCard() {
  const [data, setData] = useState<TrackerData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [revisingTopic, setRevisingTopic] = useState<string | null>(null);
  const [revision, setRevision] = useState<RevisionCardData | null>(null);
  const [showHints, setShowHints] = useState<Record<number, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/tracker")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as TrackerData;
      })
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {
        // Hide gracefully offline.
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRevise = async (item: TopicItem) => {
    setRevisingTopic(item.topic);
    setErrorMsg(null);
    setRevision(null);
    setShowHints({});
    try {
      const res = await fetch("/api/tracker/revise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: item.topic,
          documentId: item.documentId ?? null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as RevisionCardData & {
        error?: { message?: string };
      };
      if (!res.ok || !Array.isArray(json.questions)) {
        setErrorMsg(json.error?.message ?? "Could not load revision card.");
        return;
      }
      setRevision(json);
    } catch {
      setErrorMsg("Network error while building revision card.");
    } finally {
      setRevisingTopic(null);
    }
  };

  if (!loaded || !data) return null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-ink">
            Daily Tracker & Revision
          </h2>
          <Badge variant="neutral">{data.todayIst} · IST</Badge>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="success">{data.counts.learned} learned</Badge>
          <Badge variant="warning">{data.counts.weak} weak</Badge>
          <Badge variant="primary">{data.counts.due} due</Badge>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <h3 className="font-heading text-sm font-semibold text-ink">
            Today&apos;s Activity (Asia/Kolkata)
          </h3>
          {data.quizzesTodayByTopic.length === 0 ? (
            <p className="text-xs text-ink-muted">
              No quizzes attempted today yet. Pass a short quiz to mark a topic{" "}
              <strong className="font-medium text-ink">learned</strong>.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {data.quizzesTodayByTopic.map((entry) => (
                <li
                  key={entry.topic}
                  className="flex items-center justify-between rounded-control border border-border-subtle bg-surface px-3 py-2"
                >
                  <span className="font-medium text-ink">{entry.topic}</span>
                  <Badge variant="primary">
                    {entry.count} {entry.count === 1 ? "quiz" : "quizzes"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}

          {data.topicsDiscussedToday.length > 0 && (
            <div className="border-t border-border-subtle pt-3">
              <p className="mb-1.5 text-[11px] font-medium text-ink-muted">
                Discussed in Tutor today (quiz needed to mark learned):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {data.topicsDiscussedToday.map((topic) => (
                  <Badge key={topic} variant="neutral">
                    {topic}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-3 p-5">
          <h3 className="font-heading text-sm font-semibold text-ink">
            Revision Schedule (1 / 3 / 7 days)
          </h3>
          {data.dueRevisions.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              <span>No revisions due today. Great job staying caught up!</span>
            </div>
          ) : (
            <ul className="space-y-2">
              {data.dueRevisions.map((item) => (
                <li
                  key={item.topic}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border-subtle bg-surface px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-medium text-ink">
                      {item.topic}
                    </span>
                    <Badge
                      variant={item.status === "weak" ? "warning" : "success"}
                    >
                      {item.status} · {item.intervalDays}d
                    </Badge>
                  </div>
                  <Button
                    variant="outline"
                    loading={revisingTopic === item.topic}
                    disabled={revisingTopic !== null}
                    onClick={() => void handleRevise(item)}
                    className="h-8 px-2.5 text-[11px]"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Revise (3 Qs)</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {errorMsg && (
            <p role="alert" className="text-xs text-error">
              {errorMsg}
            </p>
          )}
        </Card>
      </div>

      {revision && (
        <Card className="flex flex-col gap-3 border-primary/30 bg-highlight/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-base font-semibold text-ink">
              Quick Revision: {revision.topic}
            </h3>
            <Button
              variant="outline"
              onClick={() => setRevision(null)}
              className="h-8 px-2.5 text-xs"
            >
              Close
            </Button>
          </div>
          <p className="text-sm leading-relaxed text-ink">{revision.summary}</p>
          <ol className="space-y-2 pl-4 text-sm text-ink list-decimal">
            {revision.questions.map((q, idx) => (
              <li key={idx} className="space-y-1">
                <p>{q.question}</p>
                <button
                  type="button"
                  onClick={() =>
                    setShowHints((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  {showHints[idx] ? "Hide hint" : "Show hint"}
                </button>
                {showHints[idx] && (
                  <p className="text-xs text-ink-muted">{q.answerHint}</p>
                )}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </section>
  );
}
