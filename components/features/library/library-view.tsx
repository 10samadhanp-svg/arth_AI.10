"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Check,
  Download,
  ExternalLink,
  FileText,
  GitFork,
  LayoutGrid,
  List,
  Network,
  PlaySquare,
  Search,
  StickyNote,
  Trash2,
  WifiOff,
} from "lucide-react";
import { timestampToSeconds } from "@/lib/video/youtube";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Badge, Button, Card, Modal } from "@/components/ui";
import { AudioPlayer } from "@/components/learning/audio-player";
import { LearningLogCalendar } from "./learning-log-calendar";
import { QuickNotesPanel } from "./quick-notes-panel";
import { AudioBookmarksPanel } from "./audio-bookmarks-panel";
import {
  getBundleSummary,
  type BundleItemType,
} from "@/lib/bundles/snapshot";
import {
  deleteOfflineBundle,
  downloadAndSaveBundle,
  getActiveOfflineUser,
  getDownloadedBundleIds,
} from "@/lib/offline/store";

type TabFilter = "all" | BundleItemType;
type SortOption = "newest" | "oldest" | "title";

interface UploadedDocumentSummary {
  id: string;
  title: string;
  subject: string;
  status: string;
  pageCount: number;
  createdAt: string;
}

interface SavedBundleItem {
  id: string;
  documentId: string | null;
  itemType: BundleItemType;
  title: string;
  subject: string;
  content: Record<string, unknown> | null;
  previewImageUrl: string | null;
  audioUrl: string | null;
  openHref: string;
  createdAt: string;
}

interface LegacySavedVideo {
  id: string;
  videoId: string;
  canonicalUrl: string;
  title: string;
  language: string;
  sections: Array<{ timestamp: string; heading: string; summary: string }>;
  keyPoints: string[];
  disclaimer: string;
  createdAt: string;
}

const TABS: Array<{ id: TabFilter; label: string }> = [
  { id: "all", label: "All Saved" },
  { id: "lesson", label: "Lessons" },
  { id: "diagram", label: "Diagrams" },
  { id: "concept", label: "Concept Bridges" },
  { id: "note", label: "Saved Notes" },
];

const CATEGORY_LABEL: Record<BundleItemType, string> = {
  lesson: "Lesson",
  diagram: "Diagram",
  concept: "Concept Bridge",
  note: "Saved Note",
};

const CATEGORY_ICON = {
  lesson: BookOpen,
  diagram: Network,
  concept: GitFork,
  note: StickyNote,
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getPreviewHighlights(item: SavedBundleItem): string[] {
  const c = item.content ?? {};
  if (item.itemType === "lesson") {
    const out: string[] = [];
    if (typeof c.fileType === "string") {
      out.push(`Format: ${c.fileType.toUpperCase()}`);
    }
    if (typeof c.pageCount === "number") {
      out.push(`${c.pageCount} ${c.pageCount === 1 ? "page" : "pages"} extracted`);
    }
    return out;
  }
  if (item.itemType === "diagram") {
    const names = Array.isArray(c.componentNames)
      ? c.componentNames.filter((n): n is string => typeof n === "string")
      : [];
    return names.slice(0, 6);
  }
  if (item.itemType === "concept") {
    const out: string[] = [];
    if (typeof c.takeaway === "string" && c.takeaway.trim()) {
      out.push(c.takeaway.trim());
    }
    if (typeof c.analogy === "string" && c.analogy.trim()) {
      out.push(`Analogy: ${c.analogy.trim()}`);
    }
    return out;
  }
  // note
  const fromDoc = c.fromDocument as { takeaway?: unknown } | null | undefined;
  const gen = c.generalKnowledge as { takeaway?: unknown } | null | undefined;
  const out: string[] = [];
  if (fromDoc && typeof fromDoc.takeaway === "string" && fromDoc.takeaway.trim()) {
    out.push(fromDoc.takeaway.trim());
  }
  if (gen && typeof gen.takeaway === "string" && gen.takeaway.trim()) {
    out.push(gen.takeaway.trim());
  }
  if (typeof c.practiceQuestion === "string" && c.practiceQuestion.trim()) {
    out.push(`Practice: ${c.practiceQuestion.trim()}`);
  }
  return out;
}

export function LibraryView() {
  const { t } = useI18n();
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDocumentSummary[]>([]);
  const [bundles, setBundles] = useState<SavedBundleItem[]>([]);
  const [legacyVideos, setLegacyVideos] = useState<LegacySavedVideo[]>([]);
  const [activeLegacyVideo, setActiveLegacyVideo] =
    useState<LegacySavedVideo | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [docToDelete, setDocToDelete] = useState<UploadedDocumentSummary | null>(
    null
  );
  const [deletingDoc, setDeletingDoc] = useState(false);

  const [bundleToDelete, setBundleToDelete] = useState<SavedBundleItem | null>(
    null
  );
  const [deletingBundle, setDeletingBundle] = useState(false);

  const [downloadedIds, setDownloadedIds] = useState<Set<string>>(new Set());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<{
    bundleId: string;
    message: string;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<TabFilter>("all");
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("All Subjects");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [docsRes, bundlesRes] = await Promise.all([
        fetch("/api/documents"),
        fetch("/api/bundles"),
      ]);
      if (!docsRes.ok) {
        const json = (await docsRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(json.error?.message ?? "Could not load documents.");
      }
      if (!bundlesRes.ok) {
        const json = (await bundlesRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(json.error?.message ?? "Could not load saved items.");
      }
      const docsJson = (await docsRes.json()) as {
        documents?: UploadedDocumentSummary[];
      };
      const bundlesJson = (await bundlesRes.json()) as {
        bundles?: SavedBundleItem[];
      };
      const nextBundles = bundlesJson.bundles ?? [];
      setUploadedDocs(docsJson.documents ?? []);
      setBundles(nextBundles);
      setSelectedId((prev) =>
        prev && nextBundles.some((b) => b.id === prev)
          ? prev
          : (nextBundles[0]?.id ?? null)
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load your library."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/documents"), fetch("/api/bundles")])
      .then(async ([docsRes, bundlesRes]) => {
        if (!docsRes.ok) {
          throw new Error("Could not load uploaded documents.");
        }
        if (!bundlesRes.ok) {
          throw new Error("Could not load saved library items.");
        }
        const docsJson = (await docsRes.json()) as {
          documents?: UploadedDocumentSummary[];
        };
        const bundlesJson = (await bundlesRes.json()) as {
          bundles?: SavedBundleItem[];
        };
        if (!active) return;
        const nextBundles = bundlesJson.bundles ?? [];
        setUploadedDocs(docsJson.documents ?? []);
        setBundles(nextBundles);
        setSelectedId(nextBundles[0]?.id ?? null);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load your library."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    getDownloadedBundleIds()
      .then((ids) => {
        if (active) setDownloadedIds(ids);
      })
      .catch(() => {});

    fetch("/api/video/analyze")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { videos?: LegacySavedVideo[] };
      })
      .then((json) => {
        if (active && Array.isArray(json?.videos)) {
          setLegacyVideos(json.videos);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const handleRemoveOfflineCopy = async (bundleId: string) => {
    const activeUser = getActiveOfflineUser();
    if (!activeUser) return;
    try {
      await deleteOfflineBundle(activeUser, bundleId);
      setDownloadedIds((prev) => {
        const next = new Set(prev);
        next.delete(bundleId);
        return next;
      });
    } catch {
      setDownloadError({
        bundleId,
        message: "Could not remove the offline copy from this device.",
      });
    }
  };

  const handleDownloadBundle = async (item: SavedBundleItem) => {
    if (downloadingId) return;
    setDownloadingId(item.id);
    setDownloadError(null);
    try {
      await downloadAndSaveBundle(item.id);
      setDownloadedIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });
    } catch (err) {
      setDownloadError({
        bundleId: item.id,
        message:
          err instanceof Error
            ? err.message
            : "Could not download all files for offline use.",
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadDocument = async (doc: UploadedDocumentSummary) => {
    if (downloadingId) return;
    const key = `doc:${doc.id}`;
    setDownloadingId(key);
    setDownloadError(null);
    try {
      const saveRes = await fetch("/api/bundles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemType: "lesson",
          sourceId: doc.id,
          title: doc.title,
        }),
      });
      const saveJson = (await saveRes.json().catch(() => ({}))) as {
        bundleId?: string;
        alreadySaved?: boolean;
        error?: { message?: string };
      };
      if (!saveRes.ok || !saveJson.bundleId) {
        throw new Error(
          saveJson.error?.message ?? "Could not save this document as an offline bundle."
        );
      }

      const bundleId = saveJson.bundleId;
      await downloadAndSaveBundle(bundleId);
      setDownloadedIds((prev) => {
        const next = new Set(prev);
        next.add(bundleId);
        return next;
      });

      if (!saveJson.alreadySaved) {
        await loadLibrary();
      }
    } catch (err) {
      setDownloadError({
        bundleId: key,
        message:
          err instanceof Error
            ? err.message
            : "Could not download all files for offline use.",
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of uploadedDocs) {
      if (d.subject?.trim()) set.add(d.subject.trim());
    }
    for (const b of bundles) {
      if (b.subject?.trim()) set.add(b.subject.trim());
    }
    return ["All Subjects", ...Array.from(set).sort()];
  }, [uploadedDocs, bundles]);

  const confirmDeleteDocument = async () => {
    if (!docToDelete) return;
    setDeletingDoc(true);
    try {
      const res = await fetch(`/api/documents/${docToDelete.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(json.error?.message ?? "Could not delete document.");
      }
      const deletedId = docToDelete.id;
      setUploadedDocs((prev) => prev.filter((d) => d.id !== deletedId));
      setBundles((prev) => prev.filter((b) => b.documentId !== deletedId));
      setDocToDelete(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not delete document."
      );
      setDocToDelete(null);
    } finally {
      setDeletingDoc(false);
    }
  };

  const confirmDeleteBundle = async () => {
    if (!bundleToDelete) return;
    setDeletingBundle(true);
    try {
      const res = await fetch(`/api/bundles/${bundleToDelete.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(json.error?.message ?? "Could not delete saved item.");
      }
      const deletedId = bundleToDelete.id;
      setBundles((prev) => {
        const next = prev.filter((b) => b.id !== deletedId);
        if (selectedId === deletedId) {
          setSelectedId(next[0]?.id ?? null);
        }
        return next;
      });
      setBundleToDelete(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not delete saved item."
      );
      setBundleToDelete(null);
    } finally {
      setDeletingBundle(false);
    }
  };

  const q = query.trim().toLowerCase();

  const filteredDocs = uploadedDocs.filter((doc) => {
    const matchesSubject =
      subject === "All Subjects" || doc.subject === subject;
    const matchesQuery =
      !q ||
      doc.title.toLowerCase().includes(q) ||
      doc.subject.toLowerCase().includes(q);
    return matchesSubject && matchesQuery;
  });

  const filteredBundles = useMemo(() => {
    const search = query.trim().toLowerCase();
    const matching = bundles.filter((item) => {
      const matchesTab = activeTab === "all" || item.itemType === activeTab;
      const matchesSubject =
        subject === "All Subjects" || item.subject === subject;
      const summary = getBundleSummary(item.itemType, item.content).toLowerCase();
      const matchesQuery =
        !search ||
        item.title.toLowerCase().includes(search) ||
        item.subject.toLowerCase().includes(search) ||
        summary.includes(search);
      return matchesTab && matchesSubject && matchesQuery;
    });

    const sorted = [...matching];
    sorted.sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title);
      const tA = new Date(a.createdAt).getTime() || 0;
      const tB = new Date(b.createdAt).getTime() || 0;
      return sortBy === "oldest" ? tA - tB : tB - tA;
    });
    return sorted;
  }, [bundles, activeTab, subject, query, sortBy]);

  const selected =
    filteredBundles.find((item) => item.id === selectedId) ??
    filteredBundles[0] ??
    null;

  const docSavedBundleCount = docToDelete
    ? bundles.filter((b) => b.documentId === docToDelete.id).length
    : 0;

  const handleClearFilters = () => {
    setActiveTab("all");
    setQuery("");
    setSubject("All Subjects");
    setSortBy("newest");
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {/* Header + search/filter/sort controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              {t("library.title")}
            </h1>
            <Badge variant="success">Live</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            {t("library.subtitle")}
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
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("library.searchPlaceholder")}
              aria-label={t("library.searchPlaceholder")}
              className="h-10 w-48 rounded-control border border-border-subtle bg-card pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
          </div>

          <select
            aria-label="Filter by subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            className="h-10 rounded-control border border-border-subtle bg-card px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
          >
            {subjectOptions.map((sub) => (
              <option key={sub} value={sub}>
                {sub === "All Subjects" ? t("library.allSubjects") : sub}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort saved items"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortOption)}
            className="h-10 rounded-control border border-border-subtle bg-card px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
          >
            <option value="newest">{t("library.sortNewest")}</option>
            <option value="oldest">{t("library.sortOldest")}</option>
            <option value="title">{t("library.sortTitle")}</option>
          </select>

          <div
            role="group"
            aria-label="View layout"
            className="inline-flex rounded-control border border-border-subtle bg-card p-0.5"
          >
            <button
              type="button"
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
              className={`flex h-8 w-8 items-center justify-center rounded-badge cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary ${
                viewMode === "grid"
                  ? "bg-surface-muted text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={`flex h-8 w-8 items-center justify-center rounded-badge cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary ${
                viewMode === "list"
                  ? "bg-surface-muted text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-error/30 bg-error-bg/40 p-4">
          <p role="alert" className="text-xs font-medium text-error">
            {errorMsg}
          </p>
          <Button
            variant="outline"
            onClick={() => void loadLibrary()}
            className="h-9 px-3 text-xs"
          >
            {t("common.retry")}
          </Button>
        </Card>
      )}

      {/* Saved Study Bundles */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-semibold text-ink">
            {t("library.savedItems")} ({filteredBundles.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="#learning-log"
              className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border-subtle bg-card px-3 text-xs font-medium text-ink hover:border-border-strong hover:bg-surface-muted"
            >
              <span>Learning Log</span>
            </a>
            <Link
              href="/offline"
              className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border-subtle bg-card px-3 text-xs font-medium text-ink hover:border-border-strong hover:bg-surface-muted"
            >
              <WifiOff className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span>{t("library.offlineSpace")}</span>
            </Link>
          </div>
        </div>

        {/* Category tabs */}
        <div
          role="tablist"
          aria-label="Saved item categories"
          className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2"
        >
          {TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            const tabLabel =
              tab.id === "all"
                ? t("library.tabAll")
                : tab.id === "lesson"
                  ? t("library.tabLesson")
                  : tab.id === "diagram"
                    ? t("library.tabDiagram")
                    : tab.id === "concept"
                      ? t("library.tabConcept")
                      : t("library.tabNote");
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-control px-3.5 py-2 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isSelected
                    ? "bg-highlight text-on-highlight"
                    : "text-ink-muted hover:bg-surface-muted hover:text-ink"
                }`}
              >
                {tabLabel}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-card border border-border-subtle bg-card"
              />
            ))}
          </div>
        ) : filteredBundles.length === 0 ? (
          <Card className="flex flex-col items-center gap-2.5 py-10 text-center">
            <BookOpen className="h-6 w-6 text-ink-muted" aria-hidden="true" />
            <p className="font-heading text-base font-semibold text-ink">
              {bundles.length === 0
                ? t("library.emptySavedTitle")
                : t("library.emptyFilterTitle")}
            </p>
            <p className="max-w-md text-xs text-ink-muted">
              {bundles.length === 0
                ? t("library.emptySavedText")
                : t("library.emptyFilterText")}
            </p>
            {bundles.length > 0 ? (
              <Button variant="outline" onClick={handleClearFilters}>
                {t("common.clearFilters")}
              </Button>
            ) : (
              <Link
                href="/dashboard"
                className="mt-1 inline-flex h-9 items-center rounded-control bg-primary px-4 text-xs font-medium text-white hover:bg-primary-hover"
              >
                {t("common.goToDashboard")}
              </Link>
            )}
          </Card>
        ) : (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
            <div
              className={
                viewMode === "grid"
                  ? "grid gap-4 md:grid-cols-2"
                  : "flex flex-col gap-3"
              }
            >
              {filteredBundles.map((item) => {
                const Icon = CATEGORY_ICON[item.itemType];
                const isSelected = selected?.id === item.id;
                const summary = getBundleSummary(item.itemType, item.content);
                return (
                  <Card
                    key={item.id}
                    className={`flex flex-col gap-3 p-4 transition-colors duration-150 ${
                      isSelected ? "border-primary" : ""
                    }`}
                  >
                    {viewMode === "grid" && item.previewImageUrl && (
                      <div className="overflow-hidden rounded-control border border-border-subtle bg-sidebar">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.previewImageUrl}
                          alt={item.title}
                          className="h-28 w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="primary">
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        <span>{CATEGORY_LABEL[item.itemType]}</span>
                      </Badge>
                      <span className="text-[11px] text-ink-muted">
                        {formatDate(item.createdAt)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <h3 className="font-heading text-sm font-semibold text-ink">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-ink-muted">{item.subject}</p>
                      {summary && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-ink-muted">
                          {summary}
                        </p>
                      )}
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className="text-xs font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer"
                        >
                          {t("common.preview")}
                        </button>
                        <Link
                          href={item.openHref}
                          className="text-xs font-medium text-ink-muted hover:text-ink hover:underline"
                        >
                          {t("common.open")}
                        </Link>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {downloadedIds.has(item.id) ? (
                          <>
                            <span className="inline-flex h-7 items-center gap-1 rounded-badge border border-success/40 bg-success-bg/60 px-2 text-[11px] font-medium text-success">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>{t("common.downloaded")}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveOfflineCopy(item.id)}
                              className="inline-flex h-7 items-center rounded-badge border border-border-subtle bg-surface px-2 text-[11px] font-medium text-ink-muted cursor-pointer hover:border-border-strong hover:text-ink"
                            >
                              {t("common.remove")}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={downloadingId !== null}
                            onClick={() => void handleDownloadBundle(item)}
                            className={`inline-flex h-7 items-center gap-1 rounded-badge border px-2 text-[11px] font-medium cursor-pointer disabled:opacity-55 ${
                              downloadError?.bundleId === item.id
                                ? "border-error/40 bg-error-bg/50 text-error hover:bg-error-bg"
                                : "border-border-subtle bg-surface text-ink hover:border-border-strong"
                            }`}
                          >
                            {downloadingId === item.id ? (
                              <span>{t("common.downloading")}</span>
                            ) : downloadError?.bundleId === item.id ? (
                              <>
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>{t("common.retry")}</span>
                              </>
                            ) : (
                              <>
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>{t("common.download")}</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove ${item.title} from library`}
                          onClick={() => setBundleToDelete(item)}
                          className="flex h-7 w-7 items-center justify-center rounded-badge text-ink-muted transition-colors cursor-pointer hover:bg-error-bg hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    {downloadError?.bundleId === item.id && (
                      <p role="alert" className="text-[11px] font-medium text-error">
                        {downloadError.message}
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>

            {selected && (
              <Card className="flex flex-col gap-4 p-5" aria-live="polite">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-primary">
                    {t("library.snapshotLabel")}
                  </span>
                  <Badge variant="primary">
                    {CATEGORY_LABEL[selected.itemType]}
                  </Badge>
                </div>

                {selected.previewImageUrl && (
                  <div className="overflow-hidden rounded-control border border-border-subtle bg-sidebar">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selected.previewImageUrl}
                      alt={selected.title}
                      className="max-h-48 w-full object-contain"
                    />
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-lg font-semibold text-ink">
                    {selected.title}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {selected.subject} · Saved {formatDate(selected.createdAt)}
                  </p>
                </div>

                {getBundleSummary(selected.itemType, selected.content) && (
                  <p className="text-xs leading-relaxed text-ink-muted">
                    {getBundleSummary(selected.itemType, selected.content)}
                  </p>
                )}

                {getPreviewHighlights(selected).length > 0 && (
                  <div className="rounded-control border border-border-subtle bg-surface p-3.5">
                    <h4 className="mb-1.5 text-xs font-semibold text-ink">
                      {t("library.highlights")}
                    </h4>
                    <ul className="list-disc space-y-1 pl-4 text-xs text-ink-muted">
                      {getPreviewHighlights(selected).map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.audioUrl && (
                  <AudioPlayer
                    src={selected.audioUrl}
                    label={`${selected.title} audio`}
                  />
                )}

                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <Link
                      href={selected.openHref}
                      className="inline-flex h-10 flex-1 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
                    >
                      {t("library.openWorkspace")}
                    </Link>
                    <Button
                      variant="icon"
                      aria-label={`Remove ${selected.title} from library`}
                      onClick={() => setBundleToDelete(selected)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                  {downloadedIds.has(selected.id) ? (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-control border border-success/40 bg-success-bg/60 px-3 text-xs font-medium text-success">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t("common.downloaded")}</span>
                      </span>
                      <Button
                        variant="outline"
                        onClick={() => void handleRemoveOfflineCopy(selected.id)}
                        className="h-9 px-3 text-xs"
                      >
                        {t("common.removeOffline")}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      loading={downloadingId === selected.id}
                      disabled={downloadingId !== null}
                      onClick={() => void handleDownloadBundle(selected)}
                      className={`h-9 w-full text-xs ${
                        downloadError?.bundleId === selected.id
                          ? "border-error/40 bg-error-bg/50 text-error hover:bg-error-bg"
                          : ""
                      }`}
                    >
                      {downloadingId !== selected.id && (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {downloadingId === selected.id
                          ? t("common.downloading")
                          : downloadError?.bundleId === selected.id
                            ? t("common.retryDownload")
                            : t("common.downloadForOffline")}
                      </span>
                    </Button>
                  )}
                  {downloadError?.bundleId === selected.id && (
                    <p role="alert" className="text-[11px] font-medium text-error">
                      {downloadError.message}
                    </p>
                  )}
                </div>
              </Card>
            )}
          </div>
        )}
      </section>

      {/* Uploaded Documents */}
      <section className="flex flex-col gap-3 border-t border-border-subtle pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-base font-semibold text-ink">
            {t("library.uploadedDocs")} ({filteredDocs.length})
          </h2>
          <Link
            href="/dashboard"
            className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
          >
            {t("common.uploadNewFile")}
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-card border border-border-subtle bg-card"
              />
            ))}
          </div>
        ) : filteredDocs.length === 0 ? (
          <Card className="flex flex-col items-center gap-2.5 py-8 text-center">
            <FileText className="h-6 w-6 text-ink-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">
              {uploadedDocs.length === 0
                ? t("library.emptyDocsTitle")
                : t("library.emptyDocsFilter")}
            </p>
            <p className="text-xs text-ink-muted">
              {t("library.emptyDocsText")}
            </p>
            <Link
              href="/dashboard"
              className="mt-1 inline-flex h-9 items-center rounded-control bg-primary px-4 text-xs font-medium text-white hover:bg-primary-hover"
            >
              {t("common.goToDashboard")}
            </Link>
          </Card>
        ) : (
          <div
            className={
              viewMode === "grid"
                ? "grid gap-4 md:grid-cols-3"
                : "flex flex-col gap-3"
            }
          >
            {filteredDocs.map((doc) => {
              const statusVariant =
                doc.status === "ready"
                  ? "success"
                  : doc.status === "failed"
                    ? "error"
                    : "warning";

              const docKey = `doc:${doc.id}`;
              const isDocDownloading = downloadingId === docKey;
              const isDocDownloaded = bundles.some(
                (b) =>
                  b.itemType === "lesson" &&
                  b.documentId === doc.id &&
                  downloadedIds.has(b.id)
              );

              return (
                <Card key={doc.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={statusVariant}>{doc.status}</Badge>
                    <span className="text-[11px] text-ink-muted">
                      {formatDate(doc.createdAt)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <h3 className="font-heading text-sm font-semibold text-ink">
                      {doc.title}
                    </h3>
                    <p className="text-xs text-ink-muted">
                      {doc.subject} · {doc.pageCount}{" "}
                      {doc.pageCount === 1 ? "page" : "pages"}
                    </p>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                    <Link
                      href={`/studio/${doc.id}`}
                      className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
                    >
                      {t("library.openInStudio")}
                    </Link>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={downloadingId !== null || doc.status !== "ready"}
                        onClick={() => void handleDownloadDocument(doc)}
                        className={`inline-flex h-7 items-center gap-1 rounded-badge border px-2 text-[11px] font-medium cursor-pointer disabled:opacity-55 ${
                          isDocDownloaded
                            ? "border-success/40 bg-success-bg/60 text-success"
                            : "border-border-subtle bg-surface text-ink hover:border-border-strong"
                        }`}
                      >
                        {isDocDownloaded ? (
                          <>
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>{t("common.downloaded")}</span>
                          </>
                        ) : isDocDownloading ? (
                          <span>{t("common.downloading")}</span>
                        ) : (
                          <>
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>{t("common.download")}</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${doc.title}`}
                        onClick={() => setDocToDelete(doc)}
                        className="flex h-7 w-7 items-center justify-center rounded-badge text-ink-muted transition-colors cursor-pointer hover:bg-error-bg hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {downloadError?.bundleId === docKey && (
                    <p role="alert" className="text-[11px] font-medium text-error">
                      {downloadError.message}
                    </p>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Previously saved Stage 15A YouTube summaries (read-only compatibility) */}
      {legacyVideos.length > 0 && (
        <section className="flex flex-col gap-3 border-t border-border-subtle pt-5">
          <div className="flex items-center gap-2">
            <PlaySquare className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="font-heading text-base font-semibold text-ink">
              Previously Saved Videos ({legacyVideos.length})
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {legacyVideos.map((video) => (
              <Card key={video.id} className="flex flex-col gap-2.5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="primary">YouTube</Badge>
                  <span className="text-[11px] text-ink-muted">
                    {formatDate(video.createdAt)}
                  </span>
                </div>
                <h3 className="font-heading text-sm font-semibold text-ink">
                  {video.title}
                </h3>
                <p className="text-xs text-ink-muted">
                  {video.sections.length} sections · {video.language.toUpperCase()}
                </p>
                <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveLegacyVideo(video)}
                    className="font-medium text-primary hover:underline cursor-pointer"
                  >
                    Open summary
                  </button>
                  <a
                    href={video.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-ink-muted hover:text-ink"
                  >
                    <span>YouTube</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Legacy saved video preview modal */}
      <Modal
        open={Boolean(activeLegacyVideo)}
        onClose={() => setActiveLegacyVideo(null)}
        title={activeLegacyVideo?.title ?? "Saved Video"}
        description={activeLegacyVideo?.disclaimer}
        footer={
          <Button variant="outline" onClick={() => setActiveLegacyVideo(null)}>
            Close
          </Button>
        }
      >
        {activeLegacyVideo && (
          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1 text-xs">
            <ul className="space-y-2">
              {activeLegacyVideo.sections.map((sec, idx) => (
                <li
                  key={idx}
                  className="rounded-control border border-border-subtle bg-surface p-3"
                >
                  <a
                    href={`${activeLegacyVideo.canonicalUrl}&t=${timestampToSeconds(sec.timestamp)}s`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mr-2 rounded-badge bg-highlight px-1.5 py-0.5 font-mono font-semibold text-on-highlight hover:underline"
                  >
                    {sec.timestamp}
                  </a>
                  <span className="font-semibold text-ink">{sec.heading}</span>
                  <p className="mt-1 text-ink-muted">{sec.summary}</p>
                </li>
              ))}
            </ul>
            {activeLegacyVideo.keyPoints.length > 0 && (
              <ul className="list-disc space-y-1 pl-4 text-ink-muted">
                {activeLegacyVideo.keyPoints.map((kp, idx) => (
                  <li key={idx}>{kp}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>

      {/* Editable Quick Notes (reuses study_bundles with item_type='note') */}
      <QuickNotesPanel
        notes={bundles.filter((b) => b.itemType === "note")}
        onRefresh={loadLibrary}
      />

      {/* Audio Bookmarks saved from the floating bottom audio dock */}
      <AudioBookmarksPanel />

      {/* Learning Log Calendar (monthly IST view) */}
      <LearningLogCalendar />

      {/* Delete Saved Bundle Confirmation Modal */}
      <Modal
        open={Boolean(bundleToDelete)}
        onClose={() => setBundleToDelete(null)}
        title={t("library.removeSavedTitle")}
        description={t("library.removeSavedDesc")}
        footer={
          <>
            <Button
              variant="outline"
              autoFocus
              disabled={deletingBundle}
              onClick={() => setBundleToDelete(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              loading={deletingBundle}
              onClick={() => void confirmDeleteBundle()}
              className="bg-error hover:bg-error/90"
            >
              {t("common.remove")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          <strong className="font-semibold text-ink">
            {bundleToDelete?.title}
          </strong>
        </p>
      </Modal>

      {/* Delete Document Confirmation Modal */}
      <Modal
        open={Boolean(docToDelete)}
        onClose={() => setDocToDelete(null)}
        title={t("library.deleteDocTitle")}
        description={
          docSavedBundleCount > 0
            ? `${t("library.deleteDocDescFallback")} (${docSavedBundleCount})`
            : t("library.deleteDocDescFallback")
        }
        footer={
          <>
            <Button
              variant="outline"
              autoFocus
              disabled={deletingDoc}
              onClick={() => setDocToDelete(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              loading={deletingDoc}
              onClick={() => void confirmDeleteDocument()}
              className="bg-error hover:bg-error/90"
            >
              {t("common.delete")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          <strong className="font-semibold text-ink">
            {docToDelete?.title}
          </strong>
        </p>
      </Modal>
    </div>
  );
}
