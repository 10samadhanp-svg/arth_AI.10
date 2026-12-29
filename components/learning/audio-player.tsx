"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui";

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export interface AudioPlayerProps {
  src: string;
  label?: string;
  autoPlay?: boolean;
  onEnded?: () => void;
  onError?: (message: string) => void;
  className?: string;
}

export function AudioPlayer({
  src,
  label = "Audio explanation",
  autoPlay = false,
  onEnded,
  onError,
  className = "",
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<number>(1);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = speed;
  }, [speed, src]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.load();
    if (autoPlay) {
      el.play()
        .then(() => setPlaying(true))
        .catch(() => {
          // Browser autoplay may require another click.
          setPlaying(false);
        });
    }
    return () => {
      el.pause();
    };
  }, [src, autoPlay]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
        onError?.("Could not play this audio clip. Please try again.");
      }
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const handleSeek = (value: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(value)) return;
    el.currentTime = value;
    setCurrentTime(value);
  };

  return (
    <div
      role="region"
      aria-label={label}
      className={`flex flex-wrap items-center gap-2.5 rounded-control border border-border-subtle bg-card px-3 py-2 ${className}`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const d = event.currentTarget.duration;
          setDuration(Number.isFinite(d) ? d : 0);
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
          onEnded?.();
        }}
        onError={() => {
          setPlaying(false);
          onError?.("Could not load the generated audio file.");
        }}
      />

      <Button
        variant="icon"
        aria-label={playing ? `Pause ${label}` : `Play ${label}`}
        aria-pressed={playing}
        onClick={() => void togglePlay()}
        className="h-8 w-8 shrink-0"
      >
        {playing ? (
          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </Button>

      <div className="flex min-w-[140px] flex-1 items-center gap-2">
        <span className="w-9 shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
          {formatTime(currentTime)}
        </span>
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 0}
          step={0.1}
          value={duration > 0 ? Math.min(currentTime, duration) : 0}
          disabled={duration <= 0}
          aria-label={`Seek ${label}`}
          onChange={(event) => handleSeek(Number(event.target.value))}
          className="h-1.5 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
        />
        <span className="w-9 shrink-0 text-right font-mono text-[11px] text-ink-muted tabular-nums">
          {formatTime(duration)}
        </span>
      </div>

      <label className="flex shrink-0 items-center gap-1">
        <span className="sr-only">Playback speed</span>
        <select
          value={speed}
          aria-label="Playback speed"
          onChange={(event) => setSpeed(Number(event.target.value))}
          className="h-8 rounded-badge border border-border-subtle bg-surface px-1.5 font-mono text-[11px] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
        >
          {SPEED_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
