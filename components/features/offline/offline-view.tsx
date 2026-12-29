"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  GitFork,
  Network,
  StickyNote,
  Trash2,
  WifiOff,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { AudioPlayer } from "@/components/learning/audio-player";
import {
  deleteOfflineBundle,
  listOfflineBundles,
  type OfflineBundleRecord,
} from "@/lib/offline/store";
import { getBundleSummary, type BundleItemType } from "@/lib/bundles/snapshot";

const CATEGORY_LABEL: Record<BundleItemType, string> = {
  lesson: "Lesson",
  diagram: "Diagram",
  concept: "Concept Bridge",
  note: "Saved Note",
};

const CATEGORY_ICON = {
  lesson: BookOpen,
  diagram: Network,
  concept: GitFork,
  note: StickyNote,
};

function OfflineBundleDetail({
  record,
  onDelete,
}: {
  record: OfflineBundleRecord;
  onDelete: () => void;
}) {
  const [practicePicks, setPracticePicks] = useState<Record<string, number>>({});

  // Create object URLs from stored Blobs and always revoke on cleanup
  const imageUrls = useMemo(
    () =>
      record.imageBlobs.map((item) => ({
        key: item.key,
        url: URL.createObjectURL(item.blob),
      })),
    [record.imageBlobs]
  );

  const audioUrl = useMemo(
    () => (record.audioBlob ? URL.createObjectURL(record.audioBlob) : null),
    [record.audioBlob]
  );

  useEffect(() => {
    return () => {
      for (const img of imageUrls) {
        URL.revokeObjectURL(img.url);
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [imageUrls, audioUrl]);

  const analysis =
    record.diagramAnalysis && typeof record.diagramAnalysis === "object"
      ? (record.diagramAnalysis as {
          description?: string;
          components?: Array<{ id?: string; name?: string; explanation?: string }>;
        })
      : null;

  const content = record.content ?? {};
  const fromDoc = content.fromDocument as
    | { explanation?: string; steps?: string[]; example?: string | null; takeaway?: string | null }
    | null
    | undefined;
  const genKnow = content.generalKnowledge as
    | { explanation?: string; steps?: string[]; example?: string | null; takeaway?: string | null }
    | null
    | undefined;

  return (
    <Card className="flex flex-col gap-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">{CATEGORY_LABEL[record.itemType]}</Badge>
            <Badge variant="neutral">{record.subject}</Badge>
          </div>
          <h2 className="font-heading text-xl font-semibold text-ink">
            {record.title}
          </h2>
          <p className="text-xs text-ink-muted">
            Downloaded {new Date(record.savedAt).toLocaleString()} · Stored locally
            in IndexedDB
          </p>
        </div>

        <Button
          variant="outline"
          onClick={onDelete}
          className="h-9 border-error/30 px-3 text-xs text-error hover:bg-error-bg"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Remove offline copy</span>
        </Button>
      </div>

      {/* Stored audio Blob */}
      {audioUrl && (
        <AudioPlayer
          src={audioUrl}
          label={`${record.title} offline audio`}
        />
      )}

      {/* Stored image Blobs */}
      {imageUrls.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {imageUrls.map((img) => (
            <figure
              key={img.key}
              className="overflow-hidden rounded-control border border-border-subtle bg-sidebar p-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.url}
                alt={`${record.title} — ${img.key}`}
                className="max-h-80 w-full object-contain bg-white rounded-badge"
              />
              <figcaption className="mt-1.5 text-center font-mono text-[10px] text-sidebar-muted">
                {img.key}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {/* Main text snapshot */}
      <div className="flex flex-col gap-3">
        {getBundleSummary(record.itemType, content) && (
          <div className="rounded-control border border-border-subtle bg-surface p-4">
            <h3 className="mb-1 text-xs font-semibold text-ink">Summary</h3>
            <p className="text-sm leading-relaxed text-ink-muted">
              {getBundleSummary(record.itemType, content)}
            </p>
          </div>
        )}

        {record.itemType === "concept" && (
          <div className="grid gap-3 md:grid-cols-2">
            {typeof content.localized === "string" && content.localized && (
              <div className="rounded-control border border-primary/30 bg-highlight/60 p-4">
                <h3 className="mb-1 text-xs font-semibold text-ink">
                  Localized explanation
                </h3>
                <p className="text-xs leading-relaxed text-ink">
                  {content.localized}
                </p>
              </div>
            )}
            {typeof content.analogy === "string" && content.analogy && (
              <div className="rounded-control border border-border-subtle bg-surface p-4">
                <h3 className="mb-1 text-xs font-semibold text-ink">Analogy</h3>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {content.analogy}
                </p>
              </div>
            )}
            {typeof content.takeaway === "string" && content.takeaway && (
              <div className="rounded-control border border-highlight bg-highlight p-4 md:col-span-2">
                <h3 className="mb-1 text-xs font-semibold text-on-highlight">
                  Key takeaway
                </h3>
                <p className="text-xs font-medium text-on-highlight">
                  {content.takeaway}
                </p>
              </div>
            )}
          </div>
        )}

        {record.itemType === "note" && (fromDoc || genKnow) && (
          <div className="flex flex-col gap-3">
            {fromDoc?.steps && fromDoc.steps.length > 0 && (
              <div className="rounded-control border border-border-subtle bg-surface p-4">
                <h3 className="mb-1 text-xs font-semibold text-ink">
                  Steps (from document)
                </h3>
                <ol className="list-decimal space-y-1 pl-4 text-xs text-ink-muted">
                  {fromDoc.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>
            )}
            {genKnow?.explanation && (
              <div className="rounded-control border border-warning/30 bg-warning-bg/50 p-4">
                <Badge variant="warning" className="mb-2">
                  General knowledge, not from your PDF
                </Badge>
                <p className="text-xs leading-relaxed text-ink">
                  {genKnow.explanation}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full diagram analysis */}
      {analysis && (
        <div className="flex flex-col gap-3 rounded-control border border-border-subtle bg-surface p-4">
          <h3 className="font-heading text-sm font-semibold text-ink">
            Diagram Components & Explanations
          </h3>
          {analysis.description && (
            <p className="text-xs leading-relaxed text-ink-muted">
              {analysis.description}
            </p>
          )}
          {Array.isArray(analysis.components) && analysis.components.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {analysis.components.map((comp, idx) => (
                <div
                  key={comp.id ?? idx}
                  className="rounded-badge border border-border-subtle bg-card p-3"
                >
                  <p className="text-xs font-semibold text-ink">{comp.name}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {comp.explanation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Practice quizzes (NO answer keys stored offline) */}
      {record.practiceQuizzes.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-border-subtle pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-heading text-sm font-semibold text-ink">
              Practice Quiz Questions (Offline Mode)
            </h3>
            <Badge variant="neutral">No answer key stored offline</Badge>
          </div>
          <p className="text-xs text-ink-muted">
            Practice picking options here. Answer checking and grading require an
            internet connection.
          </p>

          {record.practiceQuizzes.map((quiz) => (
            <div
              key={quiz.id}
              className="flex flex-col gap-3 rounded-control border border-border-subtle bg-surface p-4"
            >
              <p className="text-xs font-semibold text-ink">{quiz.topic}</p>
              {quiz.questions.map((q, qIdx) => {
                const key = `${quiz.id}-${q.id}`;
                return (
                  <fieldset key={key} className="flex flex-col gap-1.5">
                    <legend className="text-xs font-medium text-ink">
                      Q{qIdx + 1}. {q.text}
                    </legend>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => (
                        <label
                          key={optIdx}
                          className={`flex items-start gap-2 rounded-badge border p-2 text-xs cursor-pointer ${
                            practicePicks[key] === optIdx
                              ? "border-primary bg-highlight text-on-highlight"
                              : "border-border-subtle bg-card text-ink-muted"
                          }`}
                        >
                          <input
                            type="radio"
                            name={key}
                            checked={practicePicks[key] === optIdx}
                            onChange={() =>
                              setPracticePicks((prev) => ({
                                ...prev,
                                [key]: optIdx,
                              }))
                            }
                            className="mt-0.5 accent-primary"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function OfflineView() {
  const [bundles, setBundles] = useState<OfflineBundleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listOfflineBundles()
      .then((rows) => {
        if (!active) return;
        setBundles(rows);
        setSelectedKey(rows[0]?.storageKey ?? null);
      })
      .catch(() => {
        if (active) setErrorMsg("Could not read offline storage in this browser.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRemove = async (record: OfflineBundleRecord) => {
    await deleteOfflineBundle(record.userId, record.bundleId);
    setBundles((prev) => {
      const next = prev.filter((b) => b.storageKey !== record.storageKey);
      if (selectedKey === record.storageKey) {
        setSelectedKey(next[0]?.storageKey ?? null);
      }
      return next;
    });
  };

  const selected =
    bundles.find((b) => b.storageKey === selectedKey) ?? bundles[0] ?? null;

  return (
    <div className="min-h-screen bg-surface px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-control bg-sidebar text-white font-heading font-bold">
              A
            </span>
            <div>
              <h1 className="font-heading text-xl font-semibold text-ink">
                ArthAI Offline Study Space
              </h1>
              <p className="text-xs text-ink-muted">
                Reads only from bundles saved on this device (IndexedDB).
              </p>
            </div>
          </div>

          <Link
            href="/library"
            className="inline-flex h-10 items-center rounded-control border border-border-subtle bg-card px-4 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            Back to Library
          </Link>
        </header>

        {/* Honest offline notice */}
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-control border border-warning/30 bg-warning-bg px-4 py-3 text-xs text-warning"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="font-medium">
            You are viewing offline study bundles. AI features (AI Tutor chat,
            Concept Bridge generation, Diagram analysis, Quiz grading, Voice
            input, and new Audio generation) need internet.
          </p>
        </div>

        {errorMsg && (
          <Card className="border-error/30 bg-error-bg/40 p-4 text-xs text-error">
            {errorMsg}
          </Card>
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-3 animate-pulse">
            <div className="h-32 rounded-card border border-border-subtle bg-card" />
            <div className="h-32 rounded-card border border-border-subtle bg-card md:col-span-2" />
          </div>
        ) : bundles.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 py-14 text-center">
            <WifiOff className="h-8 w-8 text-ink-muted" aria-hidden="true" />
            <h2 className="font-heading text-lg font-semibold text-ink">
              No downloaded bundles on this device
            </h2>
            <p className="max-w-md text-sm text-ink-muted">
              When you have internet, open My Library and click Download on any
              saved lesson, diagram, concept bridge, or note to study it offline.
            </p>
            <Link
              href="/library"
              className="mt-1 inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
            >
              Open My Library
            </Link>
          </Card>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
            <aside className="flex flex-col gap-2">
              <p className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Downloaded ({bundles.length})
              </p>
              {bundles.map((b) => {
                const Icon = CATEGORY_ICON[b.itemType];
                const isSelected = selected?.storageKey === b.storageKey;
                return (
                  <button
                    key={b.storageKey}
                    type="button"
                    onClick={() => setSelectedKey(b.storageKey)}
                    className={`flex flex-col gap-1 rounded-control border p-3.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "border-primary bg-highlight/60"
                        : "border-border-subtle bg-card hover:border-border-strong"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{CATEGORY_LABEL[b.itemType]}</span>
                    </div>
                    <p className="text-sm font-semibold text-ink">{b.title}</p>
                    <p className="text-[11px] text-ink-muted">{b.subject}</p>
                  </button>
                );
              })}
            </aside>

            {selected && (
              <OfflineBundleDetail
                key={selected.storageKey}
                record={selected}
                onDelete={() => void handleRemove(selected)}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
