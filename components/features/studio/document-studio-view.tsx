"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  Lightbulb,
  MessageSquare,
  Network,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Modal,
  ProgressBar,
} from "@/components/ui";
import {
  retryProcessDocument,
  type ProcessProgress,
} from "@/lib/documents/process-client";
import type { AllowedFileType } from "@/lib/documents/file-signature";
import {
  EXPLANATION_LEVELS,
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type ExplanationLevel,
  type SupportedLanguage,
} from "@/lib/ai/schemas";
import { QuizLanguageModal } from "@/components/features/quiz/quiz-language-modal";
import { useI18n } from "@/components/i18n/i18n-provider";
import { SaveBundleButton } from "@/components/learning/save-bundle-button";
import { useLearningSync } from "@/components/learning/learning-sync-provider";
import type { TeachingBoardData } from "@/app/api/documents/[id]/teach/route";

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
  teachingBoard?: Record<string, TeachingBoardData>;
  lastPageNumber?: number | null;
  pages: DocumentPageItem[];
}

type SplitPreset = "balanced" | "wide-board" | "wide-source";

const MIN_ZOOM = 75;
const MAX_ZOOM = 200;
const ZOOM_STEP = 25;

export interface DocumentStudioViewProps {
  documentId: string;
}

export function DocumentStudioView({ documentId }: DocumentStudioViewProps) {
  const router = useRouter();
  const { t } = useI18n();
  const { loadAndPlay, track, activeSentenceText } = useLearningSync();

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [splitPreset, setSplitPreset] = useState<SplitPreset>("wide-board");
  const [mobilePanel, setMobilePanel] = useState<"source" | "board">("board");
  const [showRawText, setShowRawText] = useState(false);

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
  const [quizDifficulty, setQuizDifficulty] = useState<"standard" | "harder">("standard");

  // Teaching board state
  const [boardLanguage, setBoardLanguage] = useState<SupportedLanguage>("en");
  const [spokenLanguage, setSpokenLanguage] = useState<SupportedLanguage>("en");
  const [boardLevel, setBoardLevel] = useState<ExplanationLevel>("simple");
  const [boards, setBoards] = useState<Record<string, TeachingBoardData>>({});
  const [teachingLoading, setTeachingLoading] = useState(false);
  const [teachingError, setTeachingError] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [audioError, setAudioError] = useState<string | null>(null);
  const [flippedCards, setFlippedCards] = useState<Record<string, boolean>>({});

  // Load user's independent default preferences once.
  useEffect(() => {
    let active = true;
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          profile: {
            preferredLanguage?: SupportedLanguage;
            spokenLanguage?: SupportedLanguage;
            explanationLevel?: ExplanationLevel;
          } | null
        ) => {
          if (!active || !profile) return;
          if (profile.preferredLanguage) {
            setBoardLanguage(profile.preferredLanguage);
            setQuizLanguage(profile.preferredLanguage);
          }
          if (profile.spokenLanguage) {
            setSpokenLanguage(profile.spokenLanguage);
          } else if (profile.preferredLanguage) {
            setSpokenLanguage(profile.preferredLanguage);
          }
          if (profile.explanationLevel) {
            setBoardLevel(profile.explanationLevel);
          }
        }
      )
      .catch(() => {
        // Keep English / Simple defaults silently when profile fetch fails.
      });
    return () => {
      active = false;
    };
  }, []);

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
      setBoards(data.teachingBoard ?? {});
      if (data.lastPageNumber && data.pages.length > 0) {
        const idx = data.pages.findIndex((p) => p.pageNumber === data.lastPageNumber);
        setPageIndex(idx >= 0 ? idx : 0);
      } else {
        setPageIndex(0);
      }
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
        if (!active) return;
        setDoc(data);
        setBoards(data.teachingBoard ?? {});
        if (data.lastPageNumber && data.pages.length > 0) {
          const idx = data.pages.findIndex((p) => p.pageNumber === data.lastPageNumber);
          setPageIndex(idx >= 0 ? idx : 0);
        } else {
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

  const activePage = doc?.pages[pageIndex] ?? null;
  const totalPages = doc?.pages.length ?? 0;
  const activeBoardKey = activePage
    ? `p${activePage.pageNumber}:${boardLanguage}:${boardLevel}`
    : "";
  const activeBoard = activeBoardKey ? boards[activeBoardKey] ?? null : null;

  // Check if the shared audio dock is currently playing this exact page's lesson.
  const isDockSyncedToThisPage = Boolean(
    doc &&
      activePage &&
      track &&
      track.targetType === "lesson" &&
      track.targetId === doc.id &&
      track.pageNumber === activePage.pageNumber
  );

  const jumpToPageNumber = useCallback(
    (pageNum: number) => {
      if (!doc) return;
      const idx = doc.pages.findIndex((p) => p.pageNumber === pageNum);
      if (idx >= 0) {
        setPageIndex(idx);
        setMobilePanel("source");
      }
    },
    [doc]
  );

  const handleGenerateBoard = async () => {
    if (!doc || !activePage || teachingLoading) return;
    setTeachingLoading(true);
    setTeachingError(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}/teach`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageNumber: activePage.pageNumber,
          language: boardLanguage,
          level: boardLevel,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        board?: TeachingBoardData;
        cacheKey?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.board) {
        setTeachingError(
          json.error?.message ?? "Could not generate a teaching explanation."
        );
        return;
      }
      const key = json.cacheKey || activeBoardKey;
      setBoards((prev) => ({ ...prev, [key]: json.board! }));
    } catch {
      setTeachingError("Network error while building the teaching board.");
    } finally {
      setTeachingLoading(false);
    }
  };

  const handleListenPage = async () => {
    if (!doc || !activePage || audioLoading) return;
    setAudioError(null);
    const cacheKey = `${doc.id}:p${activePage.pageNumber}:${spokenLanguage}:${boardLevel}`;
    const transcriptText = activeBoard
      ? [
          activeBoard.title,
          activeBoard.explanation,
          ...activeBoard.steps,
          activeBoard.analogy ? `Analogy: ${activeBoard.analogy}` : "",
          activeBoard.example ? `Example: ${activeBoard.example}` : "",
          ...activeBoard.takeaways,
        ]
          .filter(Boolean)
          .join(". ")
      : activePage.text;

    const playInDock = (url: string) => {
      loadAndPlay({
        id: `lesson-${cacheKey}`,
        title: activeBoard?.title || `${doc.title} · Page ${activePage.pageNumber}`,
        audioUrl: url,
        transcript: transcriptText,
        language: spokenLanguage,
        targetType: "lesson",
        targetId: doc.id,
        documentId: doc.id,
        pageNumber: activePage.pageNumber,
        sourceHref: `/studio/${doc.id}`,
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
          documentId: doc.id,
          pageNumber: activePage.pageNumber,
          language: spokenLanguage,
          level: boardLevel,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        audioUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.audioUrl) {
        setAudioError(
          json.error?.message ?? "Could not generate audio for this page."
        );
        return;
      }
      setAudioUrls((prev) => ({ ...prev, [cacheKey]: json.audioUrl! }));
      playInDock(json.audioUrl);
    } catch {
      setAudioError("Network error while generating audio.");
    } finally {
      setAudioLoading(false);
    }
  };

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
          difficulty: quizDifficulty,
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
    if (!doc || !activePage) return;

    if (activePage.diagramId) {
      router.push(`/explorer/${activePage.diagramId}`);
      return;
    }

    setAnalyzingDiagram(true);
    setError(null);
    try {
      const endpoint = activePage.imageUrl
        ? "/api/diagram/analyze"
        : "/api/diagram/generate";
      const payload = activePage.imageUrl
        ? { documentId: doc.id, pageNumber: activePage.pageNumber }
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

  const desktopGridClass = useMemo(() => {
    if (splitPreset === "wide-board") {
      return "lg:grid-cols-[minmax(0,0.36fr)_minmax(0,0.64fr)]";
    }
    if (splitPreset === "wide-source") {
      return "lg:grid-cols-[minmax(0,0.52fr)_minmax(0,0.48fr)]";
    }
    return "lg:grid-cols-[minmax(0,0.44fr)_minmax(0,0.56fr)]";
  }, [splitPreset]);

  const highlightMatch = (text: string): boolean => {
    if (!isDockSyncedToThisPage || !activeSentenceText) return false;
    const needle = activeSentenceText.trim().slice(0, 28).toLowerCase();
    return needle.length >= 8 && text.toLowerCase().includes(needle);
  };

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 animate-pulse">
        <div className="h-28 rounded-card border border-border-subtle bg-card" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.36fr)_minmax(0,0.64fr)]">
          <div className="h-[520px] rounded-card border border-border-subtle bg-card" />
          <div className="h-[520px] rounded-card border border-border-subtle bg-card" />
        </div>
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

  const statusVariant =
    doc.status === "ready"
      ? "success"
      : doc.status === "failed"
        ? "error"
        : "warning";

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4">
      {/* Header & Action Bar */}
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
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
            <h1 className="font-heading text-xl font-semibold tracking-tight text-ink sm:text-2xl">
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

          <div className="flex flex-wrap items-center gap-2">
            {/* Desktop split ratio presets */}
            <div
              role="group"
              aria-label="Workspace layout split"
              className="hidden items-center gap-0.5 rounded-control border border-border-subtle bg-surface p-0.5 lg:inline-flex"
            >
              {(
                [
                  { id: "wide-board", label: "36/64" },
                  { id: "balanced", label: "44/56" },
                  { id: "wide-source", label: "52/48" },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={splitPreset === preset.id}
                  onClick={() => setSplitPreset(preset.id)}
                  className={`rounded-badge px-2 py-1 font-mono text-[10px] font-medium cursor-pointer transition-colors ${
                    splitPreset === preset.id
                      ? "bg-primary text-white"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <SaveBundleButton
              itemType="lesson"
              sourceId={doc.id}
              title={doc.title}
              label={t("common.saveToLibrary")}
            />
            <Link
              href={`/tutor?documentId=${encodeURIComponent(doc.id)}&topic=${encodeURIComponent(
                activeBoard?.title || doc.title
              )}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-control border border-border-subtle bg-card px-3 text-xs font-medium text-ink hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <MessageSquare className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span>{t("common.askAi")}</span>
            </Link>
            {totalPages > 0 && (
              <Button
                variant="outline"
                loading={generatingQuiz}
                onClick={() => setQuizModalOpen(true)}
                className="h-9 px-3 text-xs"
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
                  className="h-9 px-3 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t("studio.retryProcessing")}</span>
                </Button>
              )}
            <Button
              variant="outline"
              onClick={() => setDeleteOpen(true)}
              className="h-9 border-error/30 px-3 text-xs text-error hover:bg-error-bg"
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

      {/* Main Side-by-Side Workspace */}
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
        <>
          {/* Mobile-only switcher (both panels remain mounted so state is preserved) */}
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setMobilePanel("source")}
              aria-pressed={mobilePanel === "source"}
              className={`flex-1 rounded-control border px-3 py-2 text-xs font-semibold cursor-pointer ${
                mobilePanel === "source"
                  ? "border-primary bg-primary text-white"
                  : "border-border-subtle bg-card text-ink-muted"
              }`}
            >
              Original Source (Page {activePage?.pageNumber ?? 1})
            </button>
            <button
              type="button"
              onClick={() => setMobilePanel("board")}
              aria-pressed={mobilePanel === "board"}
              className={`flex-1 rounded-control border px-3 py-2 text-xs font-semibold cursor-pointer ${
                mobilePanel === "board"
                  ? "border-primary bg-primary text-white"
                  : "border-border-subtle bg-card text-ink-muted"
              }`}
            >
              AI Teaching Board
            </button>
          </div>

          <div className={`grid gap-4 items-start ${desktopGridClass}`}>
            {/* LEFT PANEL: Original uploaded document */}
            <Card
              className={`flex flex-col gap-3 p-4 lg:sticky lg:top-4 ${
                mobilePanel === "source" ? "flex" : "hidden lg:flex"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="icon"
                    aria-label={t("studio.previousPage")}
                    disabled={pageIndex === 0}
                    onClick={() => setPageIndex((i) => Math.max(0, i - 1))}
                    className="h-8 w-8"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <span className="min-w-[82px] text-center font-mono text-[11px] text-ink-muted">
                    Page {activePage?.pageNumber ?? 1} / {totalPages}
                  </span>
                  <Button
                    variant="icon"
                    aria-label={t("studio.nextPage")}
                    disabled={pageIndex >= totalPages - 1}
                    onClick={() =>
                      setPageIndex((i) => Math.min(totalPages - 1, i + 1))
                    }
                    className="h-8 w-8"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>

                {activePage && (
                  <div className="flex items-center gap-1.5">
                    <Badge variant="neutral">{activePage.textSource}</Badge>
                    <Button
                      variant="primary"
                      loading={analyzingDiagram}
                      onClick={() => void handleExploreDiagram()}
                      className="h-8 px-2.5 text-[11px]"
                    >
                      <Network className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {analyzingDiagram
                          ? t("common.generating")
                          : activePage.diagramId
                            ? t("studio.openDiagram")
                            : "Diagram"}
                      </span>
                    </Button>
                  </div>
                )}
              </div>

              {activePage?.imageUrl ? (
                <div className="flex flex-col gap-2">
                  <div className="max-h-[540px] overflow-auto rounded-control border border-navy-border bg-sidebar p-3">
                    <div
                      style={{ width: `${zoom}%` }}
                      className="mx-auto min-w-[260px] transition-[width] duration-150"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activePage.imageUrl}
                        alt={`${doc.title} — page ${activePage.pageNumber}`}
                        className="h-auto w-full rounded-badge border border-navy-border/60 bg-white object-contain"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      variant="outline"
                      aria-label="Zoom out source page"
                      disabled={zoom <= MIN_ZOOM}
                      onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP))}
                      className="h-7 w-7 p-0"
                    >
                      <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <span className="w-11 text-center font-mono text-[11px] text-ink-muted">
                      {zoom}%
                    </span>
                    <Button
                      variant="outline"
                      aria-label="Zoom in source page"
                      disabled={zoom >= MAX_ZOOM}
                      onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP))}
                      className="h-7 w-7 p-0"
                    >
                      <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="max-h-[420px] overflow-auto rounded-control border border-border-subtle bg-surface p-4">
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink">
                    {activePage?.text || "No readable text was extracted from this page."}
                  </p>
                </div>
              )}

              {/* Collapsible extracted text drawer when page image is visible */}
              {activePage?.imageUrl && (
                <div className="border-t border-border-subtle pt-2">
                  <button
                    type="button"
                    aria-expanded={showRawText}
                    onClick={() => setShowRawText((v) => !v)}
                    className="flex w-full items-center justify-between rounded-badge px-1 py-1 text-[11px] font-semibold text-ink-muted cursor-pointer hover:text-ink"
                  >
                    <span>Extracted text (Page {activePage.pageNumber})</span>
                    {showRawText ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  {showRawText && (
                    <div className="mt-2 max-h-52 overflow-auto rounded-control border border-border-subtle bg-surface p-3">
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">
                        {activePage.text || "No readable text was extracted from this page."}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* RIGHT PANEL: Structured AI Teaching Board */}
            <Card
              className={`flex flex-col gap-4 p-5 ${
                mobilePanel === "board" ? "flex" : "hidden lg:flex"
              }`}
            >
              {/* Teaching Board Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="font-heading text-base font-semibold text-ink">
                    AI Teaching Board
                  </h2>
                  {isDockSyncedToThisPage && (
                    <Badge variant="primary">Synced to audio</Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="sr-only" htmlFor="board-lang">
                    Written language
                  </label>
                  <select
                    id="board-lang"
                    value={boardLanguage}
                    aria-label="Teaching board language"
                    onChange={(e) =>
                      setBoardLanguage(e.target.value as SupportedLanguage)
                    }
                    className="h-8 rounded-control border border-border-subtle bg-surface px-2 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    {SUPPORTED_LANGUAGES.map((code) => (
                      <option key={code} value={code}>
                        {LANGUAGE_LABELS[code].name}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only" htmlFor="board-level">
                    Difficulty level
                  </label>
                  <select
                    id="board-level"
                    value={boardLevel}
                    aria-label="Explanation difficulty"
                    onChange={(e) =>
                      setBoardLevel(e.target.value as ExplanationLevel)
                    }
                    className="h-8 rounded-control border border-border-subtle bg-surface px-2 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    {EXPLANATION_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl === "simple"
                          ? "Simple"
                          : lvl === "standard"
                            ? "Intermediate"
                            : "Advanced"}
                      </option>
                    ))}
                  </select>

                  <Button
                    variant="primary"
                    loading={teachingLoading}
                    disabled={teachingLoading}
                    onClick={() => void handleGenerateBoard()}
                    className="h-8 px-3 text-xs"
                  >
                    {!teachingLoading && (
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {teachingLoading
                        ? "Teaching..."
                        : activeBoard
                          ? "Refresh notes"
                          : `Explain Page ${activePage?.pageNumber ?? 1}`}
                    </span>
                  </Button>

                  <label className="sr-only" htmlFor="studio-spoken-lang">
                    Spoken audio language
                  </label>
                  <select
                    id="studio-spoken-lang"
                    value={spokenLanguage}
                    aria-label="Spoken audio language"
                    onChange={(e) =>
                      setSpokenLanguage(e.target.value as SupportedLanguage)
                    }
                    className="h-8 rounded-control border border-border-subtle bg-surface px-2 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    {SUPPORTED_LANGUAGES.map((code) => (
                      <option key={code} value={code}>
                        Voice: {LANGUAGE_LABELS[code].name}
                      </option>
                    ))}
                  </select>

                  <Button
                    variant="outline"
                    loading={audioLoading}
                    disabled={audioLoading}
                    onClick={() => void handleListenPage()}
                    className="h-8 px-2.5 text-xs"
                  >
                    {!audioLoading && (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{audioLoading ? "Generating..." : "Listen"}</span>
                  </Button>
                </div>
              </div>

              {teachingError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-control border border-error/30 bg-error-bg px-3.5 py-2 text-xs text-error"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{teachingError}</span>
                </div>
              )}

              {audioError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-control border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs text-warning"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{audioError}</span>
                </div>
              )}

              {!activeBoard ? (
                <div className="flex flex-col items-center gap-3 rounded-control border border-dashed border-border-strong bg-surface/60 px-6 py-12 text-center">
                  <Lightbulb className="h-7 w-7 text-primary" aria-hidden="true" />
                  <h3 className="font-heading text-base font-semibold text-ink">
                    Ready to teach Page {activePage?.pageNumber ?? 1}
                  </h3>
                  <p className="max-w-md text-xs leading-relaxed text-ink-muted">
                    Keep your original document on the left and click{" "}
                    <strong>Explain Page {activePage?.pageNumber ?? 1}</strong> to build
                    structured teaching notes with definitions, formulas, analogies,
                    flashcards, and synchronized audio narration right here.
                  </p>
                  <Button
                    variant="primary"
                    loading={teachingLoading}
                    onClick={() => void handleGenerateBoard()}
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Explain Page {activePage?.pageNumber ?? 1}</span>
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-heading text-lg font-semibold text-ink">
                      {activeBoard.title}
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {activeBoard.pageRefs.map((ref) => (
                        <button
                          key={ref}
                          type="button"
                          onClick={() => jumpToPageNumber(ref)}
                          className={`rounded-badge border px-2 py-0.5 font-mono text-[11px] font-medium cursor-pointer transition-colors ${
                            ref === activePage?.pageNumber
                              ? "border-primary bg-highlight text-on-highlight"
                              : "border-border-subtle bg-surface text-ink-muted hover:border-primary hover:text-primary"
                          }`}
                        >
                          Page {ref}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Core Explanation */}
                  <section
                    className={`rounded-control border p-4 transition-colors ${
                      highlightMatch(activeBoard.explanation)
                        ? "border-primary bg-highlight/70"
                        : "border-border-subtle bg-surface/50"
                    }`}
                  >
                    <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-primary">
                      Explanation
                    </h4>
                    <p className="text-sm leading-relaxed text-ink">
                      {activeBoard.explanation}
                    </p>
                  </section>

                  {/* Prerequisites */}
                  {activeBoard.prerequisites.length > 0 && (
                    <section>
                      <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                        Helpful Prerequisites
                      </h4>
                      <ul className="flex flex-wrap gap-1.5">
                        {activeBoard.prerequisites.map((item, i) => (
                          <li
                            key={i}
                            className="rounded-badge border border-border-subtle bg-surface px-2.5 py-1 text-xs text-ink"
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Definitions */}
                  {activeBoard.definitions.length > 0 && (
                    <section>
                      <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                        Definitions & Key Terms
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {activeBoard.definitions.map((def, i) => (
                          <div
                            key={i}
                            className="rounded-control border border-border-subtle bg-card p-3"
                          >
                            <p className="font-mono text-xs font-semibold text-primary">
                              {def.term}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                              {def.meaning}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Formulas (only if present in source text) */}
                  {activeBoard.formulas.length > 0 && (
                    <section>
                      <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                        Formulas & Rules
                      </h4>
                      <div className="space-y-2">
                        {activeBoard.formulas.map((f, i) => (
                          <div
                            key={i}
                            className="rounded-control border border-navy-border bg-sidebar p-3 text-on-sidebar"
                          >
                            <p className="font-mono text-sm font-semibold text-signal">
                              {f.expression}
                            </p>
                            <p className="mt-1 text-xs text-sidebar-muted">
                              {f.meaning}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Step-by-step reasoning */}
                  {activeBoard.steps.length > 0 && (
                    <section>
                      <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                        Step-by-Step Breakdown
                      </h4>
                      <ol className="space-y-1.5">
                        {activeBoard.steps.map((step, i) => (
                          <li
                            key={i}
                            className={`flex gap-2.5 rounded-control border px-3 py-2 text-xs leading-relaxed transition-colors ${
                              highlightMatch(step)
                                ? "border-primary bg-highlight text-on-highlight font-medium"
                                : "border-border-subtle bg-surface text-ink"
                            }`}
                          >
                            <span className="font-mono font-semibold text-primary">
                              {i + 1}.
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}

                  {/* Analogy & Example */}
                  {(activeBoard.analogy || activeBoard.example) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {activeBoard.analogy && (
                        <div className="rounded-control border border-highlight bg-highlight/60 p-3.5">
                          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-on-highlight">
                            Analogy
                          </h4>
                          <p className="text-xs leading-relaxed text-on-highlight">
                            {activeBoard.analogy}
                          </p>
                        </div>
                      )}
                      {activeBoard.example && (
                        <div className="rounded-control border border-border-subtle bg-surface p-3.5">
                          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-primary">
                            Example
                          </h4>
                          <p className="text-xs leading-relaxed text-ink">
                            {activeBoard.example}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Interactive Flashcards */}
                  {activeBoard.flashcards.length > 0 && (
                    <section>
                      <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                        Flashcards (click to flip)
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {activeBoard.flashcards.map((card, i) => {
                          const key = `${activeBoardKey}-fc-${i}`;
                          const flipped = Boolean(flippedCards[key]);
                          return (
                            <button
                              key={key}
                              type="button"
                              aria-pressed={flipped}
                              onClick={() =>
                                setFlippedCards((prev) => ({
                                  ...prev,
                                  [key]: !prev[key],
                                }))
                              }
                              className={`min-h-[84px] rounded-control border p-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                                flipped
                                  ? "border-primary bg-highlight text-on-highlight"
                                  : "border-border-subtle bg-card text-ink hover:border-primary/50"
                              }`}
                            >
                              <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                                {flipped ? "Answer" : `Card ${i + 1} · Prompt`}
                              </p>
                              <p className="text-xs leading-relaxed">
                                {flipped ? card.back : card.front}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Takeaways */}
                  {activeBoard.takeaways.length > 0 && (
                    <section className="rounded-control border border-success/30 bg-success-bg/60 p-3.5">
                      <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-success">
                        Key Takeaways
                      </h4>
                      <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-ink">
                        {activeBoard.takeaways.map((tk, i) => (
                          <li key={i}>{tk}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      <QuizLanguageModal
        open={quizModalOpen}
        onClose={() => {
          if (!generatingQuiz) setQuizModalOpen(false);
        }}
        language={quizLanguage}
        onLanguageChange={setQuizLanguage}
        difficulty={quizDifficulty}
        onDifficultyChange={setQuizDifficulty}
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
