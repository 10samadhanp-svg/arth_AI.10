"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Badge } from "@/components/ui";
import type { SupportedLanguage } from "@/lib/ai/schemas";
import {
  clipLineToBoxEdge,
  computeConceptMapLayout,
  getNodesNeedingDetails,
  resolveTermDetail,
  type ConceptMapData,
  type ConceptTermDetail,
} from "@/lib/concept/map-layout";

interface FallbackTerm {
  term: string;
  meaning: string;
}

interface CachedMapEntry {
  explanationId: string | null;
  map: ConceptMapData;
  cached: boolean;
  needsDetails: boolean;
}

interface MapFetchOutcome {
  ok: boolean;
  entry?: CachedMapEntry;
  error?: string;
}

interface DetailsFetchOutcome {
  ok: boolean;
  termDetails?: Record<string, ConceptTermDetail>;
  error?: string;
}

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
const REQUEST_TIMEOUT_MS = 20_000;

// Shared client caches & in-flight deduplicators so React Strict Mode double-mounts
// never drop a resolved response and never start the same AI generation twice.
const mapMemoryCache = new Map<string, CachedMapEntry>();
const inFlightMapRequests = new Map<string, Promise<MapFetchOutcome>>();
const inFlightDetailsRequests = new Map<string, Promise<DetailsFetchOutcome>>();

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function requestConceptMapShared(
  documentId: string,
  language: SupportedLanguage,
  force: boolean
): Promise<MapFetchOutcome> {
  const key = `${documentId}|${language}`;
  if (!force) {
    const hit = mapMemoryCache.get(key);
    if (hit) return Promise.resolve({ ok: true, entry: { ...hit, cached: true } });
    const existing = inFlightMapRequests.get(key);
    if (existing) return existing;
  }

  const promise = (async (): Promise<MapFetchOutcome> => {
    try {
      const res = await fetchWithTimeout("/api/concept/map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          language,
          level: "simple",
          force,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        explanationId?: string | null;
        map?: ConceptMapData;
        cached?: boolean;
        needsDetails?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !json.map) {
        return {
          ok: false,
          error:
            json.error?.message ??
            "Could not load relationship links; showing your key terms map.",
        };
      }
      const entry: CachedMapEntry = {
        explanationId: json.explanationId ?? null,
        map: json.map,
        cached: Boolean(json.cached),
        needsDetails:
          json.needsDetails ?? getNodesNeedingDetails(json.map).length > 0,
      };
      mapMemoryCache.set(key, entry);
      return { ok: true, entry };
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "AbortError";
      return {
        ok: false,
        error: timedOut
          ? "Loading links took longer than 20 seconds. Your term map is still shown — click Retry to try again."
          : "Network error while loading links; showing your key terms map.",
      };
    } finally {
      inFlightMapRequests.delete(key);
    }
  })();

  inFlightMapRequests.set(key, promise);
  return promise;
}

function requestTermDetailsShared(
  explanationId: string,
  mapKey: string,
  force: boolean
): Promise<DetailsFetchOutcome> {
  const reqKey = `${explanationId}|${force ? "force" : "auto"}`;
  if (!force) {
    const existing = inFlightDetailsRequests.get(reqKey);
    if (existing) return existing;
  }

  const promise = (async (): Promise<DetailsFetchOutcome> => {
    try {
      const res = await fetchWithTimeout("/api/concept/map/details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ explanationId, force }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        termDetails?: Record<string, ConceptTermDetail>;
        error?: { message?: string };
      };
      if (!res.ok || !json.termDetails) {
        return {
          ok: false,
          error:
            json.error?.message ?? "Could not fill fuller term details right now.",
        };
      }
      const cachedEntry = mapMemoryCache.get(mapKey);
      if (cachedEntry) {
        mapMemoryCache.set(mapKey, {
          ...cachedEntry,
          needsDetails: false,
          map: {
            ...cachedEntry.map,
            termDetails: {
              ...(cachedEntry.map.termDetails ?? {}),
              ...json.termDetails,
            },
          },
        });
      }
      return { ok: true, termDetails: json.termDetails };
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "AbortError";
      return {
        ok: false,
        error: timedOut
          ? "Loading fuller details took longer than 20 seconds. Click Retry to try again."
          : "Network error while filling fuller term details.",
      };
    } finally {
      inFlightDetailsRequests.delete(reqKey);
    }
  })();

  inFlightDetailsRequests.set(reqKey, promise);
  return promise;
}

function getFallbackPositions(count: number): Array<{ x: number; y: number }> {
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

export interface InteractiveConceptMapProps {
  concept: string;
  documentId: string;
  language: SupportedLanguage;
  languageName: string;
  title: string;
  hint: string;
  fallbackTerms: FallbackTerm[];
  selectedFallbackIndex: number;
  onSelectFallbackIndex: (index: number) => void;
  onMapTermsLoaded?: (labels: string[]) => void;
}

export function InteractiveConceptMap({
  concept,
  documentId,
  language,
  languageName,
  title,
  hint,
  fallbackTerms,
  selectedFallbackIndex,
  onSelectFallbackIndex,
  onMapTermsLoaded,
}: InteractiveConceptMapProps) {
  const currentKey = documentId ? `${documentId}|${language}` : "";

  const [mapState, setMapState] = useState<{
    key: string;
    entry: CachedMapEntry | null;
    error: string | null;
    loading: boolean;
  }>(() => {
    const cached = currentKey ? mapMemoryCache.get(currentKey) : undefined;
    return {
      key: currentKey,
      entry: cached ?? null,
      error: null,
      loading: false,
    };
  });

  const [detailsState, setDetailsState] = useState<{
    expId: string;
    loading: boolean;
    error: string | null;
  }>({ expId: "", loading: false, error: null });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(
    null
  );
  const mountedRef = useRef(true);
  const onMapTermsLoadedRef = useRef(onMapTermsLoaded);

  useEffect(() => {
    onMapTermsLoadedRef.current = onMapTermsLoaded;
  }, [onMapTermsLoaded]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadDetails = useCallback(
    (expId: string, mapKey: string, force = false) => {
      setDetailsState({ expId, loading: true, error: null });
      void requestTermDetailsShared(expId, mapKey, force).then((outcome) => {
        if (!mountedRef.current) return;
        if (!outcome.ok || !outcome.termDetails) {
          setDetailsState({
            expId,
            loading: false,
            error: outcome.error ?? "Could not fill fuller details.",
          });
          return;
        }
        setMapState((prev) => {
          if (prev.key !== mapKey || !prev.entry) return prev;
          return {
            ...prev,
            entry: {
              ...prev.entry,
              needsDetails: false,
              map: {
                ...prev.entry.map,
                termDetails: {
                  ...(prev.entry.map.termDetails ?? {}),
                  ...outcome.termDetails!,
                },
              },
            },
          };
        });
        setDetailsState({ expId, loading: false, error: null });
      });
    },
    []
  );

  const loadMap = useCallback(
    (targetDocId: string, targetLang: SupportedLanguage, force = false) => {
      if (!targetDocId) return;
      const key = `${targetDocId}|${targetLang}`;
      setMapState((prev) => ({
        key,
        entry: !force && prev.key === key ? prev.entry : mapMemoryCache.get(key) ?? null,
        error: null,
        loading: true,
      }));
      void requestConceptMapShared(targetDocId, targetLang, force).then(
        (outcome) => {
          if (!mountedRef.current) return;
          if (!outcome.ok || !outcome.entry) {
            setMapState({
              key,
              entry: null,
              error:
                outcome.error ??
                "Could not load links; showing your key terms map.",
              loading: false,
            });
            return;
          }
          const entry = outcome.entry;
          setMapState({ key, entry, error: null, loading: false });
          setSelectedId(entry.map.nodes[0]?.id ?? null);
          onMapTermsLoadedRef.current?.(entry.map.nodes.map((n) => n.label));
          if (entry.explanationId && (force || entry.needsDetails)) {
            loadDetails(entry.explanationId, key, force);
          }
        }
      );
    },
    [loadDetails]
  );

  // Background enrichment: NEVER blocks drawing the immediate fallbackTerms map.
  // Safe under React Strict Mode because inFlightMapRequests shares one promise.
  useEffect(() => {
    if (!documentId) return;
    const key = `${documentId}|${language}`;
    let active = true;

    const cached = mapMemoryCache.get(key);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setMapState({ key, entry: cached, error: null, loading: false });
        onMapTermsLoadedRef.current?.(cached.map.nodes.map((n) => n.label));
        if (cached.explanationId && cached.needsDetails) {
          loadDetails(cached.explanationId, key, false);
        }
      });
      return () => {
        active = false;
      };
    }

    queueMicrotask(() => {
      if (!active) return;
      setMapState((prev) =>
        prev.key === key && prev.loading
          ? prev
          : { key, entry: null, error: null, loading: true }
      );
    });

    void requestConceptMapShared(documentId, language, false).then((outcome) => {
      if (!active) return;
      if (!outcome.ok || !outcome.entry) {
        setMapState({
          key,
          entry: null,
          error:
            outcome.error ??
            "Could not load links; showing your key terms map.",
          loading: false,
        });
        return;
      }
      const entry = outcome.entry;
      setMapState({ key, entry, error: null, loading: false });
      setSelectedId(entry.map.nodes[0]?.id ?? null);
      onMapTermsLoadedRef.current?.(entry.map.nodes.map((n) => n.label));
      if (entry.explanationId && entry.needsDetails) {
        loadDetails(entry.explanationId, key, false);
      }
    });

    return () => {
      active = false;
    };
  }, [documentId, language, loadDetails]);

  const activeEntry =
    currentKey && mapState.key === currentKey ? mapState.entry : null;
  const activeMap = activeEntry?.map ?? null;
  const linksLoading = Boolean(
    currentKey && mapState.key === currentKey && mapState.loading
  );
  const linksError =
    currentKey && mapState.key === currentKey ? mapState.error : null;

  const detailsLoading = Boolean(
    activeEntry?.explanationId &&
      detailsState.expId === activeEntry.explanationId &&
      detailsState.loading
  );
  const detailsError =
    activeEntry?.explanationId && detailsState.expId === activeEntry.explanationId
      ? detailsState.error
      : null;

  const computed = useMemo(
    () => (activeMap ? computeConceptMapLayout(activeMap) : null),
    [activeMap]
  );

  const selectedNode = useMemo(() => {
    if (!activeMap) return null;
    return activeMap.nodes.find((n) => n.id === selectedId) ?? activeMap.nodes[0] ?? null;
  }, [activeMap, selectedId]);

  const resolvedSelected = useMemo(() => {
    if (!activeMap || !selectedNode) return null;
    return resolveTermDetail(activeMap, selectedNode);
  }, [activeMap, selectedNode]);

  const connectedLinks = useMemo(() => {
    if (!activeMap || !selectedNode) return [];
    return activeMap.links.filter(
      (l) => l.from === selectedNode.id || l.to === selectedNode.id
    );
  }, [activeMap, selectedNode]);

  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNode) return set;
    for (const l of connectedLinks) {
      if (l.from === selectedNode.id) set.add(l.to);
      if (l.to === selectedNode.id) set.add(l.from);
    }
    return set;
  }, [connectedLinks, selectedNode]);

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

  const fallbackPositions = getFallbackPositions(fallbackTerms.length);
  const selectedFallback =
    fallbackTerms[selectedFallbackIndex] ?? fallbackTerms[0];
  const shortCenterLabel =
    concept.length > 20 ? `${concept.slice(0, 18)}…` : concept;

  const badgeCount = activeMap ? activeMap.nodes.length : fallbackTerms.length;

  return (
    <section
      aria-label="Concept term map"
      className="flex flex-col gap-4 rounded-card border border-navy-border bg-sidebar p-4 text-on-sidebar sm:p-5"
    >
      {/* Header + non-blocking background status + zoom/reset controls */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-sm font-semibold text-on-sidebar">
              {title}
            </h2>
            {(linksLoading || detailsLoading) && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1 rounded-full border border-navy-border bg-navy-surface px-2 py-0.5 text-[10px] text-sidebar-muted"
              >
                <Loader2 className="h-3 w-3 animate-spin text-white" aria-hidden="true" />
                <span>{linksLoading ? "Loading links…" : "Filling details…"}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-sidebar-muted">
            {activeMap
              ? `${LAYOUT_DISPLAY[activeMap.layout]} · ${activeMap.layoutReason}`
              : hint}
          </p>
          {activeMap?.analysisMeta?.truncated && (
            <p className="mt-1 text-[11px] text-warning">
              Analysed first {activeMap.analysisMeta.sectionsAnalyzed} of{" "}
              {activeMap.analysisMeta.sectionsTotal} sections to stay within timeout.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {activeMap && <Badge variant="navy">{LAYOUT_DISPLAY[activeMap.layout]}</Badge>}
          {activeEntry?.cached && <Badge variant="navy">Saved</Badge>}
          <Badge variant="navy">
            {badgeCount} {badgeCount === 1 ? "term" : "terms"}
          </Badge>

          <div className="flex items-center gap-0.5 rounded-control border border-navy-border bg-navy-surface p-0.5">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoom <= MIN_ZOOM}
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))}
              className="flex h-7 w-7 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="min-w-[36px] text-center font-mono text-[10px] text-sidebar-muted">
              {zoom}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoom >= MAX_ZOOM}
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))}
              className="flex h-7 w-7 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={handleResetView}
              className="flex h-7 w-7 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar focus-visible:outline-2 focus-visible:outline-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {documentId && (
              <button
                type="button"
                aria-label="Rebuild map from full document"
                disabled={linksLoading || detailsLoading}
                onClick={() => loadMap(documentId, language, true)}
                className="flex h-7 w-7 items-center justify-center rounded-badge text-on-sidebar cursor-pointer hover:bg-sidebar disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Non-blocking error notice — NEVER hides the drawn map */}
      {linksError && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-warning/40 bg-navy-surface px-3 py-2 text-[11px] text-warning"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{linksError}</span>
          </div>
          {documentId && (
            <button
              type="button"
              onClick={() => loadMap(documentId, language, false)}
              className="font-semibold text-white underline cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Map canvas: ALWAYS drawn immediately (adaptive map when loaded, instant terms map otherwise) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="flex min-h-[300px] touch-none items-center justify-center overflow-hidden rounded-control border border-navy-border/60 bg-navy-surface/35 p-3 cursor-grab active:cursor-grabbing sm:min-h-[340px] sm:p-4"
      >
        {activeMap && computed ? (
          <svg
            viewBox={`0 0 ${computed.width} ${computed.height}`}
            style={{
              width: `${zoom}%`,
              maxWidth: zoom <= 100 ? "100%" : "none",
              transform: `translate(${pan.x}px, ${pan.y}px)`,
            }}
            className="h-auto select-none transition-transform duration-75"
            role="group"
            aria-label={activeMap.title}
          >
            <defs>
              <marker
                id="tm-arrow"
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
                id="tm-arrow-active"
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

            {activeMap.layout === "timeline" && (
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

            {activeMap.links.map((link, idx) => {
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
                        ? "url(#tm-arrow-active)"
                        : "url(#tm-arrow)"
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
                    fill={isSelected ? "#315FA8" : "#192945"}
                    stroke={
                      isSelected
                        ? "#93C5FD"
                        : isNeighbor
                          ? "#60A5FA"
                          : "#2B3F63"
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
        ) : (
          /* Immediate map drawn from already-available terms (0 extra AI calls!) */
          <svg
            viewBox="0 0 610 318"
            style={{
              width: `${zoom}%`,
              maxWidth: zoom <= 100 ? "610px" : "none",
              transform: `translate(${pan.x}px, ${pan.y}px)`,
            }}
            role="group"
            aria-label={`Term map for ${concept}`}
            className="h-auto w-full select-none transition-transform duration-75"
          >
            {fallbackTerms.map((termObj, index) => {
              const pos = fallbackPositions[index];
              if (!pos) return null;
              const isSelected = index === selectedFallbackIndex;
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
              Explain in: {languageName}
            </text>

            {fallbackTerms.map((termObj, index) => {
              const pos = fallbackPositions[index];
              if (!pos) return null;
              const isSelected = index === selectedFallbackIndex;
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
                  onClick={() => onSelectFallbackIndex(index)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectFallbackIndex(index);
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
        )}
      </div>

      {/* Wrapped pill strip for easy keyboard & 390px mobile tapping */}
      {activeMap && activeMap.nodes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {activeMap.nodes.map((node) => {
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
      )}

      {/* Existing detail area directly below the map — instant on tap, 0 AI calls */}
      {activeMap && selectedNode && resolvedSelected ? (
        <div className="flex flex-col gap-3 rounded-control border border-navy-border bg-navy-surface/80 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-xs font-semibold text-white">
              {selectedNode.label}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="navy">{resolvedSelected.detail.sourceRef}</Badge>
              {activeMap.sourceUrl && /^https?:\/\//i.test(activeMap.sourceUrl) && (
                <a
                  href={activeMap.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-white underline"
                >
                  <span>Source</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
              Meaning
            </p>
            <p className="text-xs leading-relaxed text-white">
              {resolvedSelected.detail.meaning}
            </p>
            {detailsLoading && !resolvedSelected.isRich && (
              <p className="inline-flex items-center gap-1.5 pt-0.5 text-[11px] text-sidebar-muted">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                <span>Filling in fuller details…</span>
              </p>
            )}
          </div>

          {detailsError && !resolvedSelected.isRich && activeEntry?.explanationId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-badge border border-warning/40 bg-sidebar px-2.5 py-1.5 text-[11px] text-warning">
              <span>{detailsError}</span>
              <button
                type="button"
                onClick={() => loadDetails(activeEntry.explanationId!, currentKey, false)}
                className="font-medium text-white underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {resolvedSelected.detail.whatMediaSays && (
            <div className="space-y-0.5 border-t border-navy-border/60 pt-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
                What your material says
              </p>
              <p className="text-xs leading-relaxed text-sidebar-muted">
                {resolvedSelected.detail.whatMediaSays}
              </p>
            </div>
          )}

          {resolvedSelected.detail.howItWorks && (
            <div className="space-y-0.5 border-t border-navy-border/60 pt-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
                How it works
              </p>
              <p className="text-xs leading-relaxed text-sidebar-muted">
                {resolvedSelected.detail.howItWorks}
              </p>
            </div>
          )}

          {resolvedSelected.detail.example && (
            <div className="space-y-1 border-t border-navy-border/60 pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
                  Example
                </p>
                {resolvedSelected.detail.exampleIsExtra && (
                  <Badge variant="warning">Extra explanation</Badge>
                )}
              </div>
              <p className="text-xs leading-relaxed text-sidebar-muted">
                {resolvedSelected.detail.example}
              </p>
            </div>
          )}

          {resolvedSelected.detail.extraExplanation && (
            <div className="space-y-1 border-t border-navy-border/60 pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
                  Background
                </p>
                <Badge variant="warning">Extra explanation</Badge>
              </div>
              <p className="text-xs leading-relaxed text-sidebar-muted">
                {resolvedSelected.detail.extraExplanation}
              </p>
            </div>
          )}

          {connectedLinks.length > 0 && (
            <div className="space-y-1 border-t border-navy-border/60 pt-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
                Links to other terms
              </p>
              <div className="flex flex-wrap gap-1.5">
                {connectedLinks.map((link, idx) => {
                  const otherId =
                    link.from === selectedNode.id ? link.to : link.from;
                  const other = activeMap.nodes.find((n) => n.id === otherId);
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
                      className="rounded-full border border-navy-border bg-sidebar px-2.5 py-0.5 text-[11px] text-sidebar-muted cursor-pointer hover:border-primary hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
                    >
                      {text}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {resolvedSelected.detail.takeaway && (
            <div className="rounded-badge border border-primary/40 bg-sidebar px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-primary">
                Takeaway
              </p>
              <p className="mt-0.5 text-xs font-medium text-white">
                {resolvedSelected.detail.takeaway}
              </p>
            </div>
          )}
        </div>
      ) : (
        selectedFallback && (
          <div className="rounded-control border border-navy-border bg-navy-surface/80 px-4 py-3">
            <p className="font-mono text-xs font-semibold text-white">
              {selectedFallback.term}
            </p>
            <p className="mt-0.5 text-xs text-sidebar-muted">
              {selectedFallback.meaning}
            </p>
          </div>
        )
      )}
    </section>
  );
}
