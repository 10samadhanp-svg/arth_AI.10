"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui";
import type { TourStepDef } from "@/lib/tour/steps";

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

function measureSelector(selector?: string): RectBox | null {
  if (!selector || typeof document === "undefined") return null;
  let el: Element | null = null;
  try {
    const matches = document.querySelectorAll(selector);
    for (const candidate of matches) {
      const rect = candidate.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        el = candidate;
        break;
      }
    }
  } catch {
    return null;
  }
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return {
    top: Math.max(4, r.top - 6),
    left: Math.max(4, r.left - 6),
    width: Math.min(window.innerWidth - 8, r.width + 12),
    height: Math.min(window.innerHeight - 8, r.height + 12),
  };
}

export interface GuidedTourOverlayProps {
  steps: TourStepDef[];
  stepIndex: number;
  isWelcome?: boolean;
  labels: {
    startGuide: string;
    skip: string;
    next: string;
    back: string;
    done: string;
    stepOf: string;
    of: string;
  };
  translate: (key: TourStepDef["titleKey"] | TourStepDef["bodyKey"]) => string;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  onStartWelcome?: () => void;
}

export function GuidedTourOverlay({
  steps,
  stepIndex,
  isWelcome = false,
  labels,
  translate,
  onNext,
  onBack,
  onSkip,
  onStartWelcome,
}: GuidedTourOverlayProps) {
  const step = steps[stepIndex];
  const [highlight, setHighlight] = useState<RectBox | null>(null);

  useEffect(() => {
    if (!step) return;
    const update = () => {
      if (isWelcome || !step.selector) {
        setHighlight(null);
        return;
      }
      setHighlight(measureSelector(step.selector));
    };

    // Scroll visible target gently into view once per step
    if (!isWelcome && step.selector && typeof document !== "undefined") {
      try {
        const candidates = document.querySelectorAll(step.selector);
        for (const el of candidates) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            el.scrollIntoView({ behavior: "smooth", block: "nearest" });
            break;
          }
        }
      } catch {
        // Ignore invalid selector gracefully
      }
    }

    const timer = setTimeout(update, 120);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step, isWelcome]);

  // Keyboard support: Escape skips/closes, ArrowLeft/Right moves steps
  useEffect(() => {
    if (!step) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onSkip();
      } else if (!isWelcome && event.key === "ArrowRight") {
        onNext();
      } else if (!isWelcome && event.key === "ArrowLeft" && stepIndex > 0) {
        onBack();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [step, isWelcome, stepIndex, onNext, onBack, onSkip]);

  if (!step) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= steps.length - 1;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50"
      role="dialog"
      aria-modal="false"
      aria-label={translate(step.titleKey)}
    >
      {/* Non-blocking spotlight ring around the real control (when present & visible) */}
      {highlight && (
        <div
          aria-hidden="true"
          style={{
            top: `${highlight.top}px`,
            left: `${highlight.left}px`,
            width: `${highlight.width}px`,
            height: `${highlight.height}px`,
          }}
          className="fixed rounded-card border-2 border-primary bg-primary/5 shadow-[0_0_0_9999px_rgba(16,27,54,0.32)] transition-all duration-150"
        />
      )}

      {/* Responsive card: centered bottom-docked on 390px mobile, crisp floating card on desktop */}
      <div
        className={`pointer-events-auto fixed z-10 w-[calc(100vw-24px)] max-w-sm rounded-card border border-border-strong bg-card p-4 text-ink shadow-xl sm:p-5 ${
          isWelcome || !highlight
            ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            : "bottom-3 left-1/2 -translate-x-1/2 sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {!isWelcome && (
              <p className="mb-1 font-mono text-[11px] font-semibold text-primary">
                {labels.stepOf} {stepIndex + 1} {labels.of} {steps.length}
              </p>
            )}
            <h2 className="font-heading text-base font-semibold text-ink">
              {translate(step.titleKey)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={labels.skip}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-badge text-ink-muted cursor-pointer hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-sm">
          {translate(step.bodyKey)}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="rounded-control px-2.5 py-1.5 text-xs font-medium text-ink-muted cursor-pointer hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-primary"
          >
            {labels.skip}
          </button>

          {isWelcome ? (
            <Button
              variant="primary"
              onClick={onStartWelcome ?? onNext}
              className="h-9 px-4 text-xs"
            >
              {labels.startGuide}
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              {!isFirst && (
                <Button
                  variant="outline"
                  onClick={onBack}
                  className="h-9 px-3 text-xs"
                >
                  {labels.back}
                </Button>
              )}
              <Button
                variant="primary"
                onClick={onNext}
                className="h-9 px-4 text-xs"
              >
                {isLast ? labels.done : labels.next}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
