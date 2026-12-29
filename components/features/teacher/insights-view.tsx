"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, BarChart3, Lightbulb, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";

interface TopicCount {
  topic: string;
  count: number;
}

interface ClusterSummary {
  id: string;
  topic: string;
  label: string;
  suggestion: string;
  count: number;
}

interface InsightsPayload {
  totals: {
    doubts: number;
    clusters: number;
    topics: number;
  };
  topics: TopicCount[];
  clusters: ClusterSummary[];
  suggestions: string[];
  minStudentsRequired: number;
}

export function InsightsView() {
  const [data, setData] = useState<InsightsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [clustering, setClustering] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/doubts/insights");
      const json = (await res.json().catch(() => ({}))) as InsightsPayload & {
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Could not load teacher insights.");
      }
      setData(json);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load teacher insights."
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/doubts/insights")
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as InsightsPayload & {
          error?: { message?: string };
        };
        if (!res.ok) {
          throw new Error(json.error?.message ?? "Could not load teacher insights.");
        }
        return json;
      })
      .then((json) => {
        if (active) {
          setData(json);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load teacher insights."
          );
          setData(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRunClustering = async () => {
    if (clustering) return;
    setClustering(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/doubts/cluster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: 14 }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        clustersUpdated?: number;
        usedFallback?: boolean;
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Clustering failed.");
      }
      setNotice(
        json.usedFallback
          ? `Updated ${json.clustersUpdated ?? 0} cluster(s) using keyword grouping fallback.`
          : `Updated ${json.clustersUpdated ?? 0} cluster(s) using Gemini.`
      );
      await loadInsights();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Clustering failed.");
    } finally {
      setClustering(false);
    }
  };

  const maxTopicCount = Math.max(
    1,
    ...(data?.topics.map((t) => t.count) ?? [1])
  );

  return (
    <div className="min-h-screen bg-surface px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                Teacher Insights
              </h1>
              <Badge variant="success">Live student data</Badge>
            </div>
            <p className="text-sm text-ink-muted">
              Anonymized topic summaries from opted-in student questions.
              Clusters appear only when at least {data?.minStudentsRequired ?? 3}{" "}
              different students ask about a topic.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="primary"
              loading={clustering}
              onClick={() => void handleRunClustering()}
              className="h-10 px-4 text-xs"
            >
              {!clustering && <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{clustering ? "Clustering..." : "Run Clustering"}</span>
            </Button>

            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-control border border-border-subtle bg-card px-3.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Home
            </Link>
          </div>
        </header>

        <div className="flex items-start gap-2 rounded-control border border-highlight bg-highlight/60 px-4 py-3 text-xs text-on-highlight">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Privacy protection: Student names, emails, user IDs, and exact
            questions are never shown here. Only anonymized summaries from
            topics asked by at least 3 different students are displayed.
          </p>
        </div>

        {notice && (
          <div className="rounded-control border border-success/30 bg-success-bg px-4 py-2.5 text-xs font-medium text-success">
            {notice}
          </div>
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

        {loading ? (
          <div className="grid gap-4 md:grid-cols-3 animate-pulse">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-28 rounded-card border border-border-subtle bg-card"
              />
            ))}
          </div>
        ) : !data || data.clusters.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 py-14 text-center">
            <BarChart3 className="h-8 w-8 text-ink-muted" aria-hidden="true" />
            <h2 className="font-heading text-lg font-semibold text-ink">
              No student clusters yet
            </h2>
            <p className="max-w-md text-sm text-ink-muted">
              Insights appear only after at least{" "}
              {data?.minStudentsRequired ?? 3} different students opt in to
              anonymous sharing on the AI Tutor page and ask about the same
              topic, followed by clicking Run Clustering.
            </p>
          </Card>
        ) : (
          <>
            {/* Totals */}
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="p-5">
                <p className="text-xs font-medium text-ink-muted">
                  Questions in visible clusters
                </p>
                <p className="mt-1 font-heading text-3xl font-semibold text-ink tabular-nums">
                  {data.totals.doubts}
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-medium text-ink-muted">
                  Confusion clusters
                </p>
                <p className="mt-1 font-heading text-3xl font-semibold text-ink tabular-nums">
                  {data.totals.clusters}
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-medium text-ink-muted">
                  Topics covered
                </p>
                <p className="mt-1 font-heading text-3xl font-semibold text-ink tabular-nums">
                  {data.totals.topics}
                </p>
              </Card>
            </div>

            {/* Topics breakdown */}
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="font-heading text-base font-semibold text-ink">
                Top Confusing Topics
              </h2>
              <div className="flex flex-col gap-2.5">
                {data.topics.map((t) => (
                  <div key={t.topic} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{t.topic}</span>
                      <span className="font-mono text-ink-muted tabular-nums">
                        {t.count}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${Math.max(8, Math.round((t.count / maxTopicCount) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Summarized clusters (never exact questions) */}
            <section className="flex flex-col gap-3">
              <h2 className="font-heading text-base font-semibold text-ink">
                Cluster Summaries
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                {data.clusters.map((cluster) => (
                  <Card key={cluster.id} className="flex flex-col gap-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="primary">{cluster.topic}</Badge>
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        {cluster.count} {cluster.count === 1 ? "question" : "questions"}
                      </span>
                    </div>
                    <h3 className="font-heading text-sm font-semibold text-ink">
                      {cluster.label}
                    </h3>
                    <div className="mt-auto flex items-start gap-2 rounded-control border border-border-subtle bg-surface p-3 text-xs text-ink-muted">
                      <Lightbulb
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{cluster.suggestion}</span>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
