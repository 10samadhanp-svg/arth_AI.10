"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";

export interface QuickNoteItem {
  id: string;
  title: string;
  subject: string;
  content: Record<string, unknown> | null;
  createdAt: string;
}

export interface QuickNotesPanelProps {
  notes: QuickNoteItem[];
  onRefresh: () => Promise<void> | void;
}

function getNoteText(content: Record<string, unknown> | null): string {
  if (!content) return "";
  if (typeof content.note === "string" && content.note.trim()) return content.note;
  if (typeof content.legacySummary === "string" && content.legacySummary.trim()) {
    return content.legacySummary;
  }
  const fromDoc = content.fromDocument as { explanation?: unknown } | null | undefined;
  if (fromDoc && typeof fromDoc.explanation === "string") return fromDoc.explanation;
  return "";
}

export function QuickNotesPanel({ notes, onRefresh }: QuickNotesPanelProps) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [subject, setSubject] = useState("Quick Notes");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => {
      const text = getNoteText(n.content).toLowerCase();
      return (
        n.title.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        text.includes(q)
      );
    });
  }, [notes, search]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !body.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/bundles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemType: "note",
          mode: "quick",
          title: title.trim(),
          body: body.trim(),
          subject: subject.trim() || "Quick Notes",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? "Could not create note.");
        return;
      }
      setTitle("");
      setBody("");
      setCreating(false);
      await onRefresh();
    } catch {
      setErrorMsg("Network error while saving note.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editTitle.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/bundles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle.trim(),
          body: editBody.trim(),
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        setErrorMsg(json.error?.message ?? "Could not update note.");
        return;
      }
      setEditingId(null);
      await onRefresh();
    } catch {
      setErrorMsg("Network error while updating note.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/bundles/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setErrorMsg("Could not delete note.");
        return;
      }
      await onRefresh();
    } catch {
      setErrorMsg("Network error while deleting note.");
    }
  };

  return (
    <section id="quick-notes" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="font-heading text-base font-semibold text-ink">
            Quick Notes ({notes.length})
          </h2>
          <Badge variant="neutral">Editable</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute inset-y-0 left-2.5 my-auto h-3.5 w-3.5 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              aria-label="Search quick notes"
              className="h-9 w-44 rounded-control border border-border-subtle bg-card pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
          </div>
          <Button
            variant="primary"
            onClick={() => setCreating((v) => !v)}
            className="h-9 px-3 text-xs"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{creating ? "Cancel" : "New note"}</span>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <p role="alert" className="text-xs font-medium text-error">
          {errorMsg}
        </p>
      )}

      {creating && (
        <Card className="p-4">
          <form onSubmit={handleCreate} className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Note title (e.g. ALU flags summary)"
                className="h-10 rounded-control border border-border-subtle bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
              />
              <input
                type="text"
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject / tag"
                className="h-10 rounded-control border border-border-subtle bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
              />
            </div>
            <textarea
              required
              rows={3}
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write formulas, definitions, exam reminders, or key takeaways..."
              className="rounded-control border border-border-subtle bg-surface p-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreating(false)}
                className="h-9 px-3 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={saving}
                className="h-9 px-4 text-xs"
              >
                Save note
              </Button>
            </div>
          </form>
        </Card>
      )}

      {filtered.length === 0 ? (
        <Card className="p-6 text-center text-xs text-ink-muted">
          {notes.length === 0
            ? "No Quick Notes yet. Click New note to jot down definitions, formulas, or exam reminders."
            : `No notes match "${search}".`}
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const isEditing = editingId === item.id;
            const noteText = getNoteText(item.content);
            return (
              <Card key={item.id} className="flex flex-col gap-2.5 p-4">
                {isEditing ? (
                  <>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="h-9 rounded-control border border-border-subtle bg-surface px-2.5 text-sm font-medium text-ink"
                    />
                    <textarea
                      rows={3}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="rounded-control border border-border-subtle bg-surface p-2.5 text-xs text-ink"
                    />
                    <div className="flex justify-end gap-1.5">
                      <Button
                        variant="outline"
                        onClick={() => setEditingId(null)}
                        className="h-8 px-2.5 text-xs"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="primary"
                        loading={saving}
                        onClick={() => void handleSaveEdit(item.id)}
                        className="h-8 px-2.5 text-xs"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Save</span>
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-heading text-sm font-semibold text-ink">
                        {item.title}
                      </h3>
                      <Badge variant="neutral">{item.subject}</Badge>
                    </div>
                    <p className="line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">
                      {noteText || "(Empty note)"}
                    </p>
                    <div className="mt-auto flex items-center justify-end gap-1.5 border-t border-border-subtle pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setEditTitle(item.title);
                          setEditBody(noteText);
                        }}
                        aria-label={`Edit ${item.title}`}
                        className="inline-flex h-7 items-center gap-1 rounded-badge px-2 text-[11px] font-medium text-ink-muted cursor-pointer hover:bg-surface-muted hover:text-ink"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="inline-flex h-7 items-center gap-1 rounded-badge px-2 text-[11px] font-medium text-ink-muted cursor-pointer hover:bg-error-bg hover:text-error"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
