"use client";

import { useCallback, useEffect, useState } from "react";
import { TOUR_STEPS } from "@/lib/tour/steps";
import { en } from "@/lib/i18n/en";
import { GuidedTourOverlay } from "./guided-tour-overlay";

const TOUR_KEY = "teacher-insights" as const;

export function TeacherTour() {
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/tour")
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json().catch(() => ({}))) as {
          completedKeys?: string[];
        };
      })
      .then((json) => {
        if (!active || !json) return;
        const done = (json.completedKeys ?? []).includes(TOUR_KEY);
        if (!done) {
          setOpen(true);
          setStepIndex(0);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const finish = useCallback(() => {
    setOpen(false);
    setStepIndex(0);
    void fetch("/api/tour", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tourKey: TOUR_KEY }),
    }).catch(() => {});
  }, []);

  const steps = TOUR_STEPS[TOUR_KEY];

  if (!open) return null;

  return (
    <GuidedTourOverlay
      steps={steps}
      stepIndex={stepIndex}
      labels={{
        startGuide: en["tour.startGuide"],
        skip: en["tour.skip"],
        next: en["tour.next"],
        back: en["tour.back"],
        done: en["tour.done"],
        stepOf: en["tour.stepOf"],
        of: en["tour.of"],
      }}
      translate={(key) => en[key]}
      onNext={() => {
        if (stepIndex < steps.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          finish();
        }
      }}
      onBack={() => setStepIndex((i) => Math.max(0, i - 1))}
      onSkip={finish}
    />
  );
}
