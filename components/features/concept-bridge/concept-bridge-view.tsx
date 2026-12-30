"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, MessageSquare, Sparkles, Volume2 } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Badge, Button, Card, Select, TextField } from "@/components/ui";
import { AudioPlayer } from "@/components/learning/audio-player";
import { SaveBundleButton } from "@/components/learning/save-bundle-button";
import { InteractiveConceptMap } from "./interactive-concept-map";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/ai/schemas";

interface DocumentOption {
  id: string;
  title: string;
  status: string;
}

interface TermItem {
  term: string;
  meaning: string;
}

interface ExplanationViewData {
  explanationId: string | null;
  concept: string;
  language: SupportedLanguage;
  original: string | null;
  simpleEnglish: string;
  localized: string;
  terms: TermItem[];
  analogy: string;
  takeaway: string;
  pageRefs: number[];
  cached?: boolean;
}

const PROMPT_SUGGESTIONS = [
  "Arithmetic Logic Unit (ALU)",
  "Instruction Pipelining",
  "Cache Memory Mapping",
  "Control Unit",
];

const LANGUAGE_SELECT_OPTIONS = SUPPORTED_LANGUAGES.map((code) => {
  const meta = LANGUAGE_LABELS[code];
  return {
    value: code,
    label: meta.beta ? `${meta.native} — Beta` : meta.native,
  };
});

function getTermPositions(count: number): Array<{ x: number; y: number }> {
  if (count <= 0) return [];
  const totalHeight = 250;
  const startY = 34;
  if (count === 1) return [{ x: 420, y: 137 }];
  const step = totalHeight / (count - 1);
  return Array.from({ length: count }, (_, idx) => ({
    x: 420,
    y: Math.round(startY + idx * step - 20),
  }));
}

export interface ConceptBridgeViewProps {
  initialConcept?: string;
  initialDocumentId?: string;
}

export function ConceptBridgeView({
  initialConcept = "",
  initialDocumentId = "",
}: ConceptBridgeViewProps) {
  const { t } = useI18n();
  const [docs, setDocs] = useState<DocumentOption[]>([]);
  const [documentId, setDocumentId] = useState<string>(initialDocumentId);
  const [conceptInput, setConceptInput] = useState(initialConcept);
  const [language, setLanguage] = useState<SupportedLanguage>("mr");
  const [active, setActive] = useState<ExplanationViewData | null>(null);
  const [selectedTermIndex, setSelectedTermIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch("/api/documents")
      .then(async (res) => {
        if (!res.ok) return [];
        const json = (await res.json()) as { documents?: DocumentOption[] };
        return (json.documents ?? []).filter((d) => d.status === "ready");
      })
      .then((readyDocs) => {
        if (mounted) setDocs(readyDocs);
      })
      .catch(() => {
        // Keep picker at "No document" if offline or unavailable.
      });

    return () => {
      mounted = false;
    };
  }, []);

  const requestExplanation = async (
    targetConcept: string,
    targetLanguage: SupportedLanguage,
    targetDocId: string
  ) => {
    const trimmed = targetConcept.trim();
    if (trimmed.length < 2) {
      setErrorMsg("Please enter a concept with at least 2 characters.");
      setStatusMessage("Validation error: concept too short.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setStatusMessage(
      `Generating ${LANGUAGE_LABELS[targetLanguage].name} explanation for ${trimmed}...`
    );

    try {
      const res = await fetch("/api/concept/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: targetDocId || null,
          concept: trimmed,
          language: targetLanguage,
          level: "simple",
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: { code?: string; message?: string };
        explanationId?: string | null;
        language?: SupportedLanguage;
        original?: string | null;
        simpleEnglish?: string;
        localized?: string;
        terms?: TermItem[];
        analogy?: string;
        takeaway?: string;
        pageRefs?: number[];
        cached?: boolean;
      };

      if (!res.ok) {
        const msg =
          json.error?.message ??
          "Could not generate explanation. Please try again.";
        setErrorMsg(msg);
        setStatusMessage(`Error: ${msg}`);
        return;
      }

      const resolvedLang = json.language ?? targetLanguage;
      setAudioUrl(null);
      setAudioError(null);
      setActive({
        explanationId:
          typeof json.explanationId === "string" ? json.explanationId : null,
        concept: trimmed,
        language: resolvedLang,
        original: json.original ?? null,
        simpleEnglish: json.simpleEnglish ?? "",
        localized: json.localized ?? "",
        terms: Array.isArray(json.terms) ? json.terms : [],
        analogy: json.analogy ?? "",
        takeaway: json.takeaway ?? "",
        pageRefs: Array.isArray(json.pageRefs) ? json.pageRefs : [],
        cached: Boolean(json.cached),
      });
      setSelectedTermIndex(0);
      setStatusMessage(
        json.cached
          ? `Loaded saved ${LANGUAGE_LABELS[resolvedLang].name} explanation for ${trimmed}.`
          : `Ready: ${LANGUAGE_LABELS[resolvedLang].name} explanation for ${trimmed}.`
      );
    } catch {
      const msg = "Network error. Please check your connection and try again.";
      setErrorMsg(msg);
      setStatusMessage(`Error: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const handleListenLocalized = async () => {
    if (audioLoading || !active?.explanationId) return;
    setAudioLoading(true);
    setAudioError(null);
    setStatusMessage(`Generating ${langMeta.name} audio...`);

    try {
      const res = await fetch("/api/audio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          explanationId: active.explanationId,
          part: "localized",
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        audioUrl?: string;
        error?: { message?: string };
      };

      if (!res.ok || !json.audioUrl) {
        const msg =
          json.error?.message ?? "Could not generate audio right now. Please try again.";
        setAudioError(msg);
        setStatusMessage(`Audio error: ${msg}`);
        return;
      }

      setAudioUrl(json.audioUrl);
      setStatusMessage(`${langMeta.name} audio ready.`);
    } catch {
      const msg = "Network error while generating audio. Please try again.";
      setAudioError(msg);
      setStatusMessage(`Audio error: ${msg}`);
    } finally {
      setAudioLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void requestExplanation(conceptInput, language, documentId);
  };

  const langMeta = LANGUAGE_LABELS[active?.language ?? language];
  const selectedLangMeta = LANGUAGE_LABELS[language];
  const termPositions = getTermPositions(active?.terms.length ?? 0);
  const selectedTerm = active
    ? (active.terms[selectedTermIndex] ?? active.terms[0])
    : undefined;

  const documentOptions = [
    { value: "", label: t("bridge.noDocument") },
    ...docs.map((doc) => ({ value: doc.id, label: doc.title })),
  ];

  const shortCenterLabel =
    active && active.concept.length > 20
      ? `${active.concept.slice(0, 18)}…`
      : (active?.concept ?? "");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      {/* Screen reader status announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {/* Header card */}
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                {t("bridge.title")}
              </h1>
              {active ? (
                active.cached ? (
                  <Badge variant="neutral">Cached</Badge>
                ) : (
                  <Badge variant="success">Live AI</Badge>
                )
              ) : null}
              {selectedLangMeta.beta && (
                <Badge variant="warning">Beta language</Badge>
              )}
            </div>
            <p className="text-sm text-ink-muted">
              {t("bridge.subtitle")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SaveBundleButton
              itemType="concept"
              sourceId={active?.explanationId ?? null}
              title={active?.concept}
              disabled={!active?.explanationId}
              label={t("common.save")}
              className="h-10"
            />
            <Link
              href="/tutor"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-control border border-border-subtle bg-card px-3.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <MessageSquare className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              <span>{t("common.askAi")}</span>
            </Link>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_220px_220px_auto] xl:items-end"
        >
          <TextField
            label={t("bridge.conceptLabel")}
            value={conceptInput}
            onChange={(event) => setConceptInput(event.target.value)}
            placeholder={t("bridge.conceptPlaceholder")}
            maxLength={2000}
            required
          />
          <Select
            label={t("bridge.documentLabel")}
            options={documentOptions}
            value={documentId}
            onChange={(event) => setDocumentId(event.target.value)}
          />
          <Select
            label={t("bridge.explainIn")}
            options={LANGUAGE_SELECT_OPTIONS}
            value={language}
            onChange={(event) =>
              setLanguage(event.target.value as SupportedLanguage)
            }
          />
          <Button
            type="submit"
            variant="primary"
            loading={loading}
            className="px-5"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>
              {loading ? t("bridge.explaining") : t("bridge.explainButton")}
            </span>
          </Button>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-control border border-error/30 bg-error-bg px-3.5 py-2.5 text-xs font-medium text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-muted">
            {t("bridge.quickTopics")}
          </span>
          {PROMPT_SUGGESTIONS.map((label) => {
            const isActive =
              active?.concept.toLowerCase() === label.toLowerCase();
            return (
              <button
                key={label}
                type="button"
                disabled={loading}
                onClick={() => {
                  setConceptInput(label);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isActive
                    ? "border-primary bg-highlight text-on-highlight"
                    : "border-border-subtle bg-surface-muted text-ink hover:border-border-strong"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Improved interactive Concept Map (flow, hierarchy, comparison, timeline, network) */}
      <InteractiveConceptMap
        docs={docs}
        initialDocumentId={documentId}
        initialLanguage={language}
      />

      {/* Main split or clean empty state */}
      {!active ? (
        <Card className="flex flex-col items-center gap-2.5 py-14 text-center">
          <Sparkles className="h-7 w-7 text-primary" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-ink">
            {t("bridge.emptyTitle")}
          </h2>
          <p className="max-w-md text-sm text-ink-muted">
            {t("bridge.emptyText")}
          </p>
        </Card>
      ) : (
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px] xl:items-start">
        {/* Centered navy relationship map */}
        <section
          aria-label="Concept term map"
          className="flex flex-col gap-4 rounded-card border border-navy-border bg-sidebar p-5 text-on-sidebar"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-sm font-semibold text-on-sidebar">
                {t("bridge.termMap")}
              </h2>
              <p className="text-xs text-sidebar-muted">
                {t("bridge.termMapHint")}
              </p>
            </div>
            <Badge variant="navy">
              {active.terms.length} {active.terms.length === 1 ? "term" : "terms"}
            </Badge>
          </div>

          <div className="flex min-h-[340px] items-center justify-center rounded-control border border-navy-border/60 bg-navy-surface/35 p-4">
            <svg
              viewBox="0 0 610 318"
              role="group"
              aria-label={`Term map for ${active.concept}`}
              className="h-auto w-full max-w-[610px] select-none"
            >
              {/* Connection lines */}
              {active.terms.map((termObj, index) => {
                const pos = termPositions[index];
                if (!pos) return null;
                const isSelected = index === selectedTermIndex;
                return (
                  <path
                    key={`${termObj.term}-${index}`}
                    d={`M 230 159 C 310 159, 320 ${pos.y + 20}, ${pos.x - 10} ${pos.y + 20}`}
                    fill="none"
                    stroke={isSelected ? "#60A5FA" : "#3B547E"}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Center/left concept node */}
              <rect
                x="24"
                y="112"
                width="206"
                height="94"
                rx="12"
                fill="#315FA8"
                stroke="#93C5FD"
                strokeWidth="2"
              />
              <text
                x="127"
                y="150"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="14"
                fontWeight="600"
                fontFamily="var(--font-heading)"
              >
                {shortCenterLabel}
              </text>
              <text
                x="127"
                y="174"
                textAnchor="middle"
                fill="#EAF0FA"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                Explain in: {langMeta.name}
              </text>

              {/* Term nodes */}
              {active.terms.map((termObj, index) => {
                const pos = termPositions[index];
                if (!pos) return null;
                const isSelected = index === selectedTermIndex;
                const displayTerm =
                  termObj.term.length > 20
                    ? `${termObj.term.slice(0, 18)}…`
                    : termObj.term;
                return (
                  <g
                    key={`${termObj.term}-${index}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={termObj.term}
                    onClick={() => setSelectedTermIndex(index)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedTermIndex(index);
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    <rect
                      x={pos.x - 10}
                      y={pos.y}
                      width="180"
                      height="40"
                      rx="8"
                      fill={isSelected ? "#1F3B68" : "#192945"}
                      stroke={isSelected ? "#60A5FA" : "#2B3F63"}
                      strokeWidth={isSelected ? 2 : 1.5}
                    />
                    <text
                      x={pos.x + 80}
                      y={pos.y + 25}
                      textAnchor="middle"
                      fill={isSelected ? "#FFFFFF" : "#CBD5E1"}
                      fontSize="12"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                    >
                      {displayTerm}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {selectedTerm && (
            <div className="rounded-control border border-navy-border bg-navy-surface/80 px-4 py-3">
              <p className="font-mono text-xs font-semibold text-white">
                {selectedTerm.term}
              </p>
              <p className="mt-0.5 text-xs text-sidebar-muted">
                {selectedTerm.meaning}
              </p>
            </div>
          )}
        </section>

        {/* Right: exact 6 explanation cards */}
        <Card className="flex flex-col gap-3.5 p-5" aria-live="polite" aria-busy={loading}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-primary">
                {t("bridge.sixPart")}
              </p>
              <h2 className="font-heading text-lg font-semibold text-ink">
                {active.concept}
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge variant="primary">
                {langMeta.beta ? `${langMeta.name} (Beta)` : langMeta.name}
              </Badge>
            </div>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-ink">
                {t("bridge.original")}
              </h3>
              {active.pageRefs.length > 0 && (
                <span className="font-mono text-[10px] text-ink-muted">
                  Pages: {active.pageRefs.join(", ")}
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              {active.original ??
                "Not found in the selected document (general explanation shown)."}
            </p>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-ink">
              {t("bridge.simpleEnglish")}
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              {active.simpleEnglish}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 rounded-control border border-primary/40 bg-highlight/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-semibold text-ink">
                  {langMeta.name}
                </h3>
                {langMeta.beta && <Badge variant="warning">Beta</Badge>}
              </div>
              <Button
                variant="outline"
                loading={audioLoading}
                disabled={audioLoading || !active.explanationId}
                onClick={() => void handleListenLocalized()}
                className="h-8 px-2.5 text-xs"
              >
                {!audioLoading && (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {audioLoading ? t("common.generating") : t("common.listen")}
                </span>
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-ink">
              {active.localized}
            </p>
            {!active.explanationId && (
              <p className="text-[11px] text-ink-muted">
                Audio is available after this explanation is saved.
              </p>
            )}
            {audioError && (
              <p
                role="alert"
                className="flex items-start gap-1.5 text-[11px] font-medium text-error"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{audioError}</span>
              </p>
            )}
            {audioUrl && (
              <AudioPlayer
                src={audioUrl}
                label={`${langMeta.name} explanation audio`}
                autoPlay
                onError={(msg) => setAudioError(msg)}
              />
            )}
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <h3 className="mb-2 text-xs font-semibold text-ink">
              {t("bridge.technicalTerms")}
            </h3>
            <ul className="space-y-1.5">
              {active.terms.map((item, idx) => (
                <li
                  key={`${item.term}-${idx}`}
                  className={`rounded-badge px-2 py-1 text-xs ${
                    idx === selectedTermIndex
                      ? "bg-highlight text-on-highlight"
                      : "text-ink-muted"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedTermIndex(idx)}
                    className="w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    <span className="font-mono font-semibold text-ink">
                      {item.term}:
                    </span>{" "}
                    {item.meaning}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-ink">
              {t("bridge.analogy")}
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              {active.analogy}
            </p>
          </div>

          <div className="rounded-control border border-highlight bg-highlight p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-on-highlight">
              {t("bridge.keyTakeaway")}
            </h3>
            <p className="text-xs font-medium leading-relaxed text-on-highlight">
              {active.takeaway}
            </p>
          </div>
        </Card>
      </div>
      )}
    </div>
  );
}
