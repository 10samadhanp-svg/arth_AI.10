"use client";

import { useState } from "react";
import { Bookmark, Check } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Button } from "@/components/ui";
import type { BundleItemType } from "@/lib/bundles/snapshot";

export interface SaveBundleButtonProps {
  itemType: BundleItemType;
  sourceId: string | null | undefined;
  title?: string;
  label?: string;
  disabled?: boolean;
  className?: string;
  onSaved?: (info: { bundleId: string; alreadySaved: boolean }) => void;
  onError?: (message: string) => void;
}

export function SaveBundleButton({
  itemType,
  sourceId,
  title,
  label,
  disabled = false,
  className = "",
  onSaved,
  onError,
}: SaveBundleButtonProps) {
  const { t } = useI18n();
  const [saving, setSaving] = useState(false);
  const [savedState, setSavedState] = useState<"idle" | "saved" | "exists">(
    "idle"
  );
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleSave = async () => {
    if (!sourceId || saving) return;
    setSaving(true);
    setErrorText(null);

    try {
      const res = await fetch("/api/bundles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemType,
          sourceId,
          ...(title?.trim() ? { title: title.trim().slice(0, 140) } : {}),
        }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        bundleId?: string;
        alreadySaved?: boolean;
        error?: { message?: string };
      };

      if (!res.ok || !json.bundleId) {
        const msg =
          json.error?.message ?? "Could not save item to your library.";
        setErrorText(msg);
        onError?.(msg);
        return;
      }

      setSavedState(json.alreadySaved ? "exists" : "saved");
      onSaved?.({
        bundleId: json.bundleId,
        alreadySaved: Boolean(json.alreadySaved),
      });
    } catch {
      const msg = "Network error. Could not save item right now.";
      setErrorText(msg);
      onError?.(msg);
    } finally {
      setSaving(false);
    }
  };

  const buttonText = saving
    ? t("common.saving")
    : savedState === "exists"
      ? t("common.alreadySaved")
      : savedState === "saved"
        ? t("common.saved")
        : (label ?? t("common.saveToLibrary"));

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <Button
        variant="outline"
        loading={saving}
        disabled={disabled || !sourceId || saving}
        onClick={() => void handleSave()}
        className={`h-10 px-3 text-xs ${
          savedState !== "idle"
            ? "border-success/40 bg-success-bg/60 text-success"
            : ""
        } ${className}`}
      >
        {!saving &&
          (savedState !== "idle" ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Bookmark className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          ))}
        <span>{buttonText}</span>
      </Button>
      {errorText && (
        <span role="alert" className="text-[11px] font-medium text-error">
          {errorText}
        </span>
      )}
    </div>
  );
}
