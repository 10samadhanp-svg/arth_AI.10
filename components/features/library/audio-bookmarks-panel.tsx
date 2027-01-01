"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, ExternalLink, Trash2 } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { formatPlaybackTime } from "@/lib/audio/timing";

interface AudioBookmarkItem {
  id: string;
  documentId: string | null;
  targetType: string;
  targetId: string;
  positionSeconds: number;
  excerptText: string;
  pageNumber: number | null;
  diagramComponentId: string | null;
  createdAt: string;
}

function getBookmarkHref(item: AudioBookmarkItem): string {
  if (item.targetType === "diagram") {
    return `/explorer/${encodeURIComponent(item.targetId)}`;
  }
  if (item.documentId) {
    return `/studio/${encodeURIComponent(item.documentId)}`;
  }
  return "/library";
}

export function AudioBookmarksPanel() {
  const [bookmarks, setBookmarks] = useState<AudioBookmarkItem[]>([]);
  const [tableAvailable, setTableAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/audio/bookmarks")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          bookmarks?: AudioBookmarkItem[];
          tableAvailable?: boolean;
        };
      })
      .then((json) => {
        if (!active || !json) return;
        setBookmarks(json.bookmarks ?? []);
        setTableAvailable(json.tableAvailable !== false);
      })
      .catch(() => {
        if (active) setErrorMsg("Could not load audio bookmarks.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/audio/bookmarks?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setErrorMsg("Could not delete bookmark.");
        return;
      }
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
    } catch {
      setErrorMsg("Network error while deleting bookmark.");
    }
  };

  if (loading) return null;

  return (
    <section id="audio-bookmarks" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Bookmark className="h-4 w-4 text-primary" aria-hidden="true" />
        <h2 className="font-heading text-base font-semibold text-ink">
          Audio Bookmarks ({bookmarks.length})
        </h2>
      </div>

      {!tableAvailable ? (
        <Card className="border-warning/30 bg-warning-bg/50 p-4 text-xs text-warning">
          Run migration{" "}
          <code className="font-mono font-semibold">
            011_stage1_sync_and_preferences.sql
          </code>{" "}
          in Supabase SQL Editor to store audio bookmarks saved from the floating audio dock.
        </Card>
      ) : errorMsg ? (
        <p role="alert" className="text-xs font-medium text-error">
          {errorMsg}
        </p>
      ) : bookmarks.length === 0 ? (
        <Card className="p-5 text-xs text-ink-muted">
          No audio bookmarks saved yet. While listening in the floating bottom dock,
          click <strong>Bookmark</strong> to save your exact spot.
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {bookmarks.map((item) => (
            <Card key={item.id} className="flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Badge variant="primary" className="font-mono">
                    {formatPlaybackTime(item.positionSeconds)}
                  </Badge>
                  <Badge variant="neutral" className="capitalize">
                    {item.targetType}
                  </Badge>
                  {item.pageNumber ? (
                    <Badge variant="neutral">P.{item.pageNumber}</Badge>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label="Delete audio bookmark"
                  className="text-ink-muted cursor-pointer hover:text-error"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="line-clamp-3 text-xs leading-relaxed text-ink-muted">
                {item.excerptText || "Saved audio timestamp."}
              </p>
              <Link
                href={getBookmarkHref(item)}
                className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>Open source</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
