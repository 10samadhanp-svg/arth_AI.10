"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  FileText,
  GitFork,
  LayoutGrid,
  List,
  Network,
  Search,
  StickyNote,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, Modal } from "@/components/ui";
import {
  LIBRARY_RESOURCES,
  type LibraryCategory,
  type LibraryResource,
} from "@/lib/demo-data";

type TabFilter = "all" | LibraryCategory;

interface UploadedDocumentSummary {
  id: string;
  title: string;
  subject: string;
  status: string;
  pageCount: number;
  createdAt: string;
}

const TABS: Array<{ id: TabFilter; label: string }> = [
  { id: "all", label: "All Resources" },
  { id: "lesson", label: "Lessons" },
  { id: "diagram", label: "Diagrams" },
  { id: "concept", label: "Concept Bridges" },
  { id: "note", label: "Saved Notes" },
];

const CATEGORY_LABEL: Record<LibraryCategory, string> = {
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

const SUBJECTS = [
  "All Subjects",
  "Computer Organization",
  "Digital Logic & COA",
  "Operating Systems",
];

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function LibraryView() {
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDocumentSummary[]>([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [docToDelete, setDocToDelete] = useState<UploadedDocumentSummary | null>(
    null
  );
  const [deletingDoc, setDeletingDoc] = useState(false);

  const [items, setItems] = useState<LibraryResource[]>(LIBRARY_RESOURCES);
  const [activeTab, setActiveTab] = useState<TabFilter>("all");
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("All Subjects");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedId, setSelectedId] = useState<string>(LIBRARY_RESOURCES[0].id);

  const loadDocuments = useCallback(async () => {
    setDocsLoading(true);
    setDocsError(null);
    try {
      const res = await fetch("/api/documents");
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(json.error?.message ?? "Could not load uploaded documents.");
      }
      const data = (await res.json()) as {
        documents?: UploadedDocumentSummary[];
      };
      setUploadedDocs(data.documents ?? []);
    } catch (err) {
      setDocsError(
        err instanceof Error ? err.message : "Could not load uploaded documents."
      );
    } finally {
      setDocsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/documents")
      .then(async (res) => {
        if (!res.ok) {
          const json = (await res.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          throw new Error(
            json.error?.message ?? "Could not load uploaded documents."
          );
        }
        return (await res.json()) as {
          documents?: UploadedDocumentSummary[];
        };
      })
      .then((data) => {
        if (active) setUploadedDocs(data.documents ?? []);
      })
      .catch((err: unknown) => {
        if (active) {
          setDocsError(
            err instanceof Error
              ? err.message
              : "Could not load uploaded documents."
          );
        }
      })
      .finally(() => {
        if (active) setDocsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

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
      setUploadedDocs((prev) => prev.filter((d) => d.id !== docToDelete.id));
      setDocToDelete(null);
    } catch (err) {
      setDocsError(
        err instanceof Error ? err.message : "Could not delete document."
      );
      setDocToDelete(null);
    } finally {
      setDeletingDoc(false);
    }
  };

  const filteredDocs = uploadedDocs.filter((doc) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.subject.toLowerCase().includes(q)
    );
  });

  const filtered = items.filter((item) => {
    const matchesTab = activeTab === "all" || item.category === activeTab;
    const matchesSubject =
      subject === "All Subjects" || item.subject === subject;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.subject.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q);
    return matchesTab && matchesSubject && matchesQuery;
  });

  const selected =
    filtered.find((item) => item.id === selectedId) ??
    items.find((item) => item.id === selectedId) ??
    filtered[0] ??
    null;

  const recentItems = filtered.filter((item) => item.recent);
  const savedItems = filtered.filter((item) => !item.recent);

  const handleDelete = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearFilters = () => {
    setActiveTab("all");
    setQuery("");
    setSubject("All Subjects");
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {/* Header + search/filter controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              My Library
            </h1>
          </div>
          <p className="text-sm text-ink-muted">
            Your uploaded study documents and demo resources.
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
              placeholder="Search resources..."
              aria-label="Search library resources"
              className="h-10 w-56 rounded-control border border-border-subtle bg-card pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
          </div>

          <select
            aria-label="Filter by subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            className="h-10 rounded-control border border-border-subtle bg-card px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
          >
            {SUBJECTS.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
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

      {/* Real Uploaded Documents */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-heading text-base font-semibold text-ink">
              My Uploaded Documents
            </h2>
            <Badge variant="success">Live</Badge>
          </div>
          <Link
            href="/dashboard"
            className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
          >
            Upload new file
          </Link>
        </div>

        {docsLoading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-card border border-border-subtle bg-card"
              />
            ))}
          </div>
        ) : docsError ? (
          <Card className="flex flex-wrap items-center justify-between gap-3 border-error/30 bg-error-bg/40 p-4">
            <p className="text-xs text-error">{docsError}</p>
            <Button
              variant="outline"
              onClick={() => void loadDocuments()}
              className="h-9 px-3 text-xs"
            >
              Retry
            </Button>
          </Card>
        ) : filteredDocs.length === 0 ? (
          <Card className="flex flex-col items-center gap-2.5 py-8 text-center">
            <FileText className="h-6 w-6 text-ink-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">
              No uploaded documents yet
            </p>
            <p className="text-xs text-ink-muted">
              Upload a PDF, JPG, or PNG on the Dashboard to inspect it in Visual
              Studio.
            </p>
            <Link
              href="/dashboard"
              className="mt-1 inline-flex h-9 items-center rounded-control bg-primary px-4 text-xs font-medium text-white hover:bg-primary-hover"
            >
              Go to Dashboard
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
                  <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-3">
                    <Link
                      href={`/studio/${doc.id}`}
                      className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
                    >
                      Open in Studio
                    </Link>
                    <button
                      type="button"
                      aria-label={`Delete ${doc.title}`}
                      onClick={() => setDocToDelete(doc)}
                      className="flex h-7 w-7 items-center justify-center rounded-badge text-ink-muted transition-colors cursor-pointer hover:bg-error-bg hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Demo library section */}
      <div className="flex flex-col gap-4 border-t border-border-subtle pt-5">
        <div className="flex items-center gap-2.5">
          <h2 className="font-heading text-base font-semibold text-ink">
            Sample Library
          </h2>
          <Badge variant="warning">Demo data</Badge>
        </div>

        {/* Category tabs */}
        <div
          role="tablist"
          aria-label="Resource categories"
          className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-2"
        >
          {TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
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
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Split content + preview */}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
          <div className="flex flex-col gap-6">
            {filtered.length === 0 ? (
              <Card className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="font-heading text-base font-semibold text-ink">
                  No demo resources match your filters
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={handleClearFilters}>
                    Clear filters
                  </Button>
                  {items.length < LIBRARY_RESOURCES.length && (
                    <Button
                      variant="primary"
                      onClick={() => {
                        setItems(LIBRARY_RESOURCES);
                        setSelectedId(LIBRARY_RESOURCES[0].id);
                        handleClearFilters();
                      }}
                    >
                      Restore demo items
                    </Button>
                  )}
                </div>
              </Card>
            ) : (
              <>
                {recentItems.length > 0 && (
                  <section className="flex flex-col gap-3">
                    <h3 className="font-heading text-sm font-semibold text-ink">
                      Recently Accessed
                    </h3>
                    <div
                      className={
                        viewMode === "grid"
                          ? "grid gap-4 md:grid-cols-2"
                          : "flex flex-col gap-3"
                      }
                    >
                      {recentItems.map((item) => {
                        const isSelected = selected?.id === item.id;
                        return (
                          <Card
                            key={item.id}
                            className={`flex flex-col gap-3 p-4 transition-colors duration-150 ${
                              isSelected ? "border-primary" : ""
                            }`}
                          >
                            {viewMode === "grid" && (
                              <div className="flex h-24 items-center justify-center rounded-control border border-navy-border bg-sidebar px-4">
                                <span className="rounded-badge border border-navy-border bg-navy-surface px-3 py-1.5 font-mono text-xs text-on-sidebar">
                                  {item.previewCode ?? item.subject}
                                </span>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2">
                              <Badge variant="primary">
                                {CATEGORY_LABEL[item.category]}
                              </Badge>
                              <span className="text-[11px] text-ink-muted">
                                {item.date}
                              </span>
                            </div>

                            <div className="flex flex-col gap-0.5">
                              <h4 className="font-heading text-sm font-semibold text-ink">
                                {item.title}
                              </h4>
                              <p className="text-xs text-ink-muted">
                                {item.subject}
                              </p>
                            </div>

                            <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-3">
                              <button
                                type="button"
                                onClick={() => setSelectedId(item.id)}
                                className="text-xs font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer"
                              >
                                Preview
                              </button>
                              <Link
                                href={item.href}
                                className="text-xs font-medium text-ink-muted hover:text-ink hover:underline"
                              >
                                {item.openLabel}
                              </Link>
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </section>
                )}

                {savedItems.length > 0 && (
                  <section className="flex flex-col gap-3">
                    <h3 className="font-heading text-sm font-semibold text-ink">
                      Saved Resources
                    </h3>
                    <div
                      className={
                        viewMode === "grid"
                          ? "grid gap-4 md:grid-cols-3"
                          : "flex flex-col gap-3"
                      }
                    >
                      {savedItems.map((item) => {
                        const Icon = CATEGORY_ICON[item.category];
                        const isSelected = selected?.id === item.id;
                        return (
                          <Card
                            key={item.id}
                            className={`flex flex-col gap-3 p-4 transition-colors duration-150 ${
                              isSelected ? "border-primary" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge variant="primary">
                                {CATEGORY_LABEL[item.category]}
                              </Badge>
                              <Icon
                                className="h-4 w-4 text-ink-muted"
                                aria-hidden="true"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <h4 className="font-heading text-sm font-semibold text-ink">
                                {item.title}
                              </h4>
                              <p className="text-[11px] text-ink-muted">
                                {item.subject} · {item.date}
                              </p>
                            </div>

                            <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-3">
                              <button
                                type="button"
                                onClick={() => setSelectedId(item.id)}
                                className="text-xs font-medium text-primary hover:text-primary-hover hover:underline cursor-pointer"
                              >
                                Preview
                              </button>
                              <Link
                                href={item.href}
                                className="text-xs font-medium text-ink-muted hover:text-ink hover:underline"
                              >
                                {item.openLabel}
                              </Link>
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>

          {selected && (
            <Card className="flex flex-col gap-4 p-5" aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-primary">
                  Resource Preview
                </span>
                <Badge variant="primary">
                  {CATEGORY_LABEL[selected.category]}
                </Badge>
              </div>

              <div className="flex flex-col gap-1">
                <h3 className="font-heading text-lg font-semibold text-ink">
                  {selected.title}
                </h3>
                <p className="text-xs text-ink-muted">
                  {selected.subject} · Saved {selected.date}
                </p>
              </div>

              <p className="text-xs leading-relaxed text-ink-muted">
                {selected.description}
              </p>

              <div className="rounded-control border border-border-subtle bg-surface p-3.5">
                <h4 className="mb-1.5 text-xs font-semibold text-ink">
                  Key Takeaways Saved
                </h4>
                <ul className="list-disc space-y-1 pl-4 text-xs text-ink-muted">
                  {selected.takeaways.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={selected.href}
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
                >
                  Open Full Workspace
                </Link>
                <Button
                  variant="icon"
                  aria-label={`Remove ${selected.title} from demo library`}
                  onClick={() => handleDelete(selected.id)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(docToDelete)}
        onClose={() => setDocToDelete(null)}
        title="Delete document?"
        description="This permanently deletes the uploaded file and all extracted pages."
        footer={
          <>
            <Button
              variant="outline"
              autoFocus
              disabled={deletingDoc}
              onClick={() => setDocToDelete(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={deletingDoc}
              onClick={() => void confirmDeleteDocument()}
              className="bg-error hover:bg-error/90"
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Remove{" "}
          <strong className="font-semibold text-ink">
            {docToDelete?.title}
          </strong>{" "}
          from your library?
        </p>
      </Modal>
    </div>
  );
}
