"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Hand,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Square,
  X,
} from "lucide-react";
import {
  PLAYBACK_SPEEDS,
  useLearningSync,
} from "@/components/learning/learning-sync-provider";
import {
  buildStaticWaveformHeights,
  formatPlaybackTime,
} from "@/lib/audio/timing";
import { LANGUAGE_LABELS } from "@/lib/ai/schemas";

const WAVEFORM_BARS = 44;

export function FloatingAudioDock() {
  const {
    track,
    sentences,
    spans,
    timingMode,
    activeSentenceIndex,
    activeSentenceText,
    isPlaying,
    isInterrupted,
    resumePosition,
    currentTime,
    duration,
    playbackRate,
    autoplayBlocked,
    audioError,
    dockExpanded,
    transcriptOpen,
    micState,
    micSeconds,
    micTranscript,
    micError,
    bookmarkSaving,
    bookmarkNotice,
    play,
    togglePlay,
    seek,
    skipBy,
    seekToSentence,
    setPlaybackRate,
    interrupt,
    resumeAfterInterrupt,
    dismissDock,
    setDockExpanded,
    toggleTranscript,
    startMic,
    clearMicTranscript,
    addBookmark,
  } = useLearningSync();

  const activeRowRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (transcriptOpen && activeRowRef.current) {
      activeRowRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeSentenceIndex, transcriptOpen]);

  const barHeights = useMemo(
    () => buildStaticWaveformHeights(WAVEFORM_BARS, track?.id ?? "arthai"),
    [track?.id]
  );

  // Stay completely unobtrusive when no narration or mic interaction is active.
  if (!track && micState === "inactive" && !micTranscript && !micError) {
    return null;
  }

  const progressRatio =
    duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  const langLabel = track
    ? LANGUAGE_LABELS[track.language]?.name ?? track.language.toUpperCase()
    : "";

  const tutorFollowUpHref = (() => {
    const params = new URLSearchParams();
    if (track?.documentId) params.set("documentId", track.documentId);
    if (track?.diagramId) params.set("diagramId", track.diagramId);
    if (track?.diagramComponentId) {
      params.set("componentId", track.diagramComponentId);
    }
    if (micTranscript) params.set("q", micTranscript);
    const qs = params.toString();
    return qs ? `/tutor?${qs}` : "/tutor";
  })();

  // Compact collapsed bar when user minimizes the dock while keeping audio loaded.
  if (!dockExpanded && track) {
    return (
      <div
        role="region"
        aria-label="Audio learning dock"
        className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-navy-border bg-sidebar/95 px-3 py-1.5 text-on-sidebar shadow-float backdrop-blur-sm"
      >
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? "Pause narration" : "Play narration"}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white cursor-pointer hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setDockExpanded(true)}
          className="flex max-w-[200px] items-center gap-2 truncate px-1 text-xs font-medium text-on-sidebar cursor-pointer hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <span className="truncate">{track.title}</span>
          <span className="shrink-0 font-mono text-[10px] text-sidebar-muted tabular-nums">
            {formatPlaybackTime(currentTime)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setDockExpanded(true)}
          aria-label="Expand audio dock"
          className="flex h-7 w-7 items-center justify-center rounded-full text-sidebar-muted cursor-pointer hover:bg-navy-surface hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Audio learning dock"
      className="fixed bottom-4 left-1/2 z-40 w-[min(94vw,760px)] -translate-x-1/2 rounded-card border border-navy-border bg-sidebar/95 px-4 py-3 text-on-sidebar shadow-float backdrop-blur-sm"
    >
      {/* Collapsible synchronized transcript */}
      {transcriptOpen && track && (
        <div className="mb-3 max-h-48 overflow-y-auto rounded-control bg-navy-surface/80 p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-sidebar-muted">
              Transcript · {langLabel}
            </span>
            <span className="text-[10px] text-sidebar-muted">
              {timingMode === "provider"
                ? "Provider-aligned timing"
                : "Estimated sentence timing (click to seek)"}
            </span>
          </div>
          {sentences.length === 0 ? (
            <p className="px-1 text-xs text-sidebar-muted">
              No transcript text available for this audio clip.
            </p>
          ) : (
            <ul className="space-y-1">
              {sentences.map((sentence, idx) => {
                const isActive = idx === activeSentenceIndex;
                const span = spans[idx];
                return (
                  <li key={`${track.id}-s-${idx}`}>
                    <button
                      ref={isActive ? activeRowRef : null}
                      type="button"
                      onClick={() => seekToSentence(idx)}
                      className={`flex w-full items-start gap-2 rounded-badge px-2 py-1.5 text-left text-xs leading-relaxed transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal ${
                        isActive
                          ? "bg-primary/35 font-medium text-white"
                          : "text-sidebar-muted hover:bg-navy-surface hover:text-on-sidebar"
                      }`}
                    >
                      <span className="mt-0.5 w-9 shrink-0 font-mono text-[10px] tabular-nums opacity-80">
                        {formatPlaybackTime(span?.startTime ?? 0)}
                      </span>
                      <span>{sentence}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Current spoken sentence above waveform */}
      {track && (
        <div className="mb-2 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-0.5 flex flex-wrap items-center gap-2 text-[10px] text-sidebar-muted">
              <span className="font-semibold uppercase tracking-[0.06em] text-signal">
                {track.title}
              </span>
              {langLabel && <span>· {langLabel}</span>}
              {track.pageNumber ? <span>· Page {track.pageNumber}</span> : null}
              <span className="rounded-badge bg-navy-surface px-1.5 py-0.5 text-[10px] text-sidebar-muted">
                {timingMode === "provider" ? "Exact sync" : "Estimated sync"}
              </span>
              {isInterrupted && (
                <span className="rounded-badge bg-warning-accent/20 px-1.5 py-0.5 font-medium text-warning-accent">
                  Paused for question
                </span>
              )}
            </div>
            <p
              aria-live="polite"
              className="line-clamp-2 text-xs leading-snug text-on-sidebar sm:text-[13px]"
            >
              {activeSentenceText || track.transcript || "Ready to play audio."}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setDockExpanded(false)}
              aria-label="Collapse audio dock"
              className="flex h-7 w-7 items-center justify-center rounded-badge text-sidebar-muted cursor-pointer hover:bg-navy-surface hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={dismissDock}
              aria-label="Close audio dock"
              className="flex h-7 w-7 items-center justify-center rounded-badge text-sidebar-muted cursor-pointer hover:bg-navy-surface hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive dotted waveform progress bar */}
      {track && (
        <div className="mb-2.5 flex items-center gap-2.5">
          <span className="w-9 shrink-0 font-mono text-[11px] text-sidebar-muted tabular-nums">
            {formatPlaybackTime(currentTime)}
          </span>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Audio playback position"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, Math.round(duration))}
            aria-valuenow={Math.round(currentTime)}
            aria-valuetext={`${formatPlaybackTime(currentTime)} of ${formatPlaybackTime(duration)}`}
            onClick={(event) => {
              if (duration <= 0) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const ratio = Math.max(
                0,
                Math.min(1, (event.clientX - rect.left) / rect.width)
              );
              seek(ratio * duration);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                skipBy(-5);
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                skipBy(5);
              }
            }}
            className="relative flex h-8 flex-1 cursor-pointer items-center justify-between gap-[3px] rounded-badge px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          >
            {barHeights.map((baseH, idx) => {
              const barRatio = (idx + 0.5) / barHeights.length;
              const played = barRatio <= progressRatio;
              const pulseOffset =
                isPlaying && played ? 0.08 * Math.sin(currentTime * 7 + idx * 0.7) : 0;
              const pct = Math.max(18, Math.min(96, Math.round((baseH + pulseOffset) * 100)));
              return (
                <span
                  key={idx}
                  aria-hidden="true"
                  style={{ height: `${pct}%` }}
                  className={`w-[3px] rounded-full transition-all duration-150 ${
                    played ? "bg-signal" : "bg-navy-border"
                  }`}
                />
              );
            })}
            {/* Moving playback-position indicator */}
            {duration > 0 && (
              <span
                aria-hidden="true"
                style={{ left: `${progressRatio * 100}%` }}
                className="pointer-events-none absolute top-0.5 bottom-0.5 w-[2px] -translate-x-1/2 rounded-full bg-white/90"
              />
            )}
          </div>
          <span className="w-9 shrink-0 text-right font-mono text-[11px] text-sidebar-muted tabular-nums">
            {formatPlaybackTime(duration)}
          </span>
        </div>
      )}

      {/* Integrated playback & interaction controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {track && (
            <>
              <button
                type="button"
                onClick={() => skipBy(-10)}
                aria-label="Rewind 10 seconds"
                className="inline-flex h-8 items-center gap-0.5 rounded-control px-2 text-[11px] font-medium text-sidebar-muted cursor-pointer hover:bg-navy-surface hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>10</span>
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pause narration" : "Play narration"}
                aria-pressed={isPlaying}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-white cursor-pointer hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => skipBy(10)}
                aria-label="Forward 10 seconds"
                className="inline-flex h-8 items-center gap-0.5 rounded-control px-2 text-[11px] font-medium text-sidebar-muted cursor-pointer hover:bg-navy-surface hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal"
              >
                <span>10</span>
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <label className="flex items-center">
                <span className="sr-only">Playback speed</span>
                <select
                  value={playbackRate}
                  aria-label="Playback speed"
                  onChange={(event) => setPlaybackRate(Number(event.target.value))}
                  className="h-8 rounded-control border border-navy-border bg-navy-surface px-1.5 font-mono text-[11px] text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal"
                >
                  {PLAYBACK_SPEEDS.map((speed) => (
                    <option key={speed} value={speed}>
                      {speed}×
                    </option>
                  ))}
                </select>
              </label>

              {isInterrupted ? (
                <button
                  type="button"
                  onClick={() => void resumeAfterInterrupt()}
                  className="inline-flex h-8 items-center gap-1 rounded-control bg-signal/20 px-2.5 text-[11px] font-semibold text-signal cursor-pointer hover:bg-signal/30 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal"
                >
                  <Play className="h-3 w-3" aria-hidden="true" />
                  <span>
                    Resume
                    {resumePosition !== null
                      ? ` (${formatPlaybackTime(resumePosition)})`
                      : ""}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={interrupt}
                  aria-label="Interrupt narration"
                  className="inline-flex h-8 items-center gap-1 rounded-control px-2 text-[11px] font-medium text-sidebar-muted cursor-pointer hover:bg-navy-surface hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal"
                >
                  <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Interrupt</span>
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Microphone control */}
          <button
            type="button"
            disabled={micState === "processing"}
            onClick={() => void startMic()}
            aria-label={
              micState === "listening"
                ? "Stop recording"
                : micState === "processing"
                  ? "Transcribing voice"
                  : "Ask a follow-up question by voice"
            }
            aria-pressed={micState === "listening"}
            className={`inline-flex h-8 items-center gap-1 rounded-control px-2.5 text-[11px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal disabled:opacity-60 ${
              micState === "listening"
                ? "bg-error text-white"
                : micState === "denied" || micState === "unavailable"
                  ? "bg-warning-accent/20 text-warning-accent"
                  : "bg-navy-surface text-on-sidebar hover:bg-primary/40"
            }`}
          >
            {micState === "processing" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : micState === "listening" ? (
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            ) : micState === "denied" || micState === "unavailable" ? (
              <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {micState === "listening"
                ? `Stop ${formatPlaybackTime(micSeconds)}`
                : micState === "processing"
                  ? "Transcribing..."
                  : micState === "denied"
                    ? "Mic blocked"
                    : micState === "unavailable"
                      ? "No mic"
                      : "Mic"}
            </span>
          </button>

          {track && (
            <>
              <button
                type="button"
                disabled={bookmarkSaving}
                onClick={() => void addBookmark()}
                aria-label="Bookmark current audio position"
                className="inline-flex h-8 items-center gap-1 rounded-control px-2 text-[11px] font-medium text-sidebar-muted cursor-pointer hover:bg-navy-surface hover:text-on-sidebar focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal disabled:opacity-60"
              >
                {bookmarkSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Bookmark</span>
              </button>

              <button
                type="button"
                onClick={toggleTranscript}
                aria-expanded={transcriptOpen}
                className={`inline-flex h-8 items-center gap-1 rounded-control px-2.5 text-[11px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal ${
                  transcriptOpen
                    ? "bg-primary/40 text-white"
                    : "text-sidebar-muted hover:bg-navy-surface hover:text-on-sidebar"
                }`}
              >
                <span>Transcript</span>
                {transcriptOpen ? (
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-3 w-3" aria-hidden="true" />
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Honest feedback notices */}
      {autoplayBlocked && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-badge bg-warning-accent/15 px-2.5 py-1.5 text-[11px] text-warning-accent">
          <span>Your browser paused autoplay. Click Play to listen.</span>
          <button
            type="button"
            onClick={() => void play()}
            className="font-semibold underline cursor-pointer"
          >
            Play now
          </button>
        </div>
      )}

      {audioError && (
        <p role="alert" className="mt-2 text-[11px] font-medium text-warning-accent">
          {audioError}
        </p>
      )}

      {bookmarkNotice && (
        <p
          role="status"
          className={`mt-2 text-[11px] font-medium ${
            bookmarkNotice.ok ? "text-signal" : "text-warning-accent"
          }`}
        >
          {bookmarkNotice.message}
        </p>
      )}

      {micError && (
        <p role="alert" className="mt-2 text-[11px] font-medium text-warning-accent">
          {micError}
        </p>
      )}

      {micTranscript && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-control bg-navy-surface px-3 py-2 text-xs">
          <p className="min-w-0 flex-1 text-on-sidebar">
            <span className="font-semibold text-signal">You asked: </span>
            {micTranscript}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={tutorFollowUpHref}
              onClick={clearMicTranscript}
              className="rounded-control bg-primary px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal"
            >
              Ask AI Tutor
            </Link>
            <button
              type="button"
              onClick={clearMicTranscript}
              className="text-[11px] text-sidebar-muted hover:text-on-sidebar cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
