"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Volume2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Badge, Button, Card } from "@/components/ui";
import { useLearningSync } from "@/components/learning/learning-sync-provider";
import { SaveBundleButton } from "@/components/learning/save-bundle-button";
import { ConnectionArrows } from "@/components/features/explorer/connection-arrows";
import type { DiagramAnalysis, DiagramComponent } from "@/lib/ai/diagram";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/ai/schemas";

const SPEECH_LOCALE: Record<SupportedLanguage, string> = {
  en: "en-IN",
  mr: "mr-IN",
  hi: "hi-IN",
  gu: "gu-IN",
  kn: "kn-IN",
};

export interface DiagramExplorerViewProps {
  diagramId: string;
  documentId: string;
  pageNumber: number;
  model: string | null;
  imageUrl: string | null;
  analysis: DiagramAnalysis;
  initialAudioLanguage?: SupportedLanguage;
}

const MIN_ZOOM = 75;
const MAX_ZOOM = 200;
const ZOOM_STEP = 25;

function bboxArea(comp: DiagramComponent): number {
  return comp.bbox.width * comp.bbox.height;
}

function confidenceBadgeVariant(
  confidence: "high" | "medium" | "low"
): "success" | "warning" | "error" {
  if (confidence === "high") return "success";
  if (confidence === "medium") return "warning";
  return "error";
}

export function DiagramExplorerView({
  diagramId,
  documentId,
  pageNumber,
  model: initialModel,
  imageUrl,
  analysis: initialAnalysis,
  initialAudioLanguage = "en",
}: DiagramExplorerViewProps) {
  const { t } = useI18n();
  const { loadAndPlay, track, activeSentenceText, isPlaying } = useLearningSync();
  const [analysis, setAnalysis] = useState<DiagramAnalysis>(initialAnalysis);
  const [model, setModel] = useState<string | null>(initialModel);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [reanalyzeError, setReanalyzeError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialAnalysis.components[0]?.id ?? null
  );
  const [stepIndex, setStepIndex] = useState<number>(-1);
  const [zoom, setZoom] = useState(100);
  const [query, setQuery] = useState("");
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");
  const [imgSize, setImgSize] = useState({ width: 1000, height: 700 });
  const [audioLoading, setAudioLoading] = useState(false);
  const [walkthroughLoading, setWalkthroughLoading] = useState(false);
  const [audioLanguage, setAudioLanguage] =
    useState<SupportedLanguage>(initialAudioLanguage);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [audioError, setAudioError] = useState<string | null>(null);

  // Derive active narration step automatically from the shared audio dock when
  // the full diagram walkthrough is loaded/playing.
  const isWalkthroughTrackActive = Boolean(
    track && track.id.startsWith(`diag-walk-${diagramId}-`)
  );
  const syncedStepIndex = useMemo(() => {
    if (!isWalkthroughTrackActive || !activeSentenceText || analysis.narration.length === 0) {
      return -1;
    }
    const needle = activeSentenceText.trim().slice(0, 28).toLowerCase();
    if (needle.length < 6) return -1;
    return analysis.narration.findIndex((s) =>
      s.text.toLowerCase().includes(needle)
    );
  }, [isWalkthroughTrackActive, activeSentenceText, analysis.narration]);
  const effectiveStepIndex = syncedStepIndex >= 0 ? syncedStepIndex : stepIndex;

  const isGenerated = analysis.mode === "generated" || (!imageUrl && model === "ai-generated");

  const componentById = useMemo(() => {
    const map = new Map<string, DiagramComponent>();
    for (const c of analysis.components) map.set(c.id, c);
    return map;
  }, [analysis.components]);

  // Draw largest boxes first so smaller boxes sit on top and remain clickable.
  const orderedComponents = useMemo(
    () =>
      [...analysis.components]
        .filter((c) => !hiddenIds.has(c.id))
        .sort((a, b) => bboxArea(b) - bboxArea(a)),
    [analysis.components, hiddenIds]
  );

  const visibleComponents = useMemo(
    () => analysis.components.filter((c) => !hiddenIds.has(c.id)),
    [analysis.components, hiddenIds]
  );
  const selectedVisibleIndex = selectedId
    ? visibleComponents.findIndex((c) => c.id === selectedId)
    : -1;

  const selected = selectedId ? componentById.get(selectedId) ?? null : null;
  const activeStep =
    effectiveStepIndex >= 0 && effectiveStepIndex < analysis.narration.length
      ? analysis.narration[effectiveStepIndex]
      : null;

  const highlightedIds = useMemo(() => {
    const ids = new Set<string>();
    if (activeStep) {
      for (const id of activeStep.componentIds) ids.add(id);
    }
    if (selectedId) ids.add(selectedId);
    return ids;
  }, [activeStep, selectedId]);

  const connectedIds = useMemo(() => {
    const ids = new Set<string>();
    if (!selectedId) return ids;
    for (const conn of analysis.connections) {
      if (conn.from === selectedId) ids.add(conn.to);
      if (conn.to === selectedId) ids.add(conn.from);
    }
    return ids;
  }, [analysis.connections, selectedId]);

  const relatedConnections = useMemo(() => {
    if (!selectedId) {
      return {
        inputs: [],
        outputs: [],
        relatedIds: [] as string[],
        textList: [] as Array<{ id: string; text: string; isOutgoing: boolean; uncertain: boolean }>,
      };
    }
    const inputs = analysis.connections
      .filter((c) => c.to === selectedId || (c.direction === "two-way" && c.from === selectedId))
      .map((c) => ({
        otherId: c.to === selectedId ? c.from : c.to,
        label: c.label || "connection",
      }));
    const outputs = analysis.connections
      .filter((c) => c.from === selectedId || (c.direction === "two-way" && c.to === selectedId))
      .map((c) => ({
        otherId: c.from === selectedId ? c.to : c.from,
        label: c.label || "connection",
      }));
    const relSet = new Set<string>();
    const textList: Array<{ id: string; text: string; isOutgoing: boolean; uncertain: boolean }> = [];
    for (let i = 0; i < analysis.connections.length; i += 1) {
      const c = analysis.connections[i];
      if (c.from !== selectedId && c.to !== selectedId) continue;
      if (c.from === selectedId) relSet.add(c.to);
      if (c.to === selectedId) relSet.add(c.from);
      const fromName = componentById.get(c.from)?.name ?? c.from;
      const toName = componentById.get(c.to)?.name ?? c.to;
      const sym =
        c.direction === "two-way"
          ? "↔"
          : c.direction === "one-way"
            ? "→"
            : "—";
      const labelPart = c.label.trim() ? `: ${c.label.trim()}` : "";
      textList.push({
        id: `${c.from}-${c.to}-${i}`,
        text: `${fromName} ${sym} ${toName}${labelPart}`,
        isOutgoing: c.from === selectedId,
        uncertain: Boolean(c.uncertain),
      });
    }
    return { inputs, outputs, relatedIds: Array.from(relSet), textList };
  }, [analysis.connections, componentById, selectedId]);

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return analysis.components;
    return analysis.components.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.explanation.toLowerCase().includes(q)
    );
  }, [analysis.components, query]);

  const selectComponent = (id: string) => {
    const comp = componentById.get(id);
    if (!comp) return;
    setSelectedId(id);
    setStepIndex(-1);
    setAnnouncement(
      `Selected ${comp.name} (${comp.kind}, ${comp.confidence} confidence). ${comp.explanation}`
    );
  };

  const goToStep = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= analysis.narration.length) return;
    const step = analysis.narration[nextIdx];
    setStepIndex(nextIdx);
    const firstId = step.componentIds[0] ?? null;
    if (firstId) setSelectedId(firstId);
    setAnnouncement(
      `Narration step ${nextIdx + 1} of ${analysis.narration.length}: ${step.text}`
    );
  };

  const handlePlayWalkthrough = async () => {
    if (analysis.narration.length === 0 || walkthroughLoading) return;
    setAudioError(null);
    const cacheKey = `walkthrough:${audioLanguage}`;
    const fullTranscript = analysis.narration
      .map((s) => s.text.trim())
      .filter(Boolean)
      .join(" ");

    const playInDock = (url: string) => {
      loadAndPlay({
        id: `diag-walk-${diagramId}-${audioLanguage}`,
        title: `${analysis.title} · Walkthrough`,
        audioUrl: url,
        transcript: fullTranscript,
        language: audioLanguage,
        targetType: "diagram",
        targetId: diagramId,
        documentId,
        diagramId,
        diagramComponentId: analysis.narration[0]?.componentIds[0] ?? null,
        pageNumber,
        sourceHref: `/explorer/${diagramId}`,
        timingMode: "estimated",
      });
    };

    if (audioUrls[cacheKey]) {
      playInDock(audioUrls[cacheKey]);
      return;
    }

    setWalkthroughLoading(true);
    try {
      const res = await fetch("/api/audio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diagramId,
          walkthrough: true,
          language: audioLanguage,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        audioUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.audioUrl) {
        setAudioError(
          json.error?.message ?? "Could not generate walkthrough audio right now."
        );
        return;
      }
      setAudioUrls((prev) => ({ ...prev, [cacheKey]: json.audioUrl! }));
      playInDock(json.audioUrl);
    } catch {
      setAudioError("Network error while generating walkthrough audio.");
    } finally {
      setWalkthroughLoading(false);
    }
  };

  const handleListenSelected = async () => {
    if (!selected || audioLoading) return;
    setAudioError(null);
    const cacheKey = `${selected.id}:${audioLanguage}`;
    const transcriptText = [
      selected.name,
      selected.explanation || "",
      selected.sourceRef ? `Source: ${selected.sourceRef}` : "",
    ]
      .filter(Boolean)
      .join(". ");

    const playInDock = (url: string) => {
      loadAndPlay({
        id: `diag-${diagramId}-${cacheKey}`,
        title: selected.name,
        audioUrl: url,
        transcript: transcriptText,
        language: audioLanguage,
        targetType: "diagram",
        targetId: diagramId,
        documentId,
        diagramId,
        diagramComponentId: selected.id,
        pageNumber,
        sourceHref: `/explorer/${diagramId}`,
        timingMode: "estimated",
      });
    };

    if (audioUrls[cacheKey]) {
      playInDock(audioUrls[cacheKey]);
      return;
    }

    setAudioLoading(true);
    try {
      const res = await fetch("/api/audio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diagramId,
          componentId: selected.id,
          language: audioLanguage,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        audioUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.audioUrl) {
        const msg = json.error?.message ?? "Could not generate audio right now.";
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(
            `${selected.name}. ${selected.explanation}`
          );
          utter.lang = SPEECH_LOCALE[audioLanguage];
          window.speechSynthesis.speak(utter);
          setAudioError(`${msg} Playing with your browser voice instead.`);
        } else {
          setAudioError(msg);
        }
        return;
      }
      setAudioUrls((prev) => ({ ...prev, [cacheKey]: json.audioUrl! }));
      playInDock(json.audioUrl);
    } catch {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          `${selected.name}. ${selected.explanation}`
        );
        utter.lang = SPEECH_LOCALE[audioLanguage];
        window.speechSynthesis.speak(utter);
        setAudioError("Network error. Playing with your browser voice instead.");
      } else {
        setAudioError("Network error while generating audio.");
      }
    } finally {
      setAudioLoading(false);
    }
  };

  const handleReanalyze = async () => {
    setReanalyzing(true);
    setReanalyzeError(null);
    setAnnouncement("Re-analysing diagram paths and components.");
    try {
      if (isGenerated) {
        const res = await fetch("/api/diagram/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documentId, topic: analysis.title, force: true }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
          analysis?: DiagramAnalysis;
        };
        if (!res.ok || !json.analysis) {
          throw new Error(json.error?.message ?? "Could not regenerate diagram.");
        }
        setAnalysis(json.analysis);
        setModel("ai-generated");
        setSelectedId(json.analysis.components[0]?.id ?? null);
        setStepIndex(-1);
        setAudioUrls({});
        setAnnouncement("Diagram regenerated from your material.");
        return;
      }

      const res = await fetch("/api/diagram/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, pageNumber, force: true }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
        isDiagram?: boolean;
        title?: string;
        description?: string;
        components?: DiagramAnalysis["components"];
        connections?: DiagramAnalysis["connections"];
        narration?: DiagramAnalysis["narration"];
        warnings?: string[];
        model?: string | null;
      };
      if (!res.ok || typeof json.isDiagram !== "boolean") {
        throw new Error(json.error?.message ?? "Could not re-analyse diagram.");
      }
      const next: DiagramAnalysis = {
        isDiagram: json.isDiagram,
        title: json.title ?? analysis.title,
        description: json.description ?? "",
        components: json.components ?? [],
        connections: json.connections ?? [],
        narration: json.narration ?? [],
        warnings: json.warnings ?? [],
      };
      setAnalysis(next);
      setModel(json.model ?? model);
      setSelectedId(next.components[0]?.id ?? null);
      setStepIndex(-1);
      setAudioUrls({});
      setAnnouncement("Diagram re-analysis complete.");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not re-analyse diagram.";
      setReanalyzeError(msg);
      setAnnouncement(`Re-analysis failed: ${msg}`);
    } finally {
      setReanalyzing(false);
    }
  };

  const handleReset = () => {
    setZoom(100);
    setQuery("");
    setStepIndex(-1);
    const first = analysis.components[0] ?? null;
    setSelectedId(first?.id ?? null);
    setAnnouncement("Diagram view reset to 100 percent.");
  };

  const handleSearchChange = (value: string) => {
    setQuery(value);
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return;
    const match = analysis.components.find(
      (c) =>
        c.name.toLowerCase().includes(trimmed) ||
        c.id.toLowerCase().includes(trimmed)
    );
    if (match) {
      setSelectedId(match.id);
      setStepIndex(-1);
    }
  };

  // Not-a-diagram state
  if (!analysis.isDiagram) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        <Card className="flex flex-wrap items-start justify-between gap-4 p-6">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/studio/${documentId}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Studio</span>
              </Link>
              <Badge variant="warning">Not a diagram</Badge>
            </div>
            <h1 className="font-heading text-2xl font-semibold text-ink">
              {analysis.title || `Page ${pageNumber}`}
            </h1>
            <p className="text-sm text-ink-muted">
              {analysis.description ||
                "This page does not appear to contain a technical diagram with clickable blocks."}
            </p>
          </div>
          <Link
            href={`/studio/${documentId}`}
            className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
          >
            Open in Visual Studio
          </Link>
        </Card>

        {imageUrl && (
          <Card className="flex items-center justify-center bg-sidebar p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={analysis.title || `Page ${pageNumber}`}
              className="max-h-[560px] w-auto rounded-control border border-navy-border bg-white object-contain"
            />
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      {/* Live region for screen readers */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Header bar */}
      <Card className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/studio/${documentId}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Studio</span>
            </Link>
            <Link
              href="/explorer"
              className="text-xs font-medium text-ink-muted hover:text-ink"
            >
              {t("explorer.allDiagrams")}
            </Link>
            {isGenerated ? (
              <Badge variant="warning">AI-generated from your material</Badge>
            ) : (
              <Badge variant="primary">Page {pageNumber}</Badge>
            )}
            {analysis.sourceUrl && /^https?:\/\//i.test(analysis.sourceUrl) && (
              <a
                href={analysis.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>Source</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
            {model && !isGenerated && <Badge variant="neutral">{model}</Badge>}
          </div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
            {analysis.title}
          </h1>
          <p className="text-sm text-ink-muted">
            Click any part of a diagram to see where it is, what it connects to,
            and hear it explained.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute inset-y-0 left-3 my-auto h-4 w-4 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder={t("explorer.searchParts")}
              aria-label={t("explorer.searchParts")}
              className="h-10 w-56 rounded-control border border-border-subtle bg-surface-muted pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:bg-card focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
          </div>
          <SaveBundleButton
            itemType="diagram"
            sourceId={diagramId}
            title={analysis.title}
            label={t("common.save")}
          />
          <Link
            href={`/tutor?documentId=${encodeURIComponent(documentId)}&diagramId=${encodeURIComponent(diagramId)}${selected ? `&componentId=${encodeURIComponent(selected.id)}` : ""}&mode=diagram`}
            className="inline-flex h-10 items-center gap-1.5 rounded-control border border-border-subtle bg-card px-3.5 text-xs font-medium text-ink hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <MessageSquare className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span>
              {selected ? `${t("common.askAi")}: ${selected.name}` : t("common.askAi")}
            </span>
          </Link>
          <Button
            variant="outline"
            loading={reanalyzing}
            onClick={() => void handleReanalyze()}
            className="h-10 px-3.5 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {reanalyzing
                ? t("explorer.reanalysing")
                : t("explorer.reanalyse")}
            </span>
          </Button>
          <Button
            variant="icon"
            aria-label="Reset diagram view"
            onClick={handleReset}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </Card>

      {reanalyzeError && (
        <div
          role="alert"
          className="rounded-control border border-error/30 bg-error-bg px-4 py-2.5 text-xs font-medium text-error"
        >
          {reanalyzeError}
        </div>
      )}

      {/* Main split workspace */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_350px] xl:items-start">
        <div className="flex flex-col gap-4">
          {/* Navy interactive canvas */}
          <section
            aria-label="Interactive diagram canvas"
            className="flex flex-col gap-3 rounded-card border border-navy-border bg-sidebar p-4 text-on-sidebar sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {selected && (
                  <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white">
                    Active: {selected.name}
                  </span>
                )}
                <span className="text-xs text-sidebar-muted">
                  Arrows match saved direction data.
                </span>
              </div>
              <span className="font-mono text-xs text-sidebar-muted">
                {zoom}%
              </span>
            </div>

            {/* Compact arrow legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-sidebar-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-[3px] w-5 rounded-full bg-primary" aria-hidden="true" />
                <span>Outgoing</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-0 w-5 border-t-[3px] border-dashed border-warning"
                  aria-hidden="true"
                />
                <span>Incoming</span>
              </span>
              <span>↔ Two-way · — Unknown direction · dashed: uncertain or route not traced</span>
            </div>

            {/* Centered scrollable image or generated concept-graph stage */}
            <div className="flex min-h-[360px] items-center justify-center overflow-auto rounded-control border border-navy-border/60 bg-navy-surface/35 p-3 sm:p-4">
              {isGenerated ? (
                <div
                  className="relative mx-auto aspect-[16/10] min-h-[340px] shrink-0 rounded-control border border-navy-border bg-sidebar/90 transition-all duration-150"
                  style={{ width: `${zoom}%`, maxWidth: zoom <= 100 ? "100%" : "none" }}
                >
                  <ConnectionArrows
                    width={1000}
                    height={625}
                    connections={analysis.connections}
                    componentById={componentById}
                    allComponents={analysis.components}
                    selectedId={selectedId}
                    activeStepIds={activeStep ? activeStep.componentIds : null}
                  />
                  <div className="absolute inset-0">
                    {orderedComponents.map((comp, idx) => {
                      const isHighlighted = highlightedIds.has(comp.id);
                      const isConnected = !isHighlighted && connectedIds.has(comp.id);
                      const nodeStyle = isHighlighted
                        ? "border-2 border-signal bg-primary text-white shadow-[0_0_0_2px_rgba(25,181,204,0.45)]"
                        : isConnected
                          ? "border-2 border-dashed border-signal bg-navy-surface text-white"
                          : "border border-navy-border bg-navy-surface/95 text-on-sidebar hover:border-primary";
                      return (
                        <button
                          key={comp.id}
                          type="button"
                          aria-label={`${comp.name}${comp.sourceRef ? `, source ${comp.sourceRef}` : ""}`}
                          aria-pressed={selectedId === comp.id}
                          onClick={() => selectComponent(comp.id)}
                          style={{
                            left: `${comp.bbox.x * 100}%`,
                            top: `${comp.bbox.y * 100}%`,
                            width: `${comp.bbox.width * 100}%`,
                            height: `${comp.bbox.height * 100}%`,
                            zIndex: idx + 1,
                          }}
                          className={`absolute flex flex-col items-center justify-center gap-1 rounded-card px-2 py-1.5 text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white ${nodeStyle}`}
                        >
                          <span className="line-clamp-2 font-heading text-xs font-semibold leading-tight sm:text-sm">
                            {comp.name}
                          </span>
                          {comp.sourceRef && (
                            <span className="max-w-full truncate rounded-badge bg-sidebar/60 px-1.5 py-0.5 font-mono text-[10px] text-sidebar-muted">
                              {comp.sourceRef}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : imageUrl ? (
                <div
                  className="relative mx-auto shrink-0 transition-all duration-150"
                  style={{ width: `${zoom}%`, maxWidth: zoom <= 100 ? "100%" : "none" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={(img) => {
                      if (
                        img &&
                        img.complete &&
                        img.naturalWidth > 0 &&
                        img.naturalHeight > 0 &&
                        (imgSize.width !== img.naturalWidth ||
                          imgSize.height !== img.naturalHeight)
                      ) {
                        setImgSize({
                          width: img.naturalWidth,
                          height: img.naturalHeight,
                        });
                      }
                    }}
                    src={imageUrl}
                    alt={`${analysis.title} — page ${pageNumber}`}
                    className="block h-auto w-full rounded-badge bg-white select-none"
                    draggable={false}
                    onLoad={(event) => {
                      const img = event.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setImgSize({
                          width: img.naturalWidth,
                          height: img.naturalHeight,
                        });
                      }
                    }}
                  />

                  {/* Edge-to-edge directional SVG connection arrows */}
                  <ConnectionArrows
                    width={imgSize.width}
                    height={imgSize.height}
                    connections={analysis.connections}
                    componentById={componentById}
                    allComponents={analysis.components}
                    selectedId={selectedId}
                    activeStepIds={activeStep ? activeStep.componentIds : null}
                  />

                  {/* Percentage-positioned transparent buttons (smaller on top) */}
                  <div className="absolute inset-0">
                    {orderedComponents.map((comp, idx) => {
                      const isHighlighted = highlightedIds.has(comp.id);
                      const isConnected = !isHighlighted && connectedIds.has(comp.id);
                      const hideIdleOutline =
                        (comp.kind === "bus" || comp.kind === "group") &&
                        !isHighlighted &&
                        !isConnected;

                      const boxStyle = isHighlighted
                        ? "border-2 border-primary bg-primary/20 shadow-[0_0_0_2px_rgba(255,255,255,0.65)]"
                        : isConnected
                          ? "border-2 border-dashed border-[#60A5FA] bg-[#60A5FA]/10"
                          : hideIdleOutline
                            ? "border border-transparent bg-transparent hover:border-[#93C5FD]/80 focus-visible:border-primary"
                            : "border border-[#93C5FD]/70 bg-transparent hover:border-primary hover:bg-primary/10 focus-visible:border-primary";

                      return (
                        <button
                          key={comp.id}
                          type="button"
                          aria-label={`${comp.name} (${comp.kind}, ${comp.confidence} confidence)`}
                          aria-pressed={selectedId === comp.id}
                          onClick={() => selectComponent(comp.id)}
                          style={{
                            left: `${comp.bbox.x * 100}%`,
                            top: `${comp.bbox.y * 100}%`,
                            width: `${comp.bbox.width * 100}%`,
                            height: `${comp.bbox.height * 100}%`,
                            zIndex: idx + 1,
                          }}
                          className={`absolute rounded-[4px] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-white ${boxStyle}`}
                          title={comp.name}
                        />
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-sidebar-muted">
                  Original page image is unavailable.
                </p>
              )}
            </div>

            {/* Zoom toolbar */}
            <div className="flex items-center justify-center">
              <div className="inline-flex items-center gap-1 rounded-control border border-navy-border bg-navy-surface p-1 shadow-float">
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={zoom <= MIN_ZOOM}
                  onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))}
                  className="flex h-9 w-9 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <ZoomOut className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={zoom >= MAX_ZOOM}
                  onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))}
                  className="flex h-9 w-9 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Reset zoom and selection"
                  onClick={handleReset}
                  className="flex h-9 w-9 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* Narration walkthrough */}
          {analysis.narration.length > 0 && (
            <Card className="flex flex-col gap-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-sm font-semibold text-ink">
                  Guided Narration
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    loading={walkthroughLoading}
                    disabled={walkthroughLoading}
                    onClick={() => void handlePlayWalkthrough()}
                    className="h-9 px-3 text-xs"
                  >
                    {!walkthroughLoading && (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isWalkthroughTrackActive && isPlaying
                        ? "Synced in dock"
                        : walkthroughLoading
                          ? "Generating..."
                          : "Play walkthrough"}
                    </span>
                  </Button>
                  <Button
                    variant="outline"
                    className="h-9 px-3 text-xs"
                    disabled={effectiveStepIndex <= 0}
                    onClick={() => goToStep(effectiveStepIndex - 1)}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Previous</span>
                  </Button>
                  <span className="font-mono text-xs text-ink-muted">
                    {effectiveStepIndex >= 0 ? effectiveStepIndex + 1 : 0} /{" "}
                    {analysis.narration.length}
                  </span>
                  <Button
                    variant="primary"
                    className="h-9 px-3 text-xs"
                    disabled={effectiveStepIndex >= analysis.narration.length - 1}
                    onClick={() => goToStep(effectiveStepIndex + 1)}
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-ink-muted">
                {activeStep
                  ? activeStep.text
                  : "Press Next to step through this diagram in order and highlight each part."}
              </p>
            </Card>
          )}

          {/* Accessible description + keyboard component list (for blind students) */}
          <Card className="flex flex-col gap-4 p-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-heading text-sm font-semibold text-ink">
                Diagram Description
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                {analysis.description ||
                  "No text description was generated for this diagram."}
              </p>
            </div>

            <div className="flex flex-col gap-2 border-t border-border-subtle pt-4">
              <h3 className="text-xs font-semibold text-ink">
                All Components ({filteredList.length})
              </h3>
              {filteredList.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No components match &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {filteredList.map((comp) => {
                    const isSelected = selectedId === comp.id;
                    return (
                      <li key={comp.id}>
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => selectComponent(comp.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-control border px-3 py-2 text-left text-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                            isSelected
                              ? "border-primary bg-highlight text-on-highlight font-semibold"
                              : "border-border-subtle bg-surface text-ink hover:border-border-strong"
                          }`}
                        >
                          <span className="truncate">{comp.name}</span>
                          <Badge variant={confidenceBadgeVariant(comp.confidence)}>
                            {comp.kind}
                          </Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>
        </div>

        {/* Right details panel */}
        <Card className="flex flex-col gap-4 p-5">
          {selected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-primary">
                  Component Details
                </span>
                <div className="flex items-center gap-1.5">
                  <Badge variant="neutral">{selected.kind}</Badge>
                  <Badge variant={confidenceBadgeVariant(selected.confidence)}>
                    {selected.confidence} confidence
                  </Badge>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <h2 className="font-heading text-xl font-semibold text-ink">
                  {selected.name}
                </h2>
                {selected.sourceRef && (
                  <p className="font-mono text-[11px] font-medium text-primary">
                    Source: {selected.sourceRef}
                  </p>
                )}
                <p className="text-sm leading-relaxed text-ink-muted">
                  {selected.explanation || "No explanation available."}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <label className="flex shrink-0 items-center">
                    <span className="sr-only">Audio language</span>
                    <select
                      value={audioLanguage}
                      aria-label="Audio language"
                      disabled={audioLoading}
                      onChange={(event) => {
                        setAudioLanguage(event.target.value as SupportedLanguage);
                        setAudioError(null);
                      }}
                      className="h-8 rounded-control border border-border-subtle bg-surface px-2 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                    >
                      {SUPPORTED_LANGUAGES.map((code) => (
                        <option key={code} value={code}>
                          {LANGUAGE_LABELS[code].name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button
                    variant="outline"
                    loading={audioLoading}
                    disabled={audioLoading}
                    onClick={() => void handleListenSelected()}
                    className="h-8 px-2.5 text-xs"
                  >
                    {!audioLoading && (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{audioLoading ? "Generating..." : "Listen"}</span>
                  </Button>
                  <Button
                    variant="outline"
                    disabled={visibleComponents.length <= 1}
                    onClick={() => {
                      const prevIdx =
                        selectedVisibleIndex <= 0
                          ? visibleComponents.length - 1
                          : selectedVisibleIndex - 1;
                      const prev = visibleComponents[prevIdx];
                      if (prev) selectComponent(prev.id);
                    }}
                    className="h-8 px-2.5 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prev part</span>
                  </Button>
                  <Button
                    variant="outline"
                    disabled={visibleComponents.length <= 1}
                    onClick={() => {
                      const nextIdx =
                        (selectedVisibleIndex + 1) % visibleComponents.length;
                      const next = visibleComponents[nextIdx];
                      if (next) selectComponent(next.id);
                    }}
                    className="h-8 px-2.5 text-xs"
                  >
                    <span>Next part</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      const idToHide = selected.id;
                      setHiddenIds((prev) => new Set(prev).add(idToHide));
                      const fallback = visibleComponents.find((c) => c.id !== idToHide);
                      setSelectedId(fallback?.id ?? null);
                      setAnnouncement(`Hidden box for ${selected.name}.`);
                    }}
                    className="ml-auto text-[11px] font-medium text-ink-muted underline-offset-2 hover:text-error hover:underline cursor-pointer"
                  >
                    Hide wrong box
                  </button>
                </div>
                {hiddenIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setHiddenIds(new Set())}
                    className="self-start text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    Restore hidden boxes ({hiddenIds.size})
                  </button>
                )}
                {audioError && (
                  <p role="alert" className="text-[11px] font-medium text-warning">
                    {audioError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-control border border-border-subtle bg-surface p-3">
                  <p className="mb-1 text-[11px] font-semibold text-ink">
                    Inputs
                  </p>
                  {relatedConnections.inputs.length === 0 ? (
                    <p className="text-[11px] text-ink-muted">None listed</p>
                  ) : (
                    <ul className="space-y-1 font-mono text-[11px] text-ink-muted">
                      {relatedConnections.inputs.map((inp, idx) => (
                        <li key={`${inp.otherId}-${idx}`}>
                          {componentById.get(inp.otherId)?.name ?? inp.otherId}:{" "}
                          {inp.label}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-control border border-border-subtle bg-surface p-3">
                  <p className="mb-1 text-[11px] font-semibold text-ink">
                    Outputs
                  </p>
                  {relatedConnections.outputs.length === 0 ? (
                    <p className="text-[11px] text-ink-muted">None listed</p>
                  ) : (
                    <ul className="space-y-1 font-mono text-[11px] text-ink-muted">
                      {relatedConnections.outputs.map((out, idx) => (
                        <li key={`${out.otherId}-${idx}`}>
                          {componentById.get(out.otherId)?.name ?? out.otherId}:{" "}
                          {out.label}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold text-ink">Connections</h3>
                {relatedConnections.textList.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    No visible connections recorded for this part.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {relatedConnections.textList.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start gap-2 rounded-control border border-border-subtle bg-surface px-3 py-2 text-xs text-ink"
                      >
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            item.isOutgoing ? "bg-primary" : "bg-warning"
                          }`}
                          aria-hidden="true"
                        />
                        <span>
                          {item.text}
                          {item.uncertain ? " (uncertain)" : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold text-ink">
                  Related Parts
                </h3>
                {relatedConnections.relatedIds.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    No visible connections recorded for this part.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {relatedConnections.relatedIds.map((relId) => {
                      const rel = componentById.get(relId);
                      if (!rel) return null;
                      return (
                        <button
                          key={relId}
                          type="button"
                          onClick={() => selectComponent(relId)}
                          className="rounded-full border border-border-subtle bg-surface-muted px-3 py-1 text-xs font-medium text-ink cursor-pointer hover:border-primary hover:bg-highlight hover:text-on-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          {rel.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-start gap-2 rounded-control border border-warning/30 bg-warning-bg px-3.5 py-2.5 text-xs text-warning">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {selected.confidence === "low"
                    ? "Low confidence detection: this box or label may be inaccurate. Treat AI confidence as a hint, not proof, and verify against the image."
                    : "AI-detected boxes and links may be wrong. Always verify against the original diagram."}
                </span>
              </div>
            </>
          ) : (
            <p className="text-sm text-ink-muted">
              Select a component on the diagram or from the component list to
              inspect its details.
            </p>
          )}

          {analysis.warnings.length > 0 && (
            <div className="rounded-control border border-border-subtle bg-surface p-3.5">
              <h3 className="mb-1 text-xs font-semibold text-ink">
                Analysis Warnings
              </h3>
              <ul className="list-disc space-y-1 pl-4 text-xs text-ink-muted">
                {analysis.warnings.map((w, idx) => (
                  <li key={`${w}-${idx}`}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Honest 3D availability status */}
          <div className="rounded-control border border-border-subtle bg-surface/60 p-3 text-xs text-ink-muted">
            <span className="font-semibold text-ink">Interactive 3D: </span>
            Not yet available in this build. Use the preserved 2D spatial diagram
            with clickable components, arrows, and audio-synced walkthrough above.
          </div>
        </Card>
      </div>
    </div>
  );
}
