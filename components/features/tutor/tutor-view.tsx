"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Loader2,
  Mic,
  Pause,
  Plus,
  Send,
  Square,
  Volume2,
} from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Badge, Button, Card, Select } from "@/components/ui";
import { AudioPlayer } from "@/components/learning/audio-player";
import { SaveBundleButton } from "@/components/learning/save-bundle-button";
import { QuizLanguageModal } from "@/components/features/quiz/quiz-language-modal";
import {
  MAX_RECORDING_SECONDS,
  convertAudioBlobToWav,
  pickSupportedAudioMimeType,
} from "@/lib/audio/wav-recorder";
import { buildTutorSpeechText } from "@/lib/audio/tts-text";
import {
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  TUTOR_MODES,
  type SupportedLanguage,
  type TutorMode,
} from "@/lib/ai/schemas";

interface DocumentOption {
  id: string;
  title: string;
  status: string;
}

interface TutorAnswerPart {
  explanation: string;
  steps: string[];
  example: string | null;
  takeaway: string | null;
}

interface TutorTurn {
  id: string;
  messageId: string | null;
  question: string;
  mode: TutorMode;
  language: SupportedLanguage;
  answer: {
    fromDocument: TutorAnswerPart | null;
    generalKnowledge: TutorAnswerPart | null;
    note: string | null;
    practiceQuestion: string | null;
  };
  pageRefs: number[];
  foundInDocument: boolean;
  suggestedAction?: {
    kind: "open_diagram" | "concept_bridge" | "quiz" | "audio" | "revise";
    label: string;
    href?: string;
  } | null;
}

function AnswerPartBlock({
  part,
  t,
}: {
  part: TutorAnswerPart;
  t: ReturnType<typeof useI18n>["t"];
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="font-heading text-xs font-semibold uppercase tracking-wide text-ink-muted">
          {t("tutor.explanation")}
        </h3>
        <p className="text-sm leading-relaxed text-ink">
          {part.explanation}
        </p>
      </div>

      {part.steps.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="font-heading text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {t("tutor.steps")}
          </h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-muted">
            {part.steps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {(part.example || part.takeaway) && (
        <div className="grid gap-3 md:grid-cols-2">
          {part.example && (
            <div className="rounded-control border border-border-subtle bg-surface p-4">
              <h3 className="mb-1 text-xs font-semibold text-primary">
                {t("tutor.example")}
              </h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                {part.example}
              </p>
            </div>
          )}
          {part.takeaway && (
            <div className="rounded-control border border-highlight bg-highlight p-4">
              <h3 className="mb-1 text-xs font-semibold text-on-highlight">
                {t("tutor.takeaway")}
              </h3>
              <p className="text-xs leading-relaxed text-on-highlight">
                {part.takeaway}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface TutorViewProps {
  initialDocumentId?: string;
  initialTopic?: string;
  initialMode?: TutorMode;
  initialLanguage?: SupportedLanguage;
  initialQuizId?: string;
  initialWeakTopics?: string[];
  initialDiagramId?: string;
  initialDiagramTitle?: string;
  initialSelectedComponentId?: string;
  initialSelectedComponentName?: string;
}

const MODE_LABELS: Record<TutorMode, string> = {
  ask: "Ask",
  simpler: "Simpler",
  example: "Example",
  steps: "Steps",
  technical: "Technical",
  diagram: "Diagram",
  practice: "Practice",
};

const LANGUAGE_SELECT_OPTIONS = SUPPORTED_LANGUAGES.map((code) => {
  const meta = LANGUAGE_LABELS[code];
  return {
    value: code,
    label: meta.beta ? `${meta.native} — Beta` : meta.native,
  };
});

export function TutorView({
  initialDocumentId = "",
  initialTopic = "",
  initialMode = "ask",
  initialLanguage,
  initialQuizId = "",
  initialWeakTopics = [],
  initialDiagramId = "",
  initialDiagramTitle = "",
  initialSelectedComponentId = "",
  initialSelectedComponentName = "",
}: TutorViewProps) {
  const router = useRouter();
  const { t } = useI18n();
  const [docs, setDocs] = useState<DocumentOption[]>([]);
  const [docsLoaded, setDocsLoaded] = useState(false);
  const [documentId, setDocumentId] = useState(initialDocumentId);
  const [topic, setTopic] = useState(initialTopic);
  const [diagramId, setDiagramId] = useState(initialDiagramId);
  const [selectedComponentId, setSelectedComponentId] = useState(
    initialSelectedComponentId
  );
  const [language, setLanguage] = useState<SupportedLanguage>(
    initialLanguage ?? "en"
  );
  const [mode, setMode] = useState<TutorMode>(initialMode);
  const [quizId] = useState<string>(initialQuizId);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [turns, setTurns] = useState<TutorTurn[]>([]);
  const [composer, setComposer] = useState(
    initialQuizId && initialWeakTopics.length > 0
      ? `Explain my weak quiz topics simply: ${initialWeakTopics.join(", ")}`
      : ""
  );
  const [sending, setSending] = useState(false);
  const [sendingStep, setSendingStep] = useState<string>("");
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [shareDoubts, setShareDoubts] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [quizLanguage, setQuizLanguage] = useState<SupportedLanguage>("en");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [audioLoadingId, setAudioLoadingId] = useState<string | null>(null);
  const [audioPlayingId, setAudioPlayingId] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioIdRef = useRef<string | null>(null);
  const speechActiveIdRef = useRef<string | null>(null);

  const stopAudioPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    speechActiveIdRef.current = null;
    setAudioPlayingId(null);
  };

  const stopTracksAndTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      stopTracksAndTimer();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakWithBrowserFallback = (turn: TutorTurn, reasonMsg: string) => {
    const langMeta = LANGUAGE_LABELS[turn.language];
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      const msg = `${reasonMsg} Your browser does not support voice playback.`;
      setErrorMsg(msg);
      setAnnouncement(msg);
      return;
    }

    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    const targetPrefix = turn.language.toLowerCase();
    const matchingVoice =
      voices.find((v) => v.lang.toLowerCase() === `${targetPrefix}-in`) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));

    if (!matchingVoice) {
      const msg = `${reasonMsg} No ${langMeta.name} voice is installed in your browser.`;
      setErrorMsg(msg);
      setAnnouncement(msg);
      return;
    }

    const text = buildTutorSpeechText(turn.answer, turn.language);
    if (!text) {
      setErrorMsg(`${reasonMsg} No readable text found.`);
      return;
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = matchingVoice;
    utterance.lang = matchingVoice.lang;
    utterance.onend = () => {
      if (speechActiveIdRef.current === turn.id) {
        speechActiveIdRef.current = null;
        setAudioPlayingId(null);
        setAnnouncement("Finished playing tutor answer.");
      }
    };
    utterance.onerror = () => {
      if (speechActiveIdRef.current === turn.id) {
        speechActiveIdRef.current = null;
        setAudioPlayingId(null);
      }
    };

    speechActiveIdRef.current = turn.id;
    activeAudioIdRef.current = null;
    setAudioPlayingId(turn.id);
    const notice = `${reasonMsg} Playing with your browser's ${langMeta.name} voice.`;
    setErrorMsg(notice);
    setAnnouncement(notice);
    synth.speak(utterance);
  };

  const handleToggleAudio = async (turn: TutorTurn) => {
    setErrorMsg(null);

    // Toggle pause/resume if browser speech fallback is active for this turn
    if (
      speechActiveIdRef.current === turn.id &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      const synth = window.speechSynthesis;
      if (synth.speaking && !synth.paused) {
        synth.pause();
        setAudioPlayingId(null);
        setAnnouncement("Audio paused.");
      } else if (synth.paused) {
        synth.resume();
        setAudioPlayingId(turn.id);
        setAnnouncement("Playing tutor answer.");
      }
      return;
    }

    // Toggle pause/resume if this turn's WAV audio is already loaded
    if (activeAudioIdRef.current === turn.id && audioRef.current) {
      if (!audioRef.current.paused) {
        audioRef.current.pause();
        setAudioPlayingId(null);
        setAnnouncement("Audio paused.");
      } else {
        try {
          await audioRef.current.play();
          setAudioPlayingId(turn.id);
          setAnnouncement("Playing tutor answer.");
        } catch {
          setErrorMsg("Could not resume audio playback.");
        }
      }
      return;
    }

    // Stop any other playing answer first
    stopAudioPlayback();

    const playUrl = async (url: string) => {
      if (!audioRef.current) {
        const el = new Audio();
        el.onended = () => {
          setAudioPlayingId(null);
          setAnnouncement("Finished playing tutor answer.");
        };
        el.onerror = () => {
          setAudioPlayingId(null);
          speakWithBrowserFallback(turn, "Could not play the generated audio.");
        };
        audioRef.current = el;
      }
      audioRef.current.src = url;
      activeAudioIdRef.current = turn.id;
      await audioRef.current.play();
      setAudioPlayingId(turn.id);
      setAnnouncement("Playing tutor answer.");
    };

    const cachedUrl = audioUrls[turn.id];
    if (cachedUrl) {
      try {
        await playUrl(cachedUrl);
      } catch {
        speakWithBrowserFallback(turn, "Could not play saved audio.");
      }
      return;
    }

    if (!turn.messageId) {
      speakWithBrowserFallback(turn, "Saved AI audio is unavailable.");
      return;
    }

    setAudioLoadingId(turn.id);
    setAnnouncement("Generating audio for this tutor answer...");

    try {
      const res = await fetch("/api/audio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: turn.messageId }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        audioUrl?: string;
        error?: { code?: string; message?: string };
      };

      if (!res.ok || !json.audioUrl) {
        const msg =
          json.error?.message ?? "Could not generate AI audio for this answer.";
        speakWithBrowserFallback(turn, msg);
        return;
      }

      setAudioUrls((prev) => ({ ...prev, [turn.id]: json.audioUrl! }));
      setAnnouncement("Audio ready. Playing tutor answer.");
    } catch {
      speakWithBrowserFallback(turn, "Network error while generating AI audio.");
    } finally {
      setAudioLoadingId(null);
    }
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
    stopTracksAndTimer();
  };

  const transcribeRecordedBlob = async (rawBlob: Blob) => {
    setTranscribing(true);
    setErrorMsg(null);
    setAnnouncement("Converting and transcribing your voice question...");

    try {
      const wavBlob = await convertAudioBlobToWav(rawBlob, MAX_RECORDING_SECONDS);
      const formData = new FormData();
      formData.append("audio", wavBlob, "question.wav");
      formData.append("language", language);

      const res = await fetch("/api/tutor/transcribe", {
        method: "POST",
        body: formData,
      });

      const json = (await res.json().catch(() => ({}))) as {
        text?: string;
        error?: { message?: string };
      };

      if (!res.ok) {
        const msg =
          json.error?.message ?? "Could not transcribe your recording. Please try again.";
        setErrorMsg(msg);
        setAnnouncement(`Error: ${msg}`);
        return;
      }

      const transcribed = (json.text ?? "").trim();
      if (!transcribed) {
        const msg = "Could not hear a clear question. Please try speaking closer to the mic.";
        setErrorMsg(msg);
        setAnnouncement(msg);
        return;
      }

      setComposer((prev) => {
        const next = prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed;
        return next.slice(0, 1000);
      });
      setAnnouncement("Voice question added to the box. Please review it and press Send.");
      textareaRef.current?.focus();
    } catch {
      const msg = "Could not process your recording. Please try again or type your question.";
      setErrorMsg(msg);
      setAnnouncement(`Error: ${msg}`);
    } finally {
      setTranscribing(false);
    }
  };

  const startRecording = async () => {
    if (sending || transcribing) return;
    setErrorMsg(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      const msg = "Voice recording is not supported in this browser. Please type your question.";
      setErrorMsg(msg);
      setAnnouncement(msg);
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
        stopTracksAndTimer();
        setRecording(false);
        if (recorded.size > 0) {
          void transcribeRecordedBlob(recorded);
        }
      };

      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      setAnnouncement("Recording started. Speak your question (maximum 30 seconds).");

      let elapsed = 0;
      timerRef.current = setInterval(() => {
        elapsed += 1;
        setRecordSeconds(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS) {
          stopRecording();
        }
      }, 1000);
    } catch (err) {
      stopTracksAndTimer();
      setRecording(false);
      const name = err instanceof Error ? err.name : "";
      const msg =
        name === "NotAllowedError" || name === "PermissionDeniedError"
          ? "Microphone permission was denied. Allow microphone access in your browser settings or type your question."
          : name === "NotFoundError"
            ? "No microphone was found on this device. Please type your question."
            : "Could not access the microphone. Please type your question.";
      setErrorMsg(msg);
      setAnnouncement(msg);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/documents")
      .then(async (res) => {
        if (!res.ok) return [];
        const json = (await res.json()) as { documents?: DocumentOption[] };
        return (json.documents ?? []).filter((d) => d.status === "ready");
      })
      .then((readyDocs) => {
        if (!active) return;
        setDocs(readyDocs);
        if (!initialDocumentId && readyDocs.length > 0) {
          setDocumentId(readyDocs[0].id);
        }
      })
      .catch(() => {
        // Leave document picker empty if unavailable.
      })
      .finally(() => {
        if (active) setDocsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [initialDocumentId]);

  useEffect(() => {
    let active = true;
    fetch("/api/profile/consent")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { shareDoubts?: boolean };
      })
      .then((json) => {
        if (active && json) {
          setShareDoubts(json.shareDoubts === true);
        }
      })
      .catch(() => {
        // Default stays off (false).
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleConsent = async () => {
    if (savingConsent) return;
    const next = !shareDoubts;
    setSavingConsent(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/profile/consent", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shareDoubts: next }),
      });
      if (!res.ok) {
        setErrorMsg("Could not update your sharing setting. Please try again.");
        return;
      }
      setShareDoubts(next);
      setAnnouncement(
        next
          ? "Anonymous doubt sharing turned on."
          : "Anonymous doubt sharing turned off."
      );
    } catch {
      setErrorMsg("Network error while updating your sharing setting.");
    } finally {
      setSavingConsent(false);
    }
  };

  const handleNewConversation = () => {
    stopAudioPlayback();
    activeAudioIdRef.current = null;
    setAudioUrls({});
    setConversationId(null);
    setTurns([]);
    setErrorMsg(null);
    setComposer("");
    setAnnouncement("Started a new conversation.");
  };

  const askTutor = async (questionText: string, overrideMode?: TutorMode) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    if (!documentId) {
      setErrorMsg("Please select an uploaded document first.");
      return;
    }

    const activeMode = overrideMode ?? mode;
    setSending(true);
    setSendingStep("Selecting relevant pages from your document...");
    setErrorMsg(null);
    setAnnouncement("Thinking about your question...");

    const stepTimer1 = setTimeout(() => {
      setSendingStep("Generating answer and checking citations...");
    }, 900);
    const stepTimer2 = setTimeout(() => {
      setSendingStep("Checking language script and preparing next step...");
    }, 2800);

    try {
      const res = await fetch("/api/tutor/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          documentId,
          diagramId: diagramId || null,
          selectedComponentId: selectedComponentId || null,
          quizId: quizId || null,
          topic: topic.trim() || null,
          message: trimmed,
          language,
          level: activeMode === "technical" ? "technical" : "simple",
          mode: activeMode,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
        conversationId?: string;
        messageId?: string | null;
        answer?: TutorTurn["answer"];
        pageRefs?: number[];
        foundInDocument?: boolean;
        suggestedAction?: TutorTurn["suggestedAction"];
      };

      if (!res.ok || !json.answer) {
        const msg =
          json.error?.message ?? "Could not get an answer. Please try again.";
        setErrorMsg(msg);
        setAnnouncement(`Error: ${msg}`);
        return;
      }

      if (json.conversationId) {
        setConversationId(json.conversationId);
      }

      const newTurn: TutorTurn = {
        id: json.messageId ?? `turn-${turns.length + 1}`,
        messageId: json.messageId ?? null,
        question: trimmed,
        mode: activeMode,
        language,
        answer: json.answer,
        pageRefs: Array.isArray(json.pageRefs) ? json.pageRefs : [],
        foundInDocument: Boolean(json.foundInDocument),
        suggestedAction: json.suggestedAction ?? null,
      };

      setTurns((prev) => [...prev, newTurn]);
      setComposer("");

      const summary =
        newTurn.answer.fromDocument?.explanation ??
        newTurn.answer.generalKnowledge?.explanation ??
        newTurn.answer.note ??
        "";
      const refText =
        newTurn.pageRefs.length > 0
          ? ` Referenced pages: ${newTurn.pageRefs.join(", ")}.`
          : "";
      setAnnouncement(
        newTurn.foundInDocument
          ? `Tutor answered from your document: ${summary}${refText}`
          : `Not found in document. General knowledge answer: ${summary}`
      );
    } catch {
      const msg = "Network error. Please check your connection and try again.";
      setErrorMsg(msg);
      setAnnouncement(`Error: ${msg}`);
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setSendingStep("");
      setSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void askTutor(composer);
  };

  const openQuizModal = () => {
    if (!documentId) {
      setErrorMsg("Please select an uploaded document first.");
      return;
    }
    setQuizLanguage(language);
    setQuizModalOpen(true);
  };

  const handleTakeQuiz = async (chosenLanguage: SupportedLanguage) => {
    if (!documentId) {
      setErrorMsg("Please select an uploaded document first.");
      return;
    }
    setGeneratingQuiz(true);
    setErrorMsg(null);
    setAnnouncement("Generating a 5-question quiz from your document...");

    try {
      const res = await fetch("/api/quiz/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          topic: topic.trim() || selectedDoc?.title || "Key concepts",
          language: chosenLanguage,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        quizId?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.quizId) {
        const msg =
          json.error?.message ?? "Could not generate a quiz. Please try again.";
        setErrorMsg(msg);
        setAnnouncement(`Error: ${msg}`);
        setQuizModalOpen(false);
        return;
      }
      setQuizModalOpen(false);
      router.push(`/quiz/${json.quizId}`);
    } catch {
      const msg = "Network error while generating your quiz. Please try again.";
      setErrorMsg(msg);
      setAnnouncement(`Error: ${msg}`);
      setQuizModalOpen(false);
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const selectedDoc = docs.find((d) => d.id === documentId);
  const langMeta = LANGUAGE_LABELS[language];

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      {/* Screen-reader announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Header card */}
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
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                {t("tutor.title")}
              </h1>
              {selectedDoc && <Badge variant="primary">{selectedDoc.title}</Badge>}
              {diagramId && (
                <button
                  type="button"
                  onClick={() => {
                    setDiagramId("");
                    setSelectedComponentId("");
                  }}
                  aria-label="Remove diagram context"
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-highlight px-2.5 py-0.5 text-[11px] font-medium text-on-highlight cursor-pointer hover:border-primary"
                >
                  <span>
                    Diagram: {initialDiagramTitle || "Linked"}
                    {initialSelectedComponentName
                      ? ` · ${initialSelectedComponentName}`
                      : ""}
                  </span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {topic && <Badge variant="neutral">Topic: {topic}</Badge>}
              {langMeta.beta && <Badge variant="warning">Beta language</Badge>}
            </div>
            <p className="text-sm text-ink-muted">
              {t("tutor.subtitle")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              loading={generatingQuiz}
              disabled={!documentId}
              className="h-10 px-4"
              onClick={openQuizModal}
            >
              {!generatingQuiz && (
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {generatingQuiz ? t("common.creatingQuiz") : t("common.takeQuiz")}
              </span>
            </Button>
            <Button
              variant="primary"
              className="h-10 px-4"
              onClick={handleNewConversation}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t("tutor.newConversation")}</span>
            </Button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <Select
            label={t("tutor.document")}
            options={
              docs.length > 0
                ? docs.map((d) => ({ value: d.id, label: d.title }))
                : [{ value: "", label: t("tutor.noReadyDocs") }]
            }
            value={documentId}
            onChange={(event) => {
              setDocumentId(event.target.value);
              setConversationId(null);
              setTurns([]);
            }}
          />
          <Select
            label={t("tutor.language")}
            options={LANGUAGE_SELECT_OPTIONS}
            value={language}
            onChange={(event) =>
              setLanguage(event.target.value as SupportedLanguage)
            }
          />
        </div>

        {/* Mode buttons */}
        <div
          role="group"
          aria-label="Tutor response mode"
          className="flex flex-wrap items-center gap-2"
        >
          <span className="text-xs font-medium text-ink-muted">
            {t("tutor.mode")}:
          </span>
          {TUTOR_MODES.map((m) => {
            const active = mode === m;
            const modeLabel =
              m === "ask"
                ? t("tutor.modeAsk")
                : m === "simpler"
                  ? t("tutor.modeSimpler")
                  : m === "example"
                    ? t("tutor.modeExample")
                    : m === "steps"
                      ? t("tutor.modeSteps")
                      : m === "technical"
                        ? t("tutor.modeTechnical")
                        : m === "diagram"
                          ? t("tutor.modeDiagram")
                          : t("tutor.modePractice");
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(m)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? "border-primary bg-highlight text-on-highlight"
                    : "border-border-subtle bg-surface-muted text-ink hover:border-border-strong"
                }`}
              >
                {modeLabel}
              </button>
            );
          })}
        </div>
      </Card>

      {docsLoaded && docs.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <FileText className="h-7 w-7 text-ink-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-ink">
            {t("tutor.emptyUploadTitle")}
          </h2>
          <p className="max-w-md text-sm text-ink-muted">
            {t("tutor.emptyUploadText")}
          </p>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
          >
            {t("common.goToDashboard")}
          </Link>
        </Card>
      ) : (
        <>
          {/* Quiz weak-topics banner when launched from /quiz/[quizId] */}
          {quizId && initialWeakTopics.length > 0 && turns.length === 0 && (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-warning/30 bg-warning-bg/50 p-4">
              <div className="flex flex-col gap-1.5">
                <p className="font-heading text-sm font-semibold text-ink">
                  {t("tutor.weakTopicsTitle")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {initialWeakTopics.map((c) => (
                    <Badge key={c} variant="warning">
                      {c}
                    </Badge>
                  ))}
                </div>
              </div>
              <Button
                variant="primary"
                loading={sending}
                disabled={!documentId}
                className="h-10 px-4 text-xs"
                onClick={() =>
                  void askTutor(
                    `Explain my weak quiz topics simply: ${initialWeakTopics.join(", ")}`,
                    "simpler"
                  )
                }
              >
                {t("tutor.explainWeakTopics")}
              </Button>
            </Card>
          )}

          {/* Conversation turns */}
          {turns.length === 0 && (
            <Card className="flex flex-col gap-2 p-6">
              <p className="font-heading text-sm font-semibold text-ink">
                {t("tutor.emptyPromptTitle")}
              </p>
              <p className="text-xs text-ink-muted">
                {t("tutor.emptyPromptText")}
              </p>
            </Card>
          )}

          {turns.map((turn) => (
            <div key={turn.id} className="flex flex-col gap-3">
              <div className="ml-auto max-w-2xl rounded-card bg-sidebar px-5 py-3.5 text-sm leading-relaxed text-on-sidebar">
                {turn.question}
              </div>

              <Card className="flex flex-col gap-5 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary font-heading text-sm font-bold text-white"
                      aria-hidden="true"
                    >
                      A
                    </span>
                    <h2 className="font-heading text-base font-semibold text-ink">
                      ArthAI Tutor · {MODE_LABELS[turn.mode]}
                    </h2>
                    {turn.foundInDocument ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>{t("tutor.groundedBadge")}</span>
                      </Badge>
                    ) : (
                      <Badge variant="warning">{t("tutor.notInDocBadge")}</Badge>
                    )}
                    {turn.pageRefs.length > 0 && (
                      <Badge variant="primary">
                        Pages: {turn.pageRefs.join(", ")}
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {!audioUrls[turn.id] && (
                      <Button
                        variant="icon"
                        disabled={audioLoadingId !== null}
                        aria-label={
                          audioLoadingId === turn.id
                            ? "Loading audio"
                            : audioPlayingId === turn.id
                              ? "Pause answer audio"
                              : "Listen to tutor answer"
                        }
                        aria-pressed={audioPlayingId === turn.id}
                        onClick={() => void handleToggleAudio(turn)}
                        className="h-9 w-9"
                      >
                        {audioLoadingId === turn.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : audioPlayingId === turn.id ? (
                          <Pause className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                        )}
                      </Button>
                    )}
                    <SaveBundleButton
                      itemType="note"
                      sourceId={turn.messageId}
                      title={turn.question.slice(0, 80)}
                      disabled={!turn.messageId}
                      label={t("tutor.saveNote")}
                      className="h-9 px-3"
                    />
                    <Button
                      variant="outline"
                      disabled={sending}
                      className="h-9 px-3 text-xs"
                      onClick={() => void askTutor(turn.question, "simpler")}
                    >
                      {t("tutor.explainSimpler")}
                    </Button>
                  </div>
                </div>

                {audioUrls[turn.id] && (
                  <AudioPlayer
                    src={audioUrls[turn.id]}
                    label="Tutor answer audio"
                    autoPlay
                    onError={(msg) => setErrorMsg(msg)}
                  />
                )}

                {/* Part 1: From document (or honest notice if missing) */}
                {turn.foundInDocument && turn.answer.fromDocument ? (
                  <AnswerPartBlock part={turn.answer.fromDocument} t={t} />
                ) : (
                  <div className="rounded-control border border-warning/30 bg-warning-bg p-4 text-sm text-ink">
                    {turn.answer.note ??
                      "This question is not covered in your uploaded PDF."}
                  </div>
                )}

                {/* Optional note when answer came from document */}
                {turn.foundInDocument && turn.answer.note && (
                  <div className="rounded-control border border-border-subtle bg-surface p-4">
                    <h3 className="mb-1 text-xs font-semibold text-ink">
                      {t("tutor.note")}
                    </h3>
                    <p className="text-xs leading-relaxed text-ink-muted">
                      {turn.answer.note}
                    </p>
                  </div>
                )}

                {/* Part 2: General knowledge (no page numbers) */}
                {turn.answer.generalKnowledge && (
                  <div className="flex flex-col gap-3 rounded-control border border-border-subtle bg-surface/60 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="warning">
                        {t("tutor.generalBadge")}
                      </Badge>
                    </div>
                    <AnswerPartBlock part={turn.answer.generalKnowledge} t={t} />
                  </div>
                )}

                {turn.answer.practiceQuestion && (
                  <div className="rounded-control border border-border-subtle bg-surface p-4">
                    <h3 className="mb-1 text-xs font-semibold text-ink">
                      {t("tutor.practiceQuestion")}
                    </h3>
                    <p className="text-sm text-ink">
                      {turn.answer.practiceQuestion}
                    </p>
                  </div>
                )}

                {turn.suggestedAction && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/25 bg-highlight/40 px-4 py-2.5">
                    <span className="text-xs font-medium text-on-highlight">
                      Suggested next step (click to open):
                    </span>
                    {turn.suggestedAction.kind === "quiz" ? (
                      <Button
                        variant="primary"
                        onClick={openQuizModal}
                        className="h-8 px-3 text-xs"
                      >
                        {turn.suggestedAction.label}
                      </Button>
                    ) : turn.suggestedAction.kind === "audio" ? (
                      <Button
                        variant="primary"
                        onClick={() => void handleToggleAudio(turn)}
                        className="h-8 px-3 text-xs"
                      >
                        {turn.suggestedAction.label}
                      </Button>
                    ) : turn.suggestedAction.href ? (
                      <Link
                        href={turn.suggestedAction.href}
                        className="inline-flex h-8 items-center rounded-control bg-primary px-3 text-xs font-medium text-white hover:bg-primary-hover"
                      >
                        {turn.suggestedAction.label}
                      </Link>
                    ) : null}
                  </div>
                )}
              </Card>
            </div>
          ))}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-control border border-error/30 bg-error-bg px-4 py-3 text-xs font-medium text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Composer card */}
          <Card className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-muted">
                {t("tutor.optionalTopic")}
              </span>
              <input
                type="text"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder={t("tutor.topicPlaceholder")}
                aria-label="Current study topic"
                className="h-8 w-52 rounded-control border border-border-subtle bg-surface-muted px-2.5 text-xs text-ink placeholder:text-ink-muted focus:bg-card focus-visible:outline-2 focus-visible:outline-primary"
              />
            </div>

            <form onSubmit={handleSubmit} className="flex items-end gap-2.5">
              <textarea
                ref={textareaRef}
                value={composer}
                onChange={(event) => setComposer(event.target.value)}
                placeholder={t("tutor.composerPlaceholder")}
                aria-label="Ask the AI Tutor"
                maxLength={1000}
                rows={2}
                disabled={sending || transcribing}
                className="min-h-[60px] flex-1 resize-y rounded-control border border-border-subtle bg-surface-muted px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:bg-card focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary disabled:opacity-60"
              />
              <Button
                type="button"
                variant={recording ? "navy" : "outline"}
                disabled={sending || transcribing}
                aria-label={
                  recording
                    ? "Stop recording"
                    : transcribing
                      ? "Transcribing voice question"
                      : "Record voice question (up to 30 seconds)"
                }
                aria-pressed={recording}
                onClick={() => {
                  if (recording) {
                    stopRecording();
                  } else {
                    void startRecording();
                  }
                }}
                className={`h-11 px-3 ${
                  recording
                    ? "border-error bg-error text-white hover:bg-error/90"
                    : ""
                }`}
              >
                {transcribing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : recording ? (
                  <Square className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={sending}
                disabled={recording || transcribing}
                className="h-11 px-4"
              >
                <span>{sending ? t("tutor.asking") : t("tutor.send")}</span>
                {!sending && <Send className="h-4 w-4" aria-hidden="true" />}
              </Button>
            </form>
            {(sending && sendingStep) && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 text-xs font-medium text-primary"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>{sendingStep}</span>
              </div>
            )}
            {(recording || transcribing) && (
              <p className="text-xs font-medium text-ink-muted">
                {recording
                  ? `Recording… 0:${String(recordSeconds).padStart(2, "0")} / 0:${MAX_RECORDING_SECONDS} (tap stop when done; review text before sending)`
                  : "Transcribing your voice into the question box…"}
              </p>
            )}

            <div className="flex items-start gap-2.5 border-t border-border-subtle pt-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={shareDoubts}
                disabled={savingConsent}
                onClick={() => void handleToggleConsent()}
                className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 ${
                  shareDoubts
                    ? "border-primary bg-primary"
                    : "border-border-strong bg-surface-muted"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    shareDoubts ? "translate-x-4" : "translate-x-0.5"
                  }`}
                />
              </button>
              <span className="text-[11px] leading-snug text-ink-muted">
                <strong className="font-medium text-ink">
                  {t("tutor.consentTitle")}
                </strong>{" "}
                — {t("tutor.consentDesc")}
              </span>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
