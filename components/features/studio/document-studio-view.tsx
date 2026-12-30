"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  MessageSquare,
  Network,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Modal,
  ProgressBar,
  Tabs,
} from "@/components/ui";
import {
  retryProcessDocument,
  type ProcessProgress,
} from "@/lib/documents/process-client";
import type { AllowedFileType } from "@/lib/documents/file-signature";
import type { SupportedLanguage } from "@/lib/ai/schemas";
import { QuizLanguageModal } from "@/components/features/quiz/quiz-language-modal";
import { useI18n } from "@/components/i18n/i18n-provider";
import { SaveBundleButton } from "@/components/learning/save-bundle-button";

interface DocumentPageItem {
  pageNumber: number;
  text: string;
  textSource: string;
  imageUrl: string | null;
  diagramId: string | null;
}

interface DocumentDetail {
  id: string;
  title: string;
  subject: string;
  fileType: string;
  status: string;
  errorMessage: string | null;
  pageCount: number;
  createdAt: string;
  originalFileUrl: string | null;
  sourceUrl?: string | null;
  pages: DocumentPageItem[];
}

export interface DocumentStudioViewProps {
  documentId: string;
}

export function DocumentStudioView({ documentId }: DocumentStudioViewProps) {
  const router = useRouter();
  const { t } = useI18n();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [progress, setProgress] = useState<ProcessProgress | null>(null);
  const [pagesNeedingReview, setPagesNeedingReview] = useState<number[]>([]);
  const [truncatedNotice, setTruncatedNotice] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [analyzingDiagram, setAnalyzingDiagram] = useState(false);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [quizLanguage, setQuizLanguage] = useState<SupportedLanguage>("en");

  const handleTakeQuiz = async (chosenLanguage: SupportedLanguage) => {
    if (!doc || generatingQuiz) return;
    setGeneratingQuiz(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          topic: doc.title,
          language: chosenLanguage,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        quizId?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.quizId) {
        setError(
          json.error?.message ?? "Could not generate a quiz. Please try again."
        );
        setQuizModalOpen(false);
        return;
      }
      setQuizModalOpen(false);
      router.push(`/quiz/${json.quizId}`);
    } catch {
      setError("Network error while generating your quiz. Please try again.");
      setQuizModalOpen(false);
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const loadDocument = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}`);
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(json.error?.message ?? "Could not load document.");
      }
      const data = (await res.json()) as DocumentDetail;
      setDoc(data);
      setPageIndex(0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load document."
      );
      setDoc(null);
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    let active = true;
    fetch(`/api/documents/${documentId}`)
      .then(async (res) => {
        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          throw new Error(json.error?.message ?? "Could not load document.");
        }
        return (await res.json()) as DocumentDetail;
      })
      .then((data) => {
        if (active) {
          setDoc(data);
          setPageIndex(0);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load document."
          );
          setDoc(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [documentId]);

  const handleRetry = async () => {
    if (!doc?.originalFileUrl) return;
    const normalizedType =
      doc.fileType === "jpeg" ? "jpg" : (doc.fileType as AllowedFileType);
    setRetrying(true);
    setError(null);
    setPagesNeedingReview([]);
    setTruncatedNotice(null);

    try {
      const result = await retryProcessDocument({
        documentId: doc.id,
        originalFileUrl: doc.originalFileUrl,
        fileType: normalizedType,
        onProgress: setProgress,
      });
      setPagesNeedingReview(result.pagesNeedingReview);
      if (result.truncatedNotice) {
        setTruncatedNotice(result.truncatedNotice);
      }
      await loadDocument();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Retry failed. Please try again."
      );
    } finally {
      setRetrying(false);
      setProgress(null);
    }
  };

  const handleExploreDiagram = async () => {
    const active = doc?.pages[pageIndex];
    if (!doc || !active) return;

    if (active.diagramId) {
      router.push(`/explorer/${active.diagramId}`);
      return;
    }

    setAnalyzingDiagram(true);
    setError(null);
    try {
      const endpoint = active.imageUrl
        ? "/api/diagram/analyze"
        : "/api/diagram/generate";
      const payload = active.imageUrl
        ? { documentId: doc.id, pageNumber: active.pageNumber }
        : { documentId: doc.id, topic: doc.title };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        diagramId?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.diagramId) {
        throw new Error(
          json.error?.message ?? "Could not create a spatial diagram for this item."
        );
      }
      router.push(`/explorer/${json.diagramId}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create a spatial diagram for this item."
      );
      setAnalyzingDiagram(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(json.error?.message ?? "Could not delete document.");
      }
      router.push("/library");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete document."
      );
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 animate-pulse">
        <div className="h-32 rounded-card border border-border-subtle bg-card" />
        <div className="h-[440px] rounded-card border border-border-subtle bg-card" />
      </div>
    );
  }

  if (error && !doc) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-error" aria-hidden="true" />
          <h1 className="font-heading text-xl font-semibold text-ink">
            Document unavailable
          </h1>
          <p className="max-w-md text-sm text-ink-muted">{error}</p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <Button variant="outline" onClick={() => void loadDocument()}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t("common.retry")}</span>
            </Button>
            <Link
              href="/dashboard"
              className="inline-flex h-11 items-center gap-2 rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {t("common.backToDashboard")}
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!doc) return null;

  const activePage = doc.pages[pageIndex] ?? null;
  const totalPages = doc.pages.length;

  const statusVariant =
    doc.status === "ready"
      ? "success"
      : doc.status === "failed"
        ? "error"
        : "warning";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      {/* Header & Action Bar */}
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/library"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("nav.library")}</span>
              </Link>
              <Badge variant={statusVariant}>{doc.status}</Badge>
              <Badge variant="primary">{doc.subject}</Badge>
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              {doc.title}
            </h1>
            <p className="text-xs text-ink-muted">
              {totalPages} {totalPages === 1 ? "page" : "pages"} extracted ·{" "}
              {doc.fileType.toUpperCase()}
              {doc.sourceUrl && /^https?:\/\//i.test(doc.sourceUrl) && (
                <>
                  {" · "}
                  <a
                    href={doc.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <span>Source link</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SaveBundleButton
              itemType="lesson"
              sourceId={doc.id}
              title={doc.title}
              label={t("common.saveToLibrary")}
            />
            <Link
              href={`/tutor?documentId=${encodeURIComponent(doc.id)}&topic=${encodeURIComponent(doc.title)}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-control border border-border-subtle bg-card px-3.5 text-xs font-medium text-ink hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <MessageSquare className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span>{t("common.askAi")}</span>
            </Link>
            {totalPages > 0 && (
              <Button
                variant="outline"
                loading={generatingQuiz}
                onClick={() => setQuizModalOpen(true)}
                className="h-10 px-3.5 text-xs"
              >
                {!generatingQuiz && (
                  <ClipboardCheck className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                )}
                <span>
                  {generatingQuiz
                    ? t("common.creatingQuiz")
                    : t("common.takeQuiz")}
                </span>
              </Button>
            )}
            {doc.originalFileUrl &&
              (doc.fileType === "pdf" ||
                doc.fileType === "jpg" ||
                doc.fileType === "jpeg" ||
                doc.fileType === "png") && (
              <Button
                variant="outline"
                loading={retrying}
                onClick={() => void handleRetry()}
                className="h-10 px-3.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("studio.retryProcessing")}</span>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setDeleteOpen(true)}
              className="h-10 border-error/30 px-3.5 text-xs text-error hover:bg-error-bg"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("common.delete")}</span>
            </Button>
          </div>
        </div>

        {retrying && progress && (
          <ProgressBar
            label={progress.label}
            value={progress.percent}
            showValue
            tone="primary"
          />
        )}

        {truncatedNotice && (
          <div className="rounded-control border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs font-medium text-warning">
            {truncatedNotice}
          </div>
        )}

        {pagesNeedingReview.length > 0 && (
          <div className="rounded-control border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs text-warning">
            Pages needing text review (low OCR confidence or Gemini vision not
            configured):{" "}
            <span className="font-mono font-semibold">
              {pagesNeedingReview.join(", ")}
            </span>
          </div>
        )}

        {(error || doc.errorMessage) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-control border border-error/30 bg-error-bg px-3.5 py-2.5 text-xs text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error ?? doc.errorMessage}</span>
          </div>
        )}
      </Card>

      {/* Document workspace */}
      {totalPages === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <h2 className="font-heading text-lg font-semibold text-ink">
            {t("studio.noPagesTitle")}
          </h2>
          <p className="max-w-md text-sm text-ink-muted">
            {doc.status === "failed"
              ? "Processing failed for this file. Upload a valid PDF, JPG, or PNG from the dashboard."
              : "Use Retry processing above to extract pages and text from the stored file."}
          </p>
          <div className="flex gap-2.5 pt-1">
            {doc.originalFileUrl && doc.status !== "failed" && (
              <Button
                variant="primary"
                loading={retrying}
                onClick={() => void handleRetry()}
              >
                Process now
              </Button>
            )}
            <Link
              href="/dashboard"
              className="inline-flex h-11 items-center rounded-control border border-border-subtle bg-card px-4 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Upload another file
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="flex flex-col gap-5 p-6">
          {/* Page navigation bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                variant="icon"
                aria-label={t("studio.previousPage")}
                disabled={pageIndex === 0}
                onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <span className="min-w-[100px] text-center font-mono text-xs text-ink-muted">
                Page {activePage?.pageNumber ?? 1} of {totalPages}
              </span>
              <Button
                variant="icon"
                aria-label={t("studio.nextPage")}
                disabled={pageIndex >= totalPages - 1}
                onClick={() =>
                  setPageIndex((i) => Math.min(totalPages - 1, i + 1))
                }
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {activePage && (
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant="neutral">
                  Text source: {activePage.textSource}
                </Badge>
                <Button
                  variant="primary"
                  loading={analyzingDiagram}
                  onClick={() => void handleExploreDiagram()}
                  className="h-9 px-3.5 text-xs"
                >
                  <Network className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {analyzingDiagram
                      ? t("common.generating")
                      : activePage.diagramId
                        ? t("studio.openDiagram")
                        : activePage.imageUrl
                          ? t("studio.exploreDiagram")
                          : "Create spatial diagram"}
                  </span>
                </Button>
              </div>
            )}
          </div>

          <Tabs
            ariaLabel="Document page views"
            items={
              activePage?.imageUrl
                ? [
                    {
                      id: "page",
                      label: "Page image",
                      content: (
                        <div className="flex min-h-[360px] items-center justify-center rounded-card border border-navy-border bg-sidebar p-4 sm:p-6">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activePage.imageUrl}
                            alt={`${doc.title} — page ${activePage.pageNumber}`}
                            className="max-h-[680px] w-auto rounded-control border border-navy-border/70 bg-white object-contain"
                          />
                        </div>
                      ),
                    },
                    {
                      id: "text",
                      label: "Extracted text",
                      content: (
                        <div className="min-h-[260px] rounded-control border border-border-subtle bg-surface p-5">
                          {activePage.text ? (
                            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                              {activePage.text}
                            </p>
                          ) : (
                            <p className="text-sm text-ink-muted">
                              No readable text was extracted from this page.
                            </p>
                          )}
                        </div>
                      ),
                    },
                  ]
                : [
                    {
                      id: "text",
                      label: "Extracted text & timestamps",
                      content: (
                        <div className="min-h-[260px] rounded-control border border-border-subtle bg-surface p-5">
                          {activePage?.text ? (
                            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                              {activePage.text}
                            </p>
                          ) : (
                            <p className="text-sm text-ink-muted">
                              No readable text was extracted from this page.
                            </p>
                          )}
                        </div>
                      ),
                    },
                  ]
            }
          />
        </Card>
      )}

      <QuizLanguageModal
        open={quizModalOpen}
        onClose={() => {
          if (!generatingQuiz) setQuizModalOpen(false);
        }}
        language={quizLanguage}
        onLanguageChange={setQuizLanguage}
        onConfirm={() => void handleTakeQuiz(quizLanguage)}
        loading={generatingQuiz}
      />
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t("library.deleteDocTitle")}
        description={t("library.deleteDocDescFallback")}
        footer={
          <>
            <Button
              variant="outline"
              autoFocus
              disabled={deleting}
              onClick={() => setDeleteOpen(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              loading={deleting}
              onClick={() => void handleDelete()}
              className="bg-error hover:bg-error/90"
            >
              {t("common.delete")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          You are about to delete{" "}
          <strong className="font-semibold text-ink">{doc.title}</strong>.
        </p>
      </Modal>
    </div>
  );
}
