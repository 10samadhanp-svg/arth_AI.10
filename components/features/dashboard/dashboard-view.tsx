"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  FileUp,
  Network,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import { PageHeader } from "@/components/layout";
import { Badge, Button, Card, ProgressBar } from "@/components/ui";
import { CpuDiagram } from "@/components/features/cpu/cpu-diagram";
import {
  DASHBOARD_CPU_CALLOUTS,
  type DemoLanguage,
} from "@/lib/demo-data";
import {
  uploadAndProcessDocument,
  validateUploadFile,
  type ProcessProgress,
} from "@/lib/documents/process-client";

interface ContinueLearningItem {
  id: string;
  title: string;
  subject: string;
  meta: string;
  badge: string;
  href: string;
  actionLabel: string;
  createdAt: string;
}

export interface DashboardViewProps {
  firstName?: string;
}

export function DashboardView({ firstName = "Student" }: DashboardViewProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [language, setLanguage] = useState<DemoLanguage>("en");
  const [progress, setProgress] = useState<ProcessProgress | null>(null);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<{ code: string; message: string } | null>(null);
  const [continueItems, setContinueItems] = useState<ContinueLearningItem[]>([]);
  const [continueLoaded, setContinueLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/documents"), fetch("/api/bundles")])
      .then(async ([docsRes, bundlesRes]) => {
        const docsJson = docsRes.ok
          ? ((await docsRes.json()) as {
              documents?: Array<{
                id: string;
                title: string;
                subject: string;
                status: string;
                pageCount: number;
                createdAt: string;
              }>;
            })
          : { documents: [] };
        const bundlesJson = bundlesRes.ok
          ? ((await bundlesRes.json()) as {
              bundles?: Array<{
                id: string;
                title: string;
                subject: string;
                itemType: string;
                openHref: string;
                createdAt: string;
              }>;
            })
          : { bundles: [] };

        if (!active) return;

        const merged: ContinueLearningItem[] = [
          ...(docsJson.documents ?? []).map((doc) => ({
            id: `doc-${doc.id}`,
            title: doc.title,
            subject: doc.subject,
            meta: `${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"} · ${doc.status}`,
            badge: "Document",
            href: `/studio/${doc.id}`,
            actionLabel: "Resume",
            createdAt: doc.createdAt,
          })),
          ...(bundlesJson.bundles ?? []).map((b) => ({
            id: `bundle-${b.id}`,
            title: b.title,
            subject: b.subject,
            meta: `Saved ${b.itemType}`,
            badge: "Saved",
            href: b.openHref,
            actionLabel: "Open",
            createdAt: b.createdAt,
          })),
        ];

        merged.sort((a, b) => {
          const tA = new Date(a.createdAt).getTime() || 0;
          const tB = new Date(b.createdAt).getTime() || 0;
          return tB - tA;
        });

        setContinueItems(merged.slice(0, 3));
      })
      .catch(() => {
        // Leave Continue Learning empty if offline or unavailable.
      })
      .finally(() => {
        if (active) setContinueLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleFileChosen = async (file: File | undefined) => {
    setErrorMsg(null);
    setProgress(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    try {
      await validateUploadFile(file);
      setSelectedFile(file);
    } catch (err) {
      setSelectedFile(null);
      const code =
        err instanceof Error && "code" in err
          ? String((err as { code?: string }).code ?? "VALIDATION")
          : "VALIDATION";
      const message =
        err instanceof Error ? err.message : "Could not read selected file.";
      setErrorMsg({ code, message });
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    void handleFileChosen(file);
  };

  const handleUploadAndOpen = async () => {
    if (!selectedFile) {
      router.push("/explorer");
      return;
    }

    setErrorMsg(null);
    setProcessing(true);
    try {
      const result = await uploadAndProcessDocument({
        file: selectedFile,
        subject: "Computer Organization and Architecture",
        onProgress: setProgress,
      });
      router.push(`/studio/${result.documentId}`);
      router.refresh();
    } catch (err) {
      const code =
        err instanceof Error && "code" in err
          ? String((err as { code?: string }).code ?? "SERVER")
          : "SERVER";
      const message =
        err instanceof Error
          ? err.message
          : "Upload failed. Please try again.";
      setErrorMsg({ code, message });
      setProcessing(false);
      setProgress(null);
    }
  };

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
              Upload a PDF, JPG, or PNG diagram to extract pages and text, or
              explore the built-in Computer Engineering CPU sample.
            </p>

            {/* Upload dropzone */}
            <div
              onDragOver={(event) => {
                event.preventDefault();
                if (!processing) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`mt-1 flex flex-col items-center gap-3 rounded-card border border-dashed px-5 py-6 text-center transition-colors duration-150 ${
                dragging
                  ? "border-primary bg-navy-surface"
                  : "border-navy-border bg-navy-surface/60"
              }`}
            >
              <span
                className="flex h-11 w-11 items-center justify-center rounded-control bg-primary text-white"
                aria-hidden="true"
              >
                <FileUp className="h-5 w-5" />
              </span>
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium text-on-sidebar">
                  {selectedFile
                    ? `Selected: ${selectedFile.name}`
                    : "Drag & drop your PDF, JPG, or PNG diagram"}
                </p>
                <p className="text-xs text-sidebar-muted">
                  PDF, JPG, PNG · Max 15 MB · First 20 PDF pages processed
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  disabled={processing}
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    void handleFileChosen(file);
                    event.target.value = "";
                  }}
                />
                <Button
                  variant="outline"
                  disabled={processing}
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
                    disabled={processing}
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
                    disabled={processing}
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

              {processing && progress && (
                <div className="mt-2 w-full max-w-sm text-left">
                  <ProgressBar
                    label={progress.label}
                    value={progress.percent}
                    showValue
                    tone="primary"
                    className="[&_span]:text-on-sidebar"
                  />
                  {progress.warning && (
                    <p className="mt-2 rounded-badge bg-warning-bg px-2.5 py-1.5 text-[11px] font-medium text-warning">
                      {progress.warning}
                    </p>
                  )}
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-2 flex w-full max-w-md items-start gap-2 rounded-control border border-error/40 bg-error-bg px-3 py-2 text-left text-xs text-error"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-[10px] font-semibold">
                      {errorMsg.code}
                    </span>
                    <span>{errorMsg.message}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant="primary"
                loading={processing}
                onClick={() => void handleUploadAndOpen()}
                className="px-5"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  {selectedFile
                    ? "Upload & Open Studio"
                    : "Explain My Diagram"}
                </span>
              </Button>
              {errorMsg && selectedFile && !processing && (
                <Button
                  variant="outline"
                  onClick={() => void handleUploadAndOpen()}
                  className="h-11 border-navy-border bg-navy-surface px-4 text-on-sidebar hover:bg-navy-surface/80"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Retry</span>
                </Button>
              )}
              {!selectedFile && (
                <span className="text-xs text-sidebar-muted">
                  Sample loaded: Basic CPU Architecture (Demo data)
                </span>
              )}
            </div>

            <p className="text-[11px] text-sidebar-muted">
              Free-tier AI notice: avoid uploading private or personal documents.
            </p>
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

      {/* Continue Learning (real data) */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-heading text-lg font-semibold text-ink">
              Continue Learning
            </h2>
          </div>
          <Link
            href="/library"
            className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
          >
            View My Library
          </Link>
        </div>

        {!continueLoaded ? (
          <div className="grid gap-5 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-card border border-border-subtle bg-card"
              />
            ))}
          </div>
        ) : continueItems.length === 0 ? (
          <Card className="flex flex-col items-center gap-2.5 py-10 text-center">
            <BookOpen className="h-6 w-6 text-ink-muted" aria-hidden="true" />
            <p className="font-heading text-base font-semibold text-ink">
              Nothing saved yet
            </p>
            <p className="max-w-md text-xs text-ink-muted">
              Upload a PDF or diagram above to start studying. Your recent
              documents and saved library items will appear here.
            </p>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {continueItems.map((item) => (
              <Card key={item.id} className="flex flex-col gap-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="primary">{item.subject}</Badge>
                  <Badge variant="neutral">{item.badge}</Badge>
                </div>

                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-base font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="text-xs text-ink-muted">{item.meta}</p>
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
                  <span className="text-ink-muted">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                  <Link
                    href={item.href}
                    className="font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {item.actionLabel}
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
