"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n/i18n-provider";
import {
  TOUR_STEPS,
  pathnameToTourKey,
  type TourKey,
} from "@/lib/tour/steps";
import { GuidedTourOverlay } from "./guided-tour-overlay";

interface TourContextValue {
  loaded: boolean;
  completedKeys: Set<TourKey>;
  replayAll: () => Promise<void>;
  replayTour: (key: TourKey, href?: string) => Promise<void>;
}

const TourContext = createContext<TourContextValue>({
  loaded: false,
  completedKeys: new Set(),
  replayAll: async () => {},
  replayTour: async () => {},
});

export function useTour() {
  return useContext(TourContext);
}

export function TourProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();

  const [loaded, setLoaded] = useState(false);
  const [completedKeys, setCompletedKeys] = useState<Set<TourKey>>(new Set());
  const [activeTour, setActiveTour] = useState<TourKey | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const forceOpenRef = useRef<TourKey | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/tour")
      .then(async (res) => {
        if (!res.ok) return { completedKeys: [] as TourKey[] };
        const json = (await res.json().catch(() => ({}))) as {
          completedKeys?: string[];
        };
        return {
          completedKeys: (json.completedKeys ?? []) as TourKey[],
        };
      })
      .then((data) => {
        if (!active) return;
        setCompletedKeys(new Set(data.completedKeys));
      })
      .catch(() => {
        // Non-critical: never block the app if tour state fails to load
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const markCompleted = useCallback((key: TourKey) => {
    setCompletedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    void fetch("/api/tour", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tourKey: key }),
    }).catch(() => {
      // Never block UI if save fails
    });
  }, []);

  // Automatically show welcome (first login) or current page's tour on first visit
  useEffect(() => {
    if (!loaded || activeTour) return;

    const pendingForce = forceOpenRef.current;
    if (pendingForce) {
      forceOpenRef.current = null;
      queueMicrotask(() => {
        setActiveTour(pendingForce);
        setStepIndex(0);
      });
      return;
    }

    if (!completedKeys.has("welcome")) {
      queueMicrotask(() => {
        setActiveTour("welcome");
        setStepIndex(0);
      });
      return;
    }

    const pageKey = pathnameToTourKey(pathname);
    if (pageKey && pageKey !== "teacher-insights" && !completedKeys.has(pageKey)) {
      queueMicrotask(() => {
        setActiveTour(pageKey);
        setStepIndex(0);
      });
    }
  }, [loaded, pathname, completedKeys, activeTour]);

  const handleClose = useCallback(() => {
    if (activeTour) {
      markCompleted(activeTour);
    }
    setActiveTour(null);
    setStepIndex(0);
  }, [activeTour, markCompleted]);

  const handleStartWelcome = useCallback(() => {
    markCompleted("welcome");
    setActiveTour("sidebar");
    setStepIndex(0);
  }, [markCompleted]);

  const handleNext = useCallback(() => {
    if (!activeTour) return;
    const steps = TOUR_STEPS[activeTour];
    if (stepIndex < steps.length - 1) {
      setStepIndex((i) => i + 1);
      return;
    }
    markCompleted(activeTour);
    const finished = activeTour;
    setActiveTour(null);
    setStepIndex(0);

    // After sidebar tour finishes on first visit, show current page tour if unseen
    if (finished === "sidebar") {
      const pageKey = pathnameToTourKey(pathname);
      if (
        pageKey &&
        pageKey !== "teacher-insights" &&
        !completedKeys.has(pageKey)
      ) {
        setTimeout(() => {
          setActiveTour(pageKey);
          setStepIndex(0);
        }, 180);
      }
    }
  }, [activeTour, stepIndex, markCompleted, pathname, completedKeys]);

  const handleBack = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  const replayAll = useCallback(async () => {
    setCompletedKeys(new Set());
    await fetch("/api/tour", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }).catch(() => {});
    forceOpenRef.current = "welcome";
    if (pathname !== "/dashboard") {
      router.push("/dashboard");
    } else {
      forceOpenRef.current = null;
      setActiveTour("welcome");
      setStepIndex(0);
    }
  }, [pathname, router]);

  const replayTour = useCallback(
    async (key: TourKey, href?: string) => {
      setCompletedKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      await fetch("/api/tour", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tourKey: key }),
      }).catch(() => {});
      forceOpenRef.current = key;
      if (href && pathname !== href) {
        router.push(href);
      } else {
        forceOpenRef.current = null;
        setActiveTour(key);
        setStepIndex(0);
      }
    },
    [pathname, router]
  );

  const contextValue = useMemo<TourContextValue>(
    () => ({ loaded, completedKeys, replayAll, replayTour }),
    [loaded, completedKeys, replayAll, replayTour]
  );

  const steps = activeTour ? TOUR_STEPS[activeTour] : [];

  return (
    <TourContext.Provider value={contextValue}>
      {children}
      {activeTour && steps.length > 0 && (
        <GuidedTourOverlay
          steps={steps}
          stepIndex={stepIndex}
          isWelcome={activeTour === "welcome"}
          labels={{
            startGuide: t("tour.startGuide"),
            skip: t("tour.skip"),
            next: t("tour.next"),
            back: t("tour.back"),
            done: t("tour.done"),
            stepOf: t("tour.stepOf"),
            of: t("tour.of"),
          }}
          translate={(key) => t(key)}
          onStartWelcome={handleStartWelcome}
          onNext={handleNext}
          onBack={handleBack}
          onSkip={handleClose}
        />
      )}
    </TourContext.Provider>
  );
}
