"use client";

import { useMemo, useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Badge, Button, Card, Select } from "@/components/ui";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type ExplanationLevel,
  type SupportedLanguage,
} from "@/lib/ai/schemas";
import {
  clipLineToBoxEdge,
  computeConceptMapLayout,
  getNodeExplanation,
  type ConceptMapData,
} from "@/lib/concept/map-layout";

interface DocOption {
  id: string;
  title: string;
}

const LANGUAGE_OPTIONS = SUPPORTED_LANGUAGES.map((code) => {
  const meta = LANGUAGE_LABELS[code];
  return {
    value: code,
    label: meta.beta ? `${meta.native} — Beta` : meta.native,
  };
});

const LEVEL_OPTIONS: Array<{ value: ExplanationLevel; label: string }> = [
  { value: "simple", label: "Simple" },
  { value: "standard", label: "Standard" },
  { value: "technical", label: "Technical" },
];

const LAYOUT_DISPLAY: Record<ConceptMapData["layout"], string> = {
  flow: "Flow",
  tree: "Hierarchy",
  comparison: "Comparison",
  timeline: "Timeline",
  network: "Network",
};

const MIN_ZOOM = 60;
const MAX_ZOOM = 180;
const ZOOM_STEP = 20;

export interface InteractiveConceptMapProps {
  docs: DocOption[];
  initialDocumentId?: string;
  initialLanguage?: SupportedLanguage;
}

export function InteractiveConceptMap({
  docs,
  initialDocumentId = "",
  initialLanguage = "en",
}: InteractiveConceptMapProps) {
  const [documentId, setDocumentId] = useState(
    initialDocumentId || docs[0]?.id || ""
  );
  const [language, setLanguage] = useState<SupportedLanguage>(initialLanguage);
  const [level, setLevel] = useState<ExplanationLevel>("simple");
  const [map, setMap] = useState<ConceptMapData | null>(null);
  const [cached, setCached] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null
  );

  const effectiveDocId =
    documentId && docs.some((d) => d.id === documentId)
      ? documentId
      : (docs[0]?.id ?? "");

  const computed = useMemo(
    () => (map ? computeConceptMapLayout(map) : null),
    [map]
  );

  const selectedNode = useMemo(() => {
    if (!map) return null;
    return map.nodes.find((n) => n.id === selectedId) ?? map.nodes[0] ?? null;
  }, [map, selectedId]);

  const selectedExplanation = useMemo(() => {
    if (!map || !selectedNode) return null;
    return getNodeExplanation(map, selectedNode);
  }, [map, selectedNode]);

  const connectedLinks = useMemo(() => {
    if (!map || !selectedNode) return [];
    return map.links.filter(
      (l) => l.from === selectedNode.id || l.to === selectedNode.id
    );
  }, [map, selectedNode]);

  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    for (const l of connectedLinks) {
      if (l.from === selectedNode.id) set.add(l.to);
      if (l.to === selectedNode.id) set.add(l.from);
    }
    return set;
  }, [connectedLinks, selectedNode]);

  const buildMap = async (force = false) => {
    if (!effectiveDocId || loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/concept/map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: effectiveDocId,
          language,
          level,
          force,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        map?: ConceptMapData;
        cached?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !json.map) {
        setErrorMsg(
          json.error?.message ?? "Could not build an interactive map from this item."
        );
        return;
      }
      setMap(json.map);
      setCached(Boolean(json.cached));
      setSelectedId(json.map.nodes[0]?.id ?? null);
      setZoom(100);
      setPan({ x: 0, y: 0 });
    } catch {
      setErrorMsg("Network error while building the map. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetView = () => {
    setZoom(100);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("g[role='button'], button")) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({ x: dragStartRef.current.px + dx, y: dragStartRef.current.py + dy });
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  return (
    <section
      aria-label="Interactive Concept Map"
      className="flex flex-col gap-4 rounded-card border border-navy-border bg-sidebar p-4 text-on-sidebar sm:p-5"
    >
      {/* Compact header & controls */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-semibold text-white">
            Interactive Concept Map
          </h2>
          <p className="text-xs text-sidebar-muted">
            Analyses your selected PDF, image, video, link, or pasted text before
            drawing a flow, hierarchy, comparison, timeline, or network map.
          </p>
        </div>
        {map && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="navy">{LAYOUT_DISPLAY[map.layout]}</Badge>
            <Badge variant="navy">{map.nodes.length} nodes</Badge>
            {cached && <Badge variant="neutral">Saved</Badge>}
          </div>
        )}
      </div>

      {docs.length === 0 ? (
        <p className="rounded-control border border-navy-border bg-navy-surface/60 px-3.5 py-2.5 text-xs text-sidebar-muted">
          Upload a PDF, image, video, link, or pasted text from your{" "}
          <Link href="/dashboard" className="font-medium text-white underline">
            dashboard
          </Link>{" "}
          to draw a map.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_150px_180px_auto] xl:items-end">
          <Select
            label="Study item"
            options={docs.map((d) => ({ value: d.id, label: d.title }))}
            value={effectiveDocId}
            disabled={loading}
            onChange={(e) => setDocumentId(e.target.value)}
            className="text-ink"
          />
          <Select
            label="Level"
            options={LEVEL_OPTIONS}
            value={level}
            disabled={loading}
            onChange={(e) => setLevel(e.target.value as ExplanationLevel)}
            className="text-ink"
          />
          <Select
            label="Language"
            options={LANGUAGE_OPTIONS}
            value={language}
            disabled={loading}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            className="text-ink"
          />
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              loading={loading}
              disabled={!effectiveDocId}
              onClick={() => void buildMap(false)}
              className="h-11 px-4"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? "Analysing..." : "Build Map"}</span>
            </Button>
            {map && (
              <Button
                variant="outline"
                disabled={loading}
                onClick={() => void buildMap(true)}
                aria-label="Rebuild map"
                className="h-11 border-navy-border bg-navy-surface px-3 text-on-sidebar hover:bg-navy-surface/80"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-error/40 bg-error-bg px-3.5 py-2.5 text-xs text-error"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <Button
            variant="outline"
            onClick={() => void buildMap(false)}
            className="h-8 px-2.5 text-xs"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {map && computed && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-heading text-sm font-semibold text-white">
                {map.title}
              </h3>
              <p className="text-[11px] text-sidebar-muted">
                {LAYOUT_DISPLAY[map.layout]} · {map.layoutReason}
                {map.analysisMeta && map.analysisMeta.sectionsAnalyzed > 1
                  ? ` · Analysed ${map.analysisMeta.sectionsAnalyzed} sections`
                  : ""}
              </p>
              {map.analysisMeta?.truncated && (
                <p className="mt-0.5 text-[11px] text-warning">
                  Note: This item had {map.analysisMeta.sectionsTotal} sections; the
                  first {map.analysisMeta.sectionsAnalyzed} were analysed.
                </p>
              )}
            </div>
            <div className="flex items-center gap-1 rounded-control border border-navy-border bg-navy-surface p-1">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= MIN_ZOOM}
                onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))}
                className="flex h-8 w-8 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="min-w-[40px] text-center font-mono text-[11px] text-sidebar-muted">
                {zoom}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= MAX_ZOOM}
                onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))}
                className="flex h-8 w-8 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom and position"
                onClick={handleResetView}
                className="flex h-8 w-8 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar focus-visible:outline-2 focus-visible:outline-white"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Interactive SVG stage */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="flex min-h-[260px] touch-none items-center justify-center overflow-hidden rounded-control border border-navy-border/60 bg-navy-surface/35 p-2 cursor-grab active:cursor-grabbing sm:min-h-[300px] sm:p-3"
          >
            <svg
              viewBox={`0 0 ${computed.width} ${computed.height}`}
              style={{
                width: `${zoom}%`,
                maxWidth: zoom <= 100 ? "100%" : "none",
                transform: `translate(${pan.x}px, ${pan.y}px)`,
              }}
              className="h-auto select-none transition-transform duration-75"
              role="group"
              aria-label={map.title}
            >
              <defs>
                <marker
                  id="cb-map-arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
                </marker>
                <marker
                  id="cb-map-arrow-active"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#60A5FA" />
                </marker>
              </defs>

              {map.layout === "timeline" && (
                <line
                  x1="28"
                  y1="140"
                  x2={computed.width - 28}
                  y2="140"
                  stroke="#3B547E"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              )}

              {/* Edge-clipped labeled links */}
              {map.links.map((link, idx) => {
                const fromP = computed.positionsById.get(link.from);
                const toP = computed.positionsById.get(link.to);
                if (!fromP || !toP) return null;
                const fcx = fromP.x + fromP.w / 2;
                const fcy = fromP.y + fromP.h / 2;
                const tcx = toP.x + toP.w / 2;
                const tcy = toP.y + toP.h / 2;
                const start = clipLineToBoxEdge(
                  fcx,
                  fcy,
                  tcx,
                  tcy,
                  fromP.w / 2 + 2,
                  fromP.h / 2 + 2
                );
                const end = clipLineToBoxEdge(
                  tcx,
                  tcy,
                  fcx,
                  fcy,
                  toP.w / 2 + 4,
                  toP.h / 2 + 4
                );
                const isActive =
                  selectedNode?.id === link.from ||
                  selectedNode?.id === link.to;
                const mx = (start.x + end.x) / 2;
                const my = (start.y + end.y) / 2;
                const badgeW = Math.min(
                  148,
                  Math.max(46, link.label.length * 6.5 + 12)
                );

                return (
                  <g
                    key={`${link.from}-${link.to}-${idx}`}
                    opacity={isActive ? 1 : 0.35}
                  >
                    <line
                      x1={start.x}
                      y1={start.y}
                      x2={end.x}
                      y2={end.y}
                      stroke={isActive ? "#60A5FA" : "#64748B"}
                      strokeWidth={isActive ? 2.5 : 1.5}
                      markerEnd={
                        isActive
                          ? "url(#cb-map-arrow-active)"
                          : "url(#cb-map-arrow)"
                      }
                    />
                    <rect
                      x={mx - badgeW / 2}
                      y={my - 10}
                      width={badgeW}
                      height={20}
                      rx={5}
                      fill={isActive ? "#101B36" : "#18284B"}
                      stroke={isActive ? "#60A5FA" : "#283F6C"}
                      strokeWidth={1}
                    />
                    <text
                      x={mx}
                      y={my + 4}
                      textAnchor="middle"
                      fill={isActive ? "#FFFFFF" : "#CBD5E1"}
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="var(--font-sans)"
                    >
                      {link.label.length > 20
                        ? `${link.label.slice(0, 18)}…`
                        : link.label}
                    </text>
                  </g>
                );
              })}

              {/* Keyboard-accessible nodes */}
              {computed.positioned.map((pos) => {
                const isSelected = selectedNode?.id === pos.node.id;
                const isNeighbor = connectedNodeIds.has(pos.node.id);
                const isFocused = focusedId === pos.node.id;
                const dimmed = selectedNode && !isSelected && !isNeighbor;
                const shortLabel =
                  pos.node.label.length > 22
                    ? `${pos.node.label.slice(0, 20)}…`
                    : pos.node.label;

                return (
                  <g
                    key={pos.node.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`${pos.node.label} (${pos.node.sourceRef})`}
                    onClick={() => setSelectedId(pos.node.id)}
                    onFocus={() => setFocusedId(pos.node.id)}
                    onBlur={() =>
                      setFocusedId((cur) => (cur === pos.node.id ? null : cur))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(pos.node.id);
                      }
                    }}
                    opacity={dimmed ? 0.45 : 1}
                    className="cursor-pointer outline-none"
                  >
                    {isFocused && (
                      <rect
                        x={pos.x - 4}
                        y={pos.y - 4}
                        width={pos.w + 8}
                        height={pos.h + 8}
                        rx={13}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={2.5}
                        strokeDasharray="4 2"
                      />
                    )}
                    <rect
                      x={pos.x}
                      y={pos.y}
                      width={pos.w}
                      height={pos.h}
                      rx={10}
                      fill={isSelected ? "#315FA8" : "#18284B"}
                      stroke={
                        isSelected
                          ? "#93C5FD"
                          : isNeighbor
                            ? "#60A5FA"
                            : "#283F6C"
                      }
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <text
                      x={pos.x + pos.w / 2}
                      y={pos.y + 30}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="12"
                      fontWeight="600"
                      fontFamily="var(--font-heading)"
                    >
                      {shortLabel}
                    </text>
                    <text
                      x={pos.x + pos.w / 2}
                      y={pos.y + 50}
                      textAnchor="middle"
                      fill={isSelected ? "#EAF0FA" : "#9EB0CC"}
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                    >
                      {pos.node.sourceRef.length > 22
                        ? `${pos.node.sourceRef.slice(0, 20)}…`
                        : pos.node.sourceRef}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Stacked pill strip — crisp & tappable at 390px */}
          <div className="flex flex-wrap gap-1.5">
            {map.nodes.map((node) => {
              const active = selectedNode?.id === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedId(node.id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white ${
                    active
                      ? "border-primary bg-primary text-white"
                      : "border-navy-border bg-navy-surface text-sidebar-muted hover:text-white"
                  }`}
                >
                  {node.label}
                </button>
              );
            })}
          </div>

          {/* Old-style explanation area directly below the map */}
          {selectedNode && selectedExplanation && (
            <Card className="flex flex-col gap-3 p-4 text-ink sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-heading text-base font-semibold text-ink">
                    {selectedNode.label}
                  </h4>
                  <Badge variant="primary">{selectedExplanation.sourceRef}</Badge>
                  {map.sourceUrl && /^https?:\/\//i.test(map.sourceUrl) && (
                    <a
                      href={map.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <span>Source</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
                <Link
                  href={`/tutor?documentId=${encodeURIComponent(effectiveDocId)}&topic=${encodeURIComponent(selectedNode.label)}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border-subtle bg-card px-2.5 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <span>Ask AI</span>
                </Link>
              </div>

              <div className="space-y-2 text-xs leading-relaxed text-ink-muted">
                {selectedExplanation.text.split("\n\n").map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>

              {selectedExplanation.keyTakeaway && (
                <div className="rounded-control border border-highlight bg-highlight px-3.5 py-2.5 text-xs font-medium text-on-highlight">
                  {selectedExplanation.keyTakeaway}
                </div>
              )}

              {connectedLinks.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-medium text-ink-muted">
                    Connected:
                  </span>
                  {connectedLinks.map((link, idx) => {
                    const otherId =
                      link.from === selectedNode.id ? link.to : link.from;
                    const other = map.nodes.find((n) => n.id === otherId);
                    if (!other) return null;
                    const text =
                      link.from === selectedNode.id
                        ? `${link.label} → ${other.label}`
                        : `${other.label} → ${link.label}`;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedId(other.id)}
                        className="rounded-full border border-border-subtle bg-surface px-2.5 py-1 text-[11px] font-medium text-ink cursor-pointer hover:border-primary hover:bg-highlight focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                      >
                        {text}
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </section>
  );
}
