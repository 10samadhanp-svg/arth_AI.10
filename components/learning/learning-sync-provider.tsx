"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  buildEstimatedSentenceSpans,
  findActiveSentenceIndex,
  splitIntoSentences,
  type TimingMode,
  type TimingSpan,
} from "@/lib/audio/timing";
import {
  MAX_RECORDING_SECONDS,
  convertAudioBlobToWav,
  pickSupportedAudioMimeType,
} from "@/lib/audio/wav-recorder";
import type { SupportedLanguage } from "@/lib/ai/schemas";

export type NarrationTargetType =
  | "lesson"
  | "explanation"
  | "message"
  | "diagram"
  | "quiz"
  | "lab";

export type MicState =
  | "inactive"
  | "listening"
  | "processing"
  | "denied"
  | "unavailable";

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export interface NarrationTrack {
  id: string;
  title: string;
  audioUrl: string;
  transcript: string;
  language: SupportedLanguage;
  targetType: NarrationTargetType;
  targetId: string;
  documentId?: string | null;
  diagramId?: string | null;
  diagramComponentId?: string | null;
  pageNumber?: number | null;
  segmentId?: string | null;
  sourceHref?: string | null;
  timingMode?: TimingMode;
  providerSpans?: TimingSpan[];
}

export interface BookmarkNotice {
  ok: boolean;
  message: string;
}

export interface LearningSyncContextValue {
  track: NarrationTrack | null;
  sentences: string[];
  spans: TimingSpan[];
  timingMode: TimingMode;
  activeSentenceIndex: number;
  activeSentenceText: string;
  isPlaying: boolean;
  isInterrupted: boolean;
  resumePosition: number | null;
  currentTime: number;
  duration: number;
  playbackRate: number;
  autoplayBlocked: boolean;
  audioError: string | null;
  dockExpanded: boolean;
  transcriptOpen: boolean;
  micState: MicState;
  micSeconds: number;
  micTranscript: string;
  micError: string | null;
  bookmarkSaving: boolean;
  bookmarkNotice: BookmarkNotice | null;
  loadAndPlay: (nextTrack: NarrationTrack, options?: { startAt?: number; autoPlay?: boolean }) => void;
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  skipBy: (deltaSeconds: number) => void;
  seekToSentence: (index: number) => void;
  setPlaybackRate: (rate: number) => void;
  interrupt: () => void;
  resumeAfterInterrupt: () => Promise<void>;
  dismissDock: () => void;
  setDockExpanded: (expanded: boolean) => void;
  toggleTranscript: () => void;
  startMic: () => Promise<void>;
  stopMic: () => void;
  clearMicTranscript: () => void;
  addBookmark: () => Promise<void>;
}

const RATE_STORAGE_KEY = "arthai_playback_rate";
const rateListeners = new Set<() => void>();

function subscribePlaybackRate(onChange: () => void): () => void {
  rateListeners.add(onChange);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === RATE_STORAGE_KEY) onChange();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    rateListeners.delete(onChange);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function readStoredPlaybackRate(): number | null {
  try {
    const saved = window.localStorage.getItem(RATE_STORAGE_KEY);
    const parsed = saved ? Number(saved) : NaN;
    return PLAYBACK_SPEEDS.includes(parsed as (typeof PLAYBACK_SPEEDS)[number])
      ? parsed
      : null;
  } catch {
    return null;
  }
}

const LearningSyncContext = createContext<LearningSyncContextValue | null>(null);

export function useLearningSync(): LearningSyncContextValue {
  const ctx = useContext(LearningSyncContext);
  if (!ctx) {
    throw new Error("useLearningSync must be used inside LearningSyncProvider.");
  }
  return ctx;
}

export function useOptionalLearningSync(): LearningSyncContextValue | null {
  return useContext(LearningSyncContext);
}

export interface LearningSyncProviderProps {
  children: ReactNode;
  initialPlaybackRate?: number;
}

export function LearningSyncProvider({
  children,
  initialPlaybackRate = 1,
}: LearningSyncProviderProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const micTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [track, setTrack] = useState<NarrationTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isInterrupted, setIsInterrupted] = useState(false);
  const [resumePosition, setResumePosition] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const storedRate = useSyncExternalStore(
    subscribePlaybackRate,
    readStoredPlaybackRate,
    () => null
  );
  const playbackRate = storedRate ?? initialPlaybackRate;
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [dockExpanded, setDockExpanded] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  const [micState, setMicState] = useState<MicState>("inactive");
  const [micSeconds, setMicSeconds] = useState(0);
  const [micTranscript, setMicTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);

  const [bookmarkSaving, setBookmarkSaving] = useState(false);
  const [bookmarkNotice, setBookmarkNotice] = useState<BookmarkNotice | null>(null);

  // Keep <audio> playbackRate synced
  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.playbackRate = playbackRate;
    }
  }, [playbackRate, track]);

  const stopMicTracks = useCallback(() => {
    if (micTimerRef.current) {
      clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      stopMicTracks();
    };
  }, [stopMicTracks]);

  const sentences = useMemo(
    () => (track ? splitIntoSentences(track.transcript) : []),
    [track]
  );

  const timingMode: TimingMode =
    track?.timingMode === "provider" && track.providerSpans?.length
      ? "provider"
      : "estimated";

  const spans = useMemo<TimingSpan[]>(() => {
    if (!track) return [];
    if (timingMode === "provider" && track.providerSpans?.length) {
      return track.providerSpans;
    }
    return buildEstimatedSentenceSpans(sentences, duration);
  }, [track, timingMode, sentences, duration]);

  const activeSentenceIndex = useMemo(
    () => findActiveSentenceIndex(spans, currentTime),
    [spans, currentTime]
  );

  const activeSentenceText =
    activeSentenceIndex >= 0 && activeSentenceIndex < sentences.length
      ? sentences[activeSentenceIndex]
      : "";

  const play = useCallback(async () => {
    const el = audioRef.current;
    if (!el || !track) return;
    setAudioError(null);
    try {
      el.playbackRate = playbackRate;
      await el.play();
      setIsPlaying(true);
      setIsInterrupted(false);
      setAutoplayBlocked(false);
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      setIsPlaying(false);
      if (name === "NotAllowedError") {
        setAutoplayBlocked(true);
      } else {
        setAudioError("Could not start audio playback. Please try again.");
      }
    }
  }, [track, playbackRate]);

  const pause = useCallback(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
    }
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      void play();
    }
  }, [isPlaying, pause, play]);

  const seek = useCallback(
    (seconds: number) => {
      const el = audioRef.current;
      if (!el || !Number.isFinite(seconds)) return;
      const clamped =
        duration > 0 ? Math.max(0, Math.min(duration, seconds)) : Math.max(0, seconds);
      el.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [duration]
  );

  const skipBy = useCallback(
    (deltaSeconds: number) => {
      const el = audioRef.current;
      const base = el ? el.currentTime : currentTime;
      seek(base + deltaSeconds);
    },
    [currentTime, seek]
  );

  const seekToSentence = useCallback(
    (index: number) => {
      const target = spans[index];
      if (!target) return;
      seek(target.startTime);
    },
    [spans, seek]
  );

  const setPlaybackRate = useCallback((rate: number) => {
    if (!PLAYBACK_SPEEDS.includes(rate as (typeof PLAYBACK_SPEEDS)[number])) return;
    try {
      window.localStorage.setItem(RATE_STORAGE_KEY, String(rate));
    } catch {
      // Ignore storage errors.
    }
    rateListeners.forEach((listener) => listener());
  }, []);

  const interrupt = useCallback(() => {
    const el = audioRef.current;
    const pos = el ? el.currentTime : currentTime;
    if (el) {
      el.pause();
    }
    setIsPlaying(false);
    setIsInterrupted(true);
    setResumePosition(pos);
    setDockExpanded(true);
  }, [currentTime]);

  const resumeAfterInterrupt = useCallback(async () => {
    const el = audioRef.current;
    if (!el || !track) return;
    if (resumePosition !== null && Number.isFinite(resumePosition)) {
      el.currentTime = resumePosition;
      setCurrentTime(resumePosition);
    }
    setIsInterrupted(false);
    setResumePosition(null);
    await play();
  }, [track, resumePosition, play]);

  const loadAndPlay = useCallback(
    (nextTrack: NarrationTrack, options?: { startAt?: number; autoPlay?: boolean }) => {
      const shouldAutoPlay = options?.autoPlay ?? true;
      const startAt =
        typeof options?.startAt === "number" && options.startAt > 0
          ? options.startAt
          : 0;

      // Cancel any browser speechSynthesis fallback that might be active.
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }

      pendingSeekRef.current = startAt > 0 ? startAt : null;
      setTrack(nextTrack);
      setCurrentTime(startAt);
      setDuration(0);
      setIsInterrupted(false);
      setResumePosition(null);
      setAutoplayBlocked(false);
      setAudioError(null);
      setBookmarkNotice(null);
      setDockExpanded(true);

      const el = audioRef.current;
      if (!el) return;
      el.src = nextTrack.audioUrl;
      el.load();
      el.playbackRate = playbackRate;

      if (shouldAutoPlay) {
        el.play()
          .then(() => {
            setIsPlaying(true);
            setAutoplayBlocked(false);
          })
          .catch((err: unknown) => {
            const name = err instanceof Error ? err.name : "";
            setIsPlaying(false);
            if (name === "NotAllowedError") {
              setAutoplayBlocked(true);
            } else {
              setAudioError("Could not start audio playback. Press Play to retry.");
            }
          });
      }
    },
    [playbackRate]
  );

  const dismissDock = useCallback(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
    setTrack(null);
    setIsPlaying(false);
    setIsInterrupted(false);
    setResumePosition(null);
    setCurrentTime(0);
    setDuration(0);
    setDockExpanded(false);
    setTranscriptOpen(false);
    setAutoplayBlocked(false);
    setAudioError(null);
    setBookmarkNotice(null);
  }, []);

  const toggleTranscript = useCallback(() => {
    setTranscriptOpen((prev) => !prev);
  }, []);

  const clearMicTranscript = useCallback(() => {
    setMicTranscript("");
    setMicError(null);
  }, []);

  const trackLanguage: SupportedLanguage = track?.language ?? "en";

  const transcribeRecordedBlob = useCallback(
    async (blob: Blob) => {
      setMicState("processing");
      setMicError(null);
      try {
        const wavBlob = await convertAudioBlobToWav(blob);
        const formData = new FormData();
        formData.append("audio", wavBlob, "question.wav");
        formData.append("language", trackLanguage);

        const res = await fetch("/api/tutor/transcribe", {
          method: "POST",
          body: formData,
        });
        const json = (await res.json().catch(() => ({}))) as {
          text?: string;
          error?: { message?: string };
        };
        if (!res.ok) {
          setMicError(
            json.error?.message ?? "Could not transcribe your voice question."
          );
          setMicState("inactive");
          return;
        }
        const text = (json.text ?? "").trim();
        if (!text) {
          setMicError("No clear speech was detected. Please try again.");
          setMicState("inactive");
          return;
        }
        setMicTranscript(text);
        setMicState("inactive");
      } catch {
        setMicError("Could not process your recording. Please try again.");
        setMicState("inactive");
      }
    },
    [trackLanguage]
  );

  const stopMic = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    } else {
      stopMicTracks();
      setMicState("inactive");
    }
  }, [stopMicTracks]);

  const startMic = useCallback(async () => {
    if (micState === "processing") return;
    if (micState === "listening") {
      stopMic();
      return;
    }

    setMicError(null);
    setMicTranscript("");

    // Pause active narration cleanly when the student chooses to speak.
    if (isPlaying) {
      interrupt();
    } else {
      setDockExpanded(true);
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicState("unavailable");
      setMicError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blobType = recorder.mimeType || mimeType || "audio/webm";
        const recorded = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];
        stopMicTracks();
        if (recorded.size > 0) {
          void transcribeRecordedBlob(recorded);
        } else {
          setMicState("inactive");
        }
      };

      recorder.start();
      setMicState("listening");
      setMicSeconds(0);

      let elapsed = 0;
      micTimerRef.current = setInterval(() => {
        elapsed += 1;
        setMicSeconds(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS) {
          stopMic();
        }
      }, 1000);
    } catch (err) {
      stopMicTracks();
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setMicState("denied");
        setMicError(
          "Microphone permission was denied. Allow mic access in your browser settings to speak."
        );
      } else if (name === "NotFoundError") {
        setMicState("unavailable");
        setMicError("No microphone was found on this device.");
      } else {
        setMicState("unavailable");
        setMicError("Could not access the microphone right now.");
      }
    }
  }, [micState, isPlaying, interrupt, stopMic, stopMicTracks, transcribeRecordedBlob]);

  const addBookmark = useCallback(async () => {
    if (!track || bookmarkSaving) return;
    setBookmarkSaving(true);
    setBookmarkNotice(null);
    try {
      const res = await fetch("/api/audio/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: track.documentId ?? null,
          segmentId: track.segmentId ?? null,
          targetType: track.targetType,
          targetId: track.targetId,
          positionSeconds: currentTime,
          excerptText: (activeSentenceText || track.transcript).slice(0, 480),
          pageNumber: track.pageNumber ?? null,
          diagramComponentId: track.diagramComponentId ?? null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        setBookmarkNotice({
          ok: false,
          message:
            json.error?.message ?? "Could not save bookmark. Please try again.",
        });
        return;
      }
      setBookmarkNotice({
        ok: true,
        message: "Bookmark saved to your account.",
      });
    } catch {
      setBookmarkNotice({
        ok: false,
        message: "Network error while saving bookmark.",
      });
    } finally {
      setBookmarkSaving(false);
    }
  }, [track, bookmarkSaving, currentTime, activeSentenceText]);

  const value = useMemo<LearningSyncContextValue>(
    () => ({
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
      loadAndPlay,
      play,
      pause,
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
      stopMic,
      clearMicTranscript,
      addBookmark,
    }),
    [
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
      loadAndPlay,
      play,
      pause,
      togglePlay,
      seek,
      skipBy,
      seekToSentence,
      setPlaybackRate,
      interrupt,
      resumeAfterInterrupt,
      dismissDock,
      toggleTranscript,
      startMic,
      stopMic,
      clearMicTranscript,
      addBookmark,
    ]
  );

  return (
    <LearningSyncContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(event) => {
          const el = event.currentTarget;
          const d = el.duration;
          setDuration(Number.isFinite(d) ? d : 0);
          el.playbackRate = playbackRate;
          if (pendingSeekRef.current !== null && Number.isFinite(d)) {
            const target = Math.max(0, Math.min(d, pendingSeekRef.current));
            el.currentTime = target;
            setCurrentTime(target);
            pendingSeekRef.current = null;
          }
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime);
        }}
        onPlay={() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
        }}
        onPause={() => {
          setIsPlaying(false);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setIsInterrupted(false);
          setResumePosition(null);
          setCurrentTime(0);
        }}
        onError={() => {
          if (track) {
            setIsPlaying(false);
            setAudioError("Could not load this audio clip.");
          }
        }}
      />
    </LearningSyncContext.Provider>
  );
}
