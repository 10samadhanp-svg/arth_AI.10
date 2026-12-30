"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Network, RotateCcw, Sparkles, Upload } from "lucide-react";
import { Badge, Button, Card, Select } from "@/components/ui";

interface ReadyDocItem {
  id: string;
  title: string;
  fileType: string;
  hasImages?: boolean;
  status: string;
  pageCount: number;
}

const IMAGE_FILE_TYPES = new Set(["pdf", "jpg", "jpeg", "png"]);

function formatTypeLabel(fileType: string): string {
  switch ((fileType || "").toLowerCase()) {
    case "youtube":
      return "YouTube";
    case "web":
      return "Web Link";
    case "text":
      return "Pasted Text";
    case "mp4":
    case "webm":
    case "mov":
      return "Video";
    case "jpg":
    case "jpeg":
    case "png":
      return "Image";
    default:
      return "PDF";
  }
}

function docHasPageImages(doc: ReadyDocItem): boolean {
  if (typeof doc.hasImages === "boolean") return doc.hasImages;
  return IMAGE_FILE_TYPES.has((doc.fileType || "").toLowerCase());
}

export function SpatialDiagramPicker() {
  const router = useRouter();
  const [docs, setDocs] = useState<ReadyDocItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [runningMode, setRunningMode] = useState<"analyze" | "generate" | null>(
    null
  );
  const [errorState, setErrorState] = useState<{
    code?: string;
    message: string;
    lastMode: "analyze" | "generate";
    offerTextMode?: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/documents")
      .then(async (res) => {
        if (!res.ok) return [];
        const json = (await res.json()) as { documents?: ReadyDocItem[] };
        return (json.documents ?? []).filter((d) => d.status === "ready");
      })
      .then((ready) => {
        if (!active) return;
        setDocs(ready);
        if (ready.length > 0) {
          setSelectedDocId(ready[0].id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedDoc = docs.find((d) => d.id === selectedDocId) ?? null;
  const hasImages = selectedDoc ? docHasPageImages(selectedDoc) : false;

  const runGeneratedMode = async (doc: ReadyDocItem) => {
    setRunningMode("generate");
    setErrorState(null);
    try {
      const res = await fetch("/api/diagram/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          topic: doc.title,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        diagramId?: string | null;
        error?: { code?: string; message?: string };
      };
      if (!res.ok) {
        const msg =
          json.error?.code === "AI_QUOTA"
            ? "Today's AI diagram limit is reached. Saved diagrams still open below."
            : (json.error?.message ?? "Could not create a spatial diagram right now.");
        setErrorState({
          code: json.error?.code,
          message: msg,
          lastMode: "generate",
        });
        return;
      }
      if (!json.diagramId) {
        setErrorState({
          message: "Diagram was created but could not be saved. Please try again.",
          lastMode: "generate",
        });
        return;
      }
      router.push(`/explorer/${json.diagramId}`);
    } catch {
      setErrorState({
        message: "Network error while creating diagram. Please try again.",
        lastMode: "generate",
      });
    } finally {
      setRunningMode(null);
    }
  };

  const runAnalyzeImageMode = async (doc: ReadyDocItem) => {
    setRunningMode("analyze");
    setErrorState(null);
    try {
      const res = await fetch("/api/diagram/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          pageNumber,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        diagramId?: string;
        isDiagram?: boolean;
        error?: { code?: string; message?: string };
      };
      if (!res.ok || !json.diagramId) {
        const isNotFoundImage = res.status === 404;
        const msg =
          json.error?.code === "AI_QUOTA"
            ? "Today's AI diagram limit is reached. Saved diagrams still open below."
            : isNotFoundImage
              ? "No page image found for this item. Click 'Create spatial diagram' to build one from its text instead."
              : (json.error?.message ?? "Could not analyze this page as a diagram.");
        setErrorState({
          code: json.error?.code,
          message: msg,
          lastMode: "analyze",
          offerTextMode: isNotFoundImage,
        });
        return;
      }
      if (json.isDiagram === false) {
        setErrorState({
          message:
            "This page does not contain a visual diagram. Click 'Create spatial diagram' to build one from its text instead.",
          lastMode: "analyze",
          offerTextMode: true,
        });
        return;
      }
      router.push(`/explorer/${json.diagramId}`);
    } catch {
      setErrorState({
        message: "Network error while analyzing page. Please try again.",
        lastMode: "analyze",
      });
    } finally {
      setRunningMode(null);
    }
  };

  const pageOptions = selectedDoc
    ? Array.from(
        { length: Math.max(1, selectedDoc.pageCount || 1) },
        (_, i) => ({ value: String(i + 1), label: `Page ${i + 1}` })
      )
    : [];

  return (
    <Card
      id="diagram-document-picker"
      className="flex flex-col gap-4 border-primary/25 p-5 scroll-mt-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Network className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="font-heading text-base font-semibold text-ink">
              Choose an uploaded item
            </h2>
            <Badge variant="primary">PDF · Image · Video · Link · Text</Badge>
          </div>
          <p className="text-xs text-ink-muted">
            Pick any PDF, image, video, web link, or pasted text. Press{" "}
            <strong>Create spatial diagram</strong> to generate clickable nodes
            labelled <em>AI-generated from your material</em>, or analyze an
            original diagram page image directly.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border-subtle bg-surface px-3 text-xs font-medium text-ink hover:border-primary"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Upload new</span>
        </Link>
      </div>

      {!loaded ? (
        <div className="h-12 animate-pulse rounded-control bg-surface-muted" />
      ) : docs.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border-subtle bg-surface px-4 py-3 text-xs text-ink-muted">
          <span>
            No processed items yet. Upload a PDF, image, video, link, or pasted
            text first.
          </span>
          <Link
            href="/dashboard"
            className="inline-flex h-8 items-center rounded-control bg-primary px-3 font-medium text-white hover:bg-primary-hover"
          >
            Go to Upload Box
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_140px]">
            <Select
              label="Uploaded item"
              options={docs.map((d) => ({
                value: d.id,
                label: `${d.title} (${formatTypeLabel(d.fileType)})`,
              }))}
              value={selectedDocId}
              disabled={runningMode !== null}
              onChange={(e) => {
                setSelectedDocId(e.target.value);
                setPageNumber(1);
                setErrorState(null);
              }}
            />

            {hasImages ? (
              <Select
                label="Page"
                options={pageOptions}
                value={String(pageNumber)}
                disabled={runningMode !== null}
                onChange={(e) => {
                  setPageNumber(Number(e.target.value));
                  setErrorState(null);
                }}
              />
            ) : (
              <div className="flex flex-col justify-end">
                <div className="flex h-11 items-center rounded-control border border-border-subtle bg-surface px-3 text-xs text-ink-muted">
                  Text / transcript
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              loading={runningMode === "generate"}
              disabled={!selectedDoc || runningMode !== null}
              onClick={() => selectedDoc && void runGeneratedMode(selectedDoc)}
              className="h-10 px-4"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                {runningMode === "generate"
                  ? "Creating spatial diagram..."
                  : "Create spatial diagram"}
              </span>
            </Button>

            {hasImages && (
              <Button
                variant="outline"
                loading={runningMode === "analyze"}
                disabled={!selectedDoc || runningMode !== null}
                onClick={() =>
                  selectedDoc && void runAnalyzeImageMode(selectedDoc)
                }
                className="h-10 px-4"
              >
                <Network className="h-4 w-4" aria-hidden="true" />
                <span>
                  {runningMode === "analyze"
                    ? "Analyzing page..."
                    : "Analyze page image"}
                </span>
              </Button>
            )}
          </div>
        </div>
      )}

      {errorState && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-error/30 bg-error-bg px-3.5 py-2.5 text-xs text-error"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorState.message}</span>
          </div>
          <div className="flex items-center gap-2">
            {errorState.offerTextMode && selectedDoc && (
              <Button
                variant="primary"
                onClick={() => void runGeneratedMode(selectedDoc)}
                className="h-8 px-3 text-xs"
              >
                Create spatial diagram
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => {
                if (!selectedDoc) return;
                if (errorState.lastMode === "generate") {
                  void runGeneratedMode(selectedDoc);
                } else {
                  void runAnalyzeImageMode(selectedDoc);
                }
              }}
              className="h-8 px-2.5 text-xs"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
