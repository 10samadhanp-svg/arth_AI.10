"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, ExternalLink, PlaySquare, Sparkles } from "lucide-react";
import { Badge, Button, Card, Select, TextField } from "@/components/ui";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/ai/schemas";
import { timestampToSeconds } from "@/lib/video/youtube";

interface VideoSection {
  timestamp: string;
  heading: string;
  summary: string;
}

interface VideoLesson {
  videoId: string;
  canonicalUrl: string;
  title: string;
  language: string;
  sections: VideoSection[];
  keyPoints: string[];
  disclaimer: string;
  cached?: boolean;
  savedToDb?: boolean;
}

const LANGUAGE_OPTIONS = SUPPORTED_LANGUAGES.map((code) => ({
  value: code,
  label: LANGUAGE_LABELS[code].native,
}));

export function VideoView() {
  const [url, setUrl] = useState("");
  const [language, setLanguage] = useState<SupportedLanguage>("en");
  const [analyzing, setAnalyzing] = useState(false);
  const [active, setActive] = useState<VideoLesson | null>(null);
  const [savedVideos, setSavedVideos] = useState<VideoLesson[]>([]);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch("/api/video/analyze")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          videos?: VideoLesson[];
          storageAvailable?: boolean;
        };
      })
      .then((json) => {
        if (!mounted || !json) return;
        setSavedVideos(json.videos ?? []);
        setStorageAvailable(json.storageAvailable !== false);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);
    setAnalyzing(true);
    try {
      const res = await fetch("/api/video/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), language }),
      });
      const json = (await res.json().catch(() => ({}))) as VideoLesson & {
        error?: { message?: string };
      };
      if (!res.ok || !json.videoId) {
        setErrorMsg(
          json.error?.message ?? "Could not analyze this YouTube link."
        );
        return;
      }
      setActive(json);
      if (json.savedToDb && !json.cached) {
        setSavedVideos((prev) => [
          json,
          ...prev.filter(
            (v) => !(v.videoId === json.videoId && v.language === json.language)
          ),
        ]);
      }
    } catch {
      setErrorMsg("Network error. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary text-white"
              aria-hidden="true"
            >
              <PlaySquare className="h-4 w-4" />
            </span>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              YouTube Video Learning
            </h1>
            <Badge variant="warning">Preview · Stage 15A</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            Paste a public YouTube lecture link to get timestamped sections and
            key points. Private links and playlists are rejected.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid gap-3 md:grid-cols-[minmax(0,1fr)_200px_auto] md:items-end"
        >
          <TextField
            label="Public YouTube URL"
            type="url"
            required
            placeholder="https://www.youtube.com/watch?v=..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <Select
            label="Summary language"
            options={LANGUAGE_OPTIONS}
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
          />
          <Button type="submit" variant="primary" loading={analyzing}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{analyzing ? "Analyzing..." : "Summarize"}</span>
          </Button>
        </form>

        <p className="text-[11px] text-ink-muted">
          Limit: 5 videos/day · Public videos only · AI summaries may miss
          points; always verify against the original video. (Video file uploads
          from Stage 15B are intentionally deferred until 15A is live-tested.)
        </p>

        {!storageAvailable && (
          <p className="rounded-control border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs text-warning">
            Run migration <code>006_stage15_video_lessons.sql</code> in Supabase
            to save analyzed video summaries across reloads.
          </p>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-control border border-error/30 bg-error-bg px-3.5 py-2.5 text-xs font-medium text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}
      </Card>

      {active && (
        <Card className="flex flex-col gap-5 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-heading text-xl font-semibold text-ink">
                {active.title}
              </h2>
              <a
                href={active.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>Watch on YouTube</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
            {active.cached && <Badge variant="neutral">Cached</Badge>}
          </div>

          <p className="rounded-control border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs text-warning">
            {active.disclaimer}
          </p>

          <div className="flex flex-col gap-2">
            <h3 className="font-heading text-sm font-semibold text-ink">
              Timestamped Sections
            </h3>
            <ul className="space-y-2">
              {active.sections.map((section, idx) => {
                const secs = timestampToSeconds(section.timestamp);
                const jumpUrl = `${active.canonicalUrl}&t=${secs}s`;
                return (
                  <li
                    key={idx}
                    className="flex flex-col gap-1 rounded-control border border-border-subtle bg-surface p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={jumpUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-badge bg-highlight px-2 py-0.5 font-mono text-xs font-semibold text-on-highlight hover:underline"
                      >
                        {section.timestamp}
                      </a>
                      <span className="font-heading text-sm font-semibold text-ink">
                        {section.heading}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-muted">
                      {section.summary}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="font-heading text-sm font-semibold text-ink">
              Key Points
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-ink-muted">
              {active.keyPoints.map((pt, idx) => (
                <li key={idx}>{pt}</li>
              ))}
            </ul>
          </div>
        </Card>
      )}

      {savedVideos.length > 0 && (
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-heading text-sm font-semibold text-ink">
            Saved Video Summaries
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {savedVideos.map((v) => (
              <button
                key={`${v.videoId}-${v.language}`}
                type="button"
                onClick={() => setActive(v)}
                className="flex flex-col gap-0.5 rounded-control border border-border-subtle bg-surface p-3 text-left transition-colors cursor-pointer hover:border-primary"
              >
                <span className="font-medium text-xs text-ink">{v.title}</span>
                <span className="text-[11px] text-ink-muted">
                  {v.sections.length} sections · {v.language.toUpperCase()}
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
