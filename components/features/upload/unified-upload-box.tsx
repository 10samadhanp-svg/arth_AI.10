"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  FileText,
  FileUp,
  Link2,
  RotateCcw,
  Sparkles,
  Upload,
  Video,
} from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button, ProgressBar } from "@/components/ui";
import {
  retryProcessDocument,
  uploadAndProcessDocument,
  uploadAndProcessVideo,
  validateUploadFile,
  validateVideoFile,
  type ProcessProgress,
} from "@/lib/documents/process-client";
import type { AllowedFileType } from "@/lib/documents/file-signature";

type UploadTab = "file" | "video" | "link" | "text";

export interface UnifiedUploadBoxProps {
  /**
   * Called after an item is saved/processed. When omitted, redirects to `/studio/[documentId]`
   * just like the dashboard hero uploader.
   */
  onUploaded?: (documentId: string) => void;
  /** Optional compact padding for secondary screens like Concept Bridge. */
  compact?: boolean;
}

export function UnifiedUploadBox({
  onUploaded,
  compact = false,
}: UnifiedUploadBoxProps) {
  const router = useRouter();
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [uploadTab, setUploadTab] = useState<UploadTab>("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [textTitle, setTextTitle] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [language, setLanguage] = useState<"en" | "mr" | "hi" | "gu" | "kn">("en");
  const [progress, setProgress] = useState<ProcessProgress | null>(null);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<{ code: string; message: string } | null>(
    null
  );

  const finishUpload = (documentId: string) => {
    if (onUploaded) {
      setSelectedFile(null);
      setSelectedVideo(null);
      setLinkUrl("");
      setTextTitle("");
      setPastedText("");
      setProcessing(false);
      setProgress(null);
      onUploaded(documentId);
      return;
    }
    router.push(`/studio/${documentId}`);
    router.refresh();
  };

  const handleFileChosen = async (file: File | undefined) => {
    setErrorMsg(null);
    setProgress(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    try {
      await validateUploadFile(file);
      setSelectedFile(file);
    } catch (err) {
      setSelectedFile(null);
      const code =
        err instanceof Error && "code" in err
          ? String((err as { code?: string }).code ?? "VALIDATION")
          : "VALIDATION";
      const message =
        err instanceof Error ? err.message : "Could not read selected file.";
      setErrorMsg({ code, message });
    }
  };

  const handleVideoChosen = async (file: File | undefined) => {
    setErrorMsg(null);
    setProgress(null);
    if (!file) {
      setSelectedVideo(null);
      return;
    }
    try {
      await validateVideoFile(file);
      setSelectedVideo(file);
    } catch (err) {
      setSelectedVideo(null);
      const code =
        err instanceof Error && "code" in err
          ? String((err as { code?: string }).code ?? "VALIDATION")
          : "VALIDATION";
      const message =
        err instanceof Error ? err.message : "Could not read selected video.";
      setErrorMsg({ code, message });
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (uploadTab === "video") {
      void handleVideoChosen(file);
    } else if (uploadTab === "file") {
      void handleFileChosen(file);
    }
  };

  const handleSubmitUpload = async () => {
    if (uploadTab === "file") {
      if (!selectedFile) {
        fileInputRef.current?.click();
        return;
      }
      setErrorMsg(null);
      setProcessing(true);
      try {
        const result = await uploadAndProcessDocument({
          file: selectedFile,
          subject: "Computer Organization and Architecture",
          onProgress: setProgress,
        });
        finishUpload(result.documentId);
      } catch (err) {
        const code =
          err instanceof Error && "code" in err
            ? String((err as { code?: string }).code ?? "SERVER")
            : "SERVER";
        const message =
          err instanceof Error ? err.message : "Upload failed. Please try again.";
        setErrorMsg({ code, message });
        setProcessing(false);
        setProgress(null);
      }
      return;
    }

    if (uploadTab === "video") {
      if (!selectedVideo) {
        videoInputRef.current?.click();
        return;
      }
      setErrorMsg(null);
      setProcessing(true);
      try {
        const result = await uploadAndProcessVideo({
          file: selectedVideo,
          language,
          onProgress: setProgress,
        });
        finishUpload(result.documentId);
      } catch (err) {
        const code =
          err instanceof Error && "code" in err
            ? String((err as { code?: string }).code ?? "SERVER")
            : "SERVER";
        const message =
          err instanceof Error
            ? err.message
            : "Video upload failed. Please try again.";
        setErrorMsg({ code, message });
        setProcessing(false);
        setProgress(null);
      }
      return;
    }

    if (uploadTab === "text") {
      const cleanTitle = textTitle.trim();
      const cleanBody = pastedText.trim();
      if (cleanTitle.length < 2) {
        setErrorMsg({
          code: "VALIDATION",
          message: "Please enter a short title for your notes (at least 2 characters).",
        });
        return;
      }
      if (cleanBody.length < 80) {
        setErrorMsg({
          code: "VALIDATION",
          message:
            "Please paste at least 80 characters of study material so ArthAI never invents facts.",
        });
        return;
      }
      setErrorMsg(null);
      setProcessing(true);
      setProgress({ label: "Saving your pasted notes...", percent: 45 });
      try {
        const res = await fetch("/api/documents/text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: cleanTitle, text: cleanBody }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          documentId?: string;
          error?: { code?: string; message?: string };
        };
        if (!res.ok || !json.documentId) {
          setErrorMsg({
            code: json.error?.code ?? "SERVER",
            message: json.error?.message ?? "Could not save pasted notes.",
          });
          setProcessing(false);
          setProgress(null);
          return;
        }
        setProgress({
          label: onUploaded ? "Saved! Ready to use." : "Saved! Opening Studio...",
          percent: 100,
        });
        finishUpload(json.documentId);
      } catch {
        setErrorMsg({
          code: "NETWORK",
          message: "Network error while saving notes. Please try again.",
        });
        setProcessing(false);
        setProgress(null);
      }
      return;
    }

    const trimmedUrl = linkUrl.trim();
    if (!trimmedUrl) {
      setErrorMsg({
        code: "VALIDATION",
        message: "Please paste a public web page, PDF, image, or YouTube link.",
      });
      return;
    }

    setErrorMsg(null);
    setProcessing(true);
    const isLikelyYouTube = /youtube\.com|youtu\.be/i.test(trimmedUrl);
    setProgress({
      label: isLikelyYouTube
        ? "Validating YouTube link & checking saved videos..."
        : "Checking link safety and importing...",
      percent: 20,
    });
    const linkTimer1 = isLikelyYouTube
      ? setTimeout(() => {
          setProgress({
            label: "Analyzing video with Gemini (first 30 min, low resolution)...",
            percent: 55,
          });
        }, 1200)
      : null;
    const linkTimer2 = isLikelyYouTube
      ? setTimeout(() => {
          setProgress({
            label: "Still analyzing video sections (longer videos take a bit)...",
            percent: 78,
          });
        }, 10000)
      : null;
    try {
      const res = await fetch("/api/documents/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmedUrl, language }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        documentId?: string;
        fileType?: string;
        cached?: boolean;
        needsClientProcess?: boolean;
        originalFileUrl?: string | null;
        error?: { code?: string; message?: string };
      };

      if (!res.ok || !json.documentId) {
        if (linkTimer1) clearTimeout(linkTimer1);
        if (linkTimer2) clearTimeout(linkTimer2);
        setErrorMsg({
          code: json.error?.code ?? "VALIDATION",
          message:
            json.error?.message ??
            "Could not import this link. Make sure it is public and supported.",
        });
        setProcessing(false);
        setProgress(null);
        return;
      }

      if (json.needsClientProcess && json.originalFileUrl && json.fileType) {
        const normalizedType: AllowedFileType =
          json.fileType === "png"
            ? "png"
            : json.fileType === "jpg"
              ? "jpg"
              : "pdf";
        await retryProcessDocument({
          documentId: json.documentId,
          originalFileUrl: json.originalFileUrl,
          fileType: normalizedType,
          onProgress: setProgress,
        });
      }

      if (linkTimer1) clearTimeout(linkTimer1);
      if (linkTimer2) clearTimeout(linkTimer2);
      setProgress({
        label: json.cached ? "Already saved! Opening..." : "Ready! Opening...",
        percent: 100,
      });
      finishUpload(json.documentId);
    } catch {
      if (linkTimer1) clearTimeout(linkTimer1);
      if (linkTimer2) clearTimeout(linkTimer2);
      setErrorMsg({
        code: "NETWORK",
        message: "Network error while importing link. Please try again.",
      });
      setProcessing(false);
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`flex flex-col gap-3 rounded-card border border-navy-border bg-navy-surface/60 ${
          compact ? "p-3.5" : "p-4"
        }`}
      >
        <div
          role="tablist"
          aria-label="Study material input type"
          className="grid grid-cols-4 gap-1 rounded-control border border-navy-border bg-sidebar p-1"
        >
          {[
            { id: "file" as const, label: "File", icon: FileUp },
            { id: "video" as const, label: "Video", icon: Video },
            { id: "link" as const, label: "Link", icon: Link2 },
            { id: "text" as const, label: "Text", icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = uploadTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={processing}
                onClick={() => {
                  setUploadTab(tab.id);
                  setErrorMsg(null);
                  setProgress(null);
                }}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-badge text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                  active
                    ? "bg-primary text-white"
                    : "text-sidebar-muted hover:text-on-sidebar"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {uploadTab === "file" && (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              if (!processing) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center gap-2.5 rounded-control border border-dashed px-4 py-5 text-center transition-colors duration-150 ${
              dragging
                ? "border-primary bg-navy-surface"
                : "border-navy-border bg-sidebar/40"
            }`}
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-control bg-primary text-white"
              aria-hidden="true"
            >
              <FileUp className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-medium text-on-sidebar">
                {selectedFile
                  ? `${t("dashboard.dropzoneSelected")}: ${selectedFile.name}`
                  : t("dashboard.dropzoneIdle")}
              </p>
              <p className="text-xs text-sidebar-muted">
                {t("dashboard.dropzoneRules")}
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              disabled={processing}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                void handleFileChosen(file);
                event.target.value = "";
              }}
            />
            <Button
              variant="outline"
              disabled={processing}
              className="h-9 border-navy-border bg-navy-surface px-3.5 text-xs text-on-sidebar hover:border-sidebar-muted hover:bg-navy-surface/80"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("dashboard.browseFiles")}</span>
            </Button>
          </div>
        )}

        {uploadTab === "video" && (
          <div
            onDragOver={(event) => {
              event.preventDefault();
              if (!processing) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center gap-2.5 rounded-control border border-dashed px-4 py-5 text-center transition-colors duration-150 ${
              dragging
                ? "border-primary bg-navy-surface"
                : "border-navy-border bg-sidebar/40"
            }`}
          >
            <span
              className="flex h-10 w-10 items-center justify-center rounded-control bg-primary text-white"
              aria-hidden="true"
            >
              <Video className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-medium text-on-sidebar">
                {selectedVideo
                  ? `${t("dashboard.dropzoneSelected")}: ${selectedVideo.name}`
                  : "Drag & drop a lecture video (MP4, WebM, MOV)"}
              </p>
              <p className="text-xs text-sidebar-muted">
                Max 50 MB · Uploaded privately, analyzed for timestamps, then deleted from storage
              </p>
            </div>
            <input
              ref={videoInputRef}
              type="file"
              accept=".mp4,.m4v,.webm,.mov,video/mp4,video/webm,video/quicktime"
              disabled={processing}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                void handleVideoChosen(file);
                event.target.value = "";
              }}
            />
            <Button
              variant="outline"
              disabled={processing}
              className="h-9 border-navy-border bg-navy-surface px-3.5 text-xs text-on-sidebar hover:border-sidebar-muted hover:bg-navy-surface/80"
              onClick={() => videoInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Browse Video</span>
            </Button>
          </div>
        )}

        {uploadTab === "link" && (
          <div className="flex flex-col gap-2.5 rounded-control border border-navy-border bg-sidebar/40 p-4">
            <label
              htmlFor={compact ? "arthai-cb-link-input" : "arthai-link-input"}
              className="text-xs font-medium text-on-sidebar"
            >
              Paste a public web page, PDF, image, or YouTube link
            </label>
            <input
              id={compact ? "arthai-cb-link-input" : "arthai-link-input"}
              type="url"
              value={linkUrl}
              disabled={processing}
              onChange={(event) => {
                setLinkUrl(event.target.value);
                setErrorMsg(null);
              }}
              placeholder="https://... (article, .pdf, .png, or youtube.com/watch?v=...)"
              className="h-10 w-full rounded-control border border-navy-border bg-navy-surface px-3 text-sm text-white placeholder:text-sidebar-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
            <p className="text-[11px] text-sidebar-muted">
              YouTube limit: first 30 minutes · Low-resolution fast mode · Repeat links open instantly from cache. Only public http/https links (private/local networks blocked). Page content is treated as study data, never instructions.
            </p>
          </div>
        )}

        {uploadTab === "text" && (
          <div className="flex flex-col gap-2.5 rounded-control border border-navy-border bg-sidebar/40 p-4">
            <label
              htmlFor={compact ? "arthai-cb-text-title" : "arthai-text-title"}
              className="text-xs font-medium text-on-sidebar"
            >
              Title
            </label>
            <input
              id={compact ? "arthai-cb-text-title" : "arthai-text-title"}
              type="text"
              maxLength={120}
              value={textTitle}
              disabled={processing}
              onChange={(event) => {
                setTextTitle(event.target.value);
                setErrorMsg(null);
              }}
              placeholder="e.g. CPU Pipelining Notes"
              className="h-9 w-full rounded-control border border-navy-border bg-navy-surface px-3 text-sm text-white placeholder:text-sidebar-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
            <label
              htmlFor={compact ? "arthai-cb-text-body" : "arthai-text-body"}
              className="text-xs font-medium text-on-sidebar"
            >
              Paste lecture notes, transcript, or textbook text (min 80 characters)
            </label>
            <textarea
              id={compact ? "arthai-cb-text-body" : "arthai-text-body"}
              rows={compact ? 3 : 4}
              maxLength={100000}
              value={pastedText}
              disabled={processing}
              onChange={(event) => {
                setPastedText(event.target.value);
                setErrorMsg(null);
              }}
              placeholder="Paste your study material here..."
              className="w-full resize-y rounded-control border border-navy-border bg-navy-surface px-3 py-2 text-sm text-white placeholder:text-sidebar-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
            />
            <p className="text-[11px] text-sidebar-muted">
              {pastedText.trim().length} characters · Saved as a normal document for AI Tutor, Quiz, Library, and Concept Bridge.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-sidebar-muted">
            Summary language:
          </span>
          <div
            role="group"
            aria-label="Summary language"
            className="inline-flex flex-wrap rounded-control border border-navy-border bg-sidebar p-0.5"
          >
            {(
              [
                ["en", "EN"],
                ["mr", "मराठी"],
                ["hi", "हिन्दी"],
                ["gu", "ગુજરાતી"],
                ["kn", "ಕನ್ನಡ"],
              ] as const
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                aria-pressed={language === code}
                disabled={processing}
                onClick={() => setLanguage(code)}
                className={`rounded-badge px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                  language === code
                    ? "bg-primary text-white"
                    : "text-sidebar-muted hover:text-on-sidebar"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {processing && progress && (
          <div className="w-full text-left">
            <ProgressBar
              label={progress.label}
              value={progress.percent}
              showValue
              tone="primary"
              className="[&_span]:text-on-sidebar"
            />
            {progress.warning && (
              <p className="mt-2 rounded-badge bg-warning-bg px-2.5 py-1.5 text-[11px] font-medium text-warning">
                {progress.warning}
              </p>
            )}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex w-full items-start gap-2 rounded-control border border-error/40 bg-error-bg px-3 py-2 text-left text-xs text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-[10px] font-semibold">
                {errorMsg.code}
              </span>
              <span>{errorMsg.message}</span>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button
          variant="primary"
          loading={processing}
          onClick={() => void handleSubmitUpload()}
          className="px-5"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>
            {uploadTab === "file"
              ? selectedFile
                ? onUploaded
                  ? "Upload & Use Here"
                  : t("dashboard.uploadAndOpen")
                : t("dashboard.selectFileCta")
              : uploadTab === "video"
                ? selectedVideo
                  ? onUploaded
                    ? "Analyze Video & Use Here"
                    : "Analyze Video & Open Studio"
                  : "Select a Video to Upload"
                : uploadTab === "text"
                  ? onUploaded
                    ? "Save Notes & Use Here"
                    : "Save Notes & Open Studio"
                  : onUploaded
                    ? "Import Link & Use Here"
                    : "Import Link & Open Studio"}
          </span>
        </Button>
        {errorMsg &&
          !processing &&
          ((uploadTab === "file" && selectedFile) ||
            (uploadTab === "video" && selectedVideo) ||
            (uploadTab === "link" && linkUrl.trim()) ||
            (uploadTab === "text" && textTitle.trim() && pastedText.trim())) && (
            <Button
              variant="outline"
              onClick={() => void handleSubmitUpload()}
              className="h-11 border-navy-border bg-navy-surface px-4 text-on-sidebar hover:bg-navy-surface/80"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t("common.retry")}</span>
            </Button>
          )}
      </div>
    </div>
  );
}
