"use client";

import { useState } from "react";
import { RotateCcw, Search, ZoomIn, ZoomOut } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { CpuDiagram } from "@/components/features/cpu/cpu-diagram";
import {
  CPU_COMPONENTS,
  CPU_COMPONENTS_BY_ID,
  type CpuComponentId,
} from "@/lib/demo-data";

const MIN_ZOOM = 75;
const MAX_ZOOM = 150;
const ZOOM_STEP = 25;

export function ExplorerView() {
  const [selectedId, setSelectedId] = useState<CpuComponentId>("alu");
  const [zoom, setZoom] = useState(100);
  const [query, setQuery] = useState("");

  const selected = CPU_COMPONENTS_BY_ID[selectedId];

  const handleSearchChange = (value: string) => {
    setQuery(value);
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return;

    const match = CPU_COMPONENTS.find(
      (item) =>
        item.name.toLowerCase().includes(trimmed) ||
        item.shortName.toLowerCase().includes(trimmed) ||
        item.id.includes(trimmed)
    );
    if (match) {
      setSelectedId(match.id);
    }
  };

  const handleReset = () => {
    setSelectedId("alu");
    setZoom(100);
    setQuery("");
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      {/* Header bar */}
      <Card className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              Interactive Diagram Explorer
            </h1>
            <Badge variant="warning">Demo data</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            Click any block to inspect its inputs, outputs, and CPU bus
            connections.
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
              placeholder="Search block (e.g. ALU, I/O)"
              aria-label="Search CPU diagram blocks"
              className="h-10 w-60 rounded-control border border-border-subtle bg-surface-muted pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:bg-card focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
          </div>

          <Button
            variant="icon"
            aria-label="Reset diagram view"
            onClick={handleReset}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </Card>

      {/* Main split workspace */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_350px] xl:items-start">
        {/* Navy canvas with centered diagram */}
        <section
          aria-label="CPU architecture canvas"
          className="flex min-h-[480px] flex-col gap-4 rounded-card border border-navy-border bg-sidebar p-4 text-on-sidebar sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white">
                Active Selection: {selected.shortName}
              </span>
              <span className="text-xs text-sidebar-muted">
                Highlighted paths show connected CPU data flow
              </span>
            </div>
            <span className="font-mono text-xs text-sidebar-muted">
              {zoom}%
            </span>
          </div>

          {/* Centered stage (no empty band) */}
          <div className="flex flex-1 items-center justify-center overflow-auto rounded-control border border-navy-border/60 bg-navy-surface/35 p-4 sm:p-6">
            <div
              className="flex w-full items-center justify-center transition-transform duration-150"
              style={{
                transform: `scale(${zoom / 100})`,
                transformOrigin: "center center",
              }}
            >
              <CpuDiagram
                interactive
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </div>
          </div>

          {/* Floating zoom toolbar */}
          <div className="flex items-center justify-center">
            <div className="inline-flex items-center gap-1 rounded-control border border-navy-border bg-navy-surface p-1 shadow-float">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoom <= MIN_ZOOM}
                onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))}
                className="flex h-9 w-9 items-center justify-center rounded-badge text-on-sidebar transition-colors duration-150 cursor-pointer hover:bg-sidebar disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoom >= MAX_ZOOM}
                onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))}
                className="flex h-9 w-9 items-center justify-center rounded-badge text-on-sidebar transition-colors duration-150 cursor-pointer hover:bg-sidebar disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom and selection"
                onClick={handleReset}
                className="flex h-9 w-9 items-center justify-center rounded-badge text-on-sidebar transition-colors duration-150 cursor-pointer hover:bg-sidebar focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Details panel */}
        <Card className="flex flex-col gap-5 p-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-primary">
              Component Details
            </span>
            <Badge variant="primary">{selected.group}</Badge>
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-heading text-xl font-semibold text-ink">
              {selected.name}
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              {selected.summary}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold text-ink">Main Functions</h3>
            <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-muted">
              {selected.functions.map((fn) => (
                <li key={fn}>{fn}</li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-control border border-border-subtle bg-surface p-3">
              <p className="mb-1 text-[11px] font-semibold text-ink">Inputs</p>
              <ul className="space-y-1 font-mono text-[11px] text-ink-muted">
                {selected.inputs.map((inp) => (
                  <li key={inp}>{inp}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-control border border-border-subtle bg-surface p-3">
              <p className="mb-1 text-[11px] font-semibold text-ink">Outputs</p>
              <ul className="space-y-1 font-mono text-[11px] text-ink-muted">
                {selected.outputs.map((out) => (
                  <li key={out}>{out}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold text-ink">
              Related Components
            </h3>
            <div className="flex flex-wrap gap-2">
              {selected.relatedIds.map((relId) => {
                const related = CPU_COMPONENTS_BY_ID[relId];
                return (
                  <button
                    key={relId}
                    type="button"
                    onClick={() => setSelectedId(relId)}
                    className="rounded-full border border-border-subtle bg-surface-muted px-3 py-1 text-xs font-medium text-ink transition-colors duration-150 cursor-pointer hover:border-primary hover:bg-highlight hover:text-on-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {related.shortName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-ink">
              Working Explanation
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              {selected.workingExplanation}
            </p>
          </div>

          <div className="rounded-control border border-highlight bg-highlight p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-on-highlight">
              Real-World Analogy
            </h3>
            <p className="text-xs leading-relaxed text-on-highlight">
              {selected.analogy}
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
