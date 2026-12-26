"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileUp,
  Network,
  Sparkles,
  Upload,
} from "lucide-react";
import { PageHeader } from "@/components/layout";
import { Badge, Button, Card, ProgressBar } from "@/components/ui";
import { CpuDiagram } from "@/components/features/cpu/cpu-diagram";
import {
  CONTINUE_LEARNING,
  DASHBOARD_CPU_CALLOUTS,
  type DemoLanguage,
} from "@/lib/demo-data";

export interface DashboardViewProps {
  firstName?: string;
}

export function DashboardView({ firstName = "Student" }: DashboardViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [language, setLanguage] = useState<DemoLanguage>("en");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        badge="Semester 4 · Computer Engineering"
        subtitle="Continue your visual study in CPU Architecture, ALU Operations, and Memory Hierarchy."
        actions={
          <Badge variant="warning" className="rounded-full px-3">
            Demo data
          </Badge>
        }
      />

      {/* Flagship dark hero card */}
      <section className="rounded-card border border-navy-border bg-sidebar p-6 text-on-sidebar lg:p-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center">
          <div className="flex flex-col gap-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted">
              Flagship Diagram Analyzer
            </p>
            <h2 className="font-heading text-3xl font-semibold leading-tight tracking-tight text-white sm:text-[34px]">
              See the Diagram.
              <br />
              Understand the Concept.
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-sidebar-muted">
              Explore a Computer Engineering diagram and inspect each block,
              data flow path, and explanation in your preferred language.
            </p>

            {/* Upload dropzone preview */}
            <div className="mt-1 flex flex-col items-center gap-3 rounded-card border border-dashed border-navy-border bg-navy-surface/60 px-5 py-6 text-center">
              <span
                className="flex h-11 w-11 items-center justify-center rounded-control bg-primary text-white"
                aria-hidden="true"
              >
                <FileUp className="h-5 w-5" />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium text-on-sidebar">
                  {selectedFileName
                    ? `Selected: ${selectedFileName}`
                    : "Choose a CPU or architecture diagram (PNG, JPG, PDF)"}
                </p>
                <p className="text-xs text-sidebar-muted">
                  Local preview only in Stage 2B · Uploads connect in Stage 4
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    setSelectedFileName(file ? file.name : null);
                  }}
                />
                <Button
                  variant="outline"
                  className="h-9 border-navy-border bg-navy-surface px-3.5 text-xs text-on-sidebar hover:border-sidebar-muted hover:bg-navy-surface/80"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Browse Files</span>
                </Button>

                <div
                  role="group"
                  aria-label="Explanation language"
                  className="inline-flex rounded-control border border-navy-border bg-sidebar p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={language === "en"}
                    onClick={() => setLanguage("en")}
                    className={`rounded-badge px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                      language === "en"
                        ? "bg-primary text-white"
                        : "text-sidebar-muted hover:text-on-sidebar"
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    aria-pressed={language === "mr"}
                    onClick={() => setLanguage("mr")}
                    className={`rounded-badge px-2.5 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                      language === "mr"
                        ? "bg-primary text-white"
                        : "text-sidebar-muted hover:text-on-sidebar"
                    }`}
                  >
                    मराठी
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/explorer"
                className="inline-flex h-11 items-center gap-2 rounded-control bg-primary px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Explain My Diagram</span>
              </Link>
              <span className="text-xs text-sidebar-muted">
                Sample loaded: Basic CPU Architecture (Demo data)
              </span>
            </div>
          </div>

          {/* Right centered CPU preview card */}
          <div className="flex flex-col gap-4 rounded-card border border-navy-border bg-navy-surface/70 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading text-sm font-semibold text-on-sidebar">
                Basic CPU Architecture
              </p>
              <span className="rounded-badge border border-navy-border bg-sidebar px-2 py-0.5 font-mono text-[11px] text-sidebar-muted">
                Demo data · 5 blocks
              </span>
            </div>

            <div className="flex items-center justify-center rounded-control border border-navy-border/80 bg-sidebar/70 p-3">
              <CpuDiagram />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {DASHBOARD_CPU_CALLOUTS.map((item) => (
                <div
                  key={item.step}
                  className="flex items-start gap-2.5 rounded-control border border-navy-border bg-sidebar/60 p-3"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-[11px] font-semibold text-white">
                    {item.step}
                  </span>
                  <p className="text-xs leading-relaxed text-sidebar-muted">
                    <strong className="font-semibold text-on-sidebar">
                      {item.title}:
                    </strong>{" "}
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Explore Learning Tools (only working links) */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold text-ink">
            Explore Learning Workspaces
          </h2>
          <p className="text-xs text-ink-muted">
            Computer Engineering CPU demo workspaces
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Card className="flex flex-col gap-4 p-6">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-control bg-highlight text-primary"
              aria-hidden="true"
            >
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-heading text-base font-semibold text-ink">
                Visual Studio
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Read a structured, diagram-first CPU Architecture lesson and
                switch explanations between English and Marathi.
              </p>
            </div>
            <Link
              href="/studio"
              className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>Open Visual Studio</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>

          <Card className="flex flex-col gap-4 p-6">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-control bg-highlight text-primary"
              aria-hidden="true"
            >
              <Network className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-heading text-base font-semibold text-ink">
                Interactive Diagram Explorer
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Click ALU, Control Unit, Registers, Memory, or I/O to highlight
                connections and inspect inputs, outputs, and analogies.
              </p>
            </div>
            <Link
              href="/explorer"
              className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>Open Diagram Explorer</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>
        </div>
      </section>

      {/* Continue Learning */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-heading text-lg font-semibold text-ink">
              Continue Learning
            </h2>
            <Badge variant="neutral">Demo data</Badge>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {CONTINUE_LEARNING.map((item) => (
            <Card key={item.id} className="flex flex-col gap-4 p-5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="primary">{item.subject}</Badge>
                <span className="font-mono text-xs text-ink-muted">
                  {item.progress}%
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <h3 className="font-heading text-base font-semibold text-ink">
                  {item.title}
                </h3>
                <p className="text-xs text-ink-muted">{item.meta}</p>
              </div>

              <ProgressBar value={item.progress} tone="primary" />

              <div className="mt-auto flex items-center justify-between text-xs">
                <span className="text-ink-muted">
                  Completion: {item.progress}%
                </span>
                <Link
                  href={item.href}
                  className="font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Resume
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
