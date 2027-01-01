"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/studio",
  "/explorer",
  "/concept-bridge",
  "/explore",
  "/tutor",
  "/library",
  "/quiz",
  "/settings",
  "/teacher",
  "/insights",
];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Listens for Supabase auth changes across browser tabs so switching or
 * signing out of an account in Tab 2 immediately refreshes or redirects Tab 1.
 */
export function AuthSessionSync() {
  const router = useRouter();
  const currentUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (active) {
          currentUserIdRef.current = data.user?.id ?? null;
        }
      })
      .catch(() => {
        // Ignore when offline or unconfigured.
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUserId = session?.user?.id ?? null;
      const prevUserId = currentUserIdRef.current;
      const pathname =
        typeof window !== "undefined" ? window.location.pathname : "";

      if (event === "SIGNED_OUT") {
        currentUserIdRef.current = null;
        if (isProtectedPath(pathname)) {
          const target =
            pathname.startsWith("/teacher") || pathname.startsWith("/insights")
              ? "/login/teacher"
              : "/login/student";
          router.replace(target);
        }
        router.refresh();
        return;
      }

      if (
        prevUserId !== undefined &&
        prevUserId !== null &&
        nextUserId !== null &&
        prevUserId !== nextUserId
      ) {
        currentUserIdRef.current = nextUserId;
        router.refresh();
        return;
      }

      if (prevUserId === null && nextUserId !== null) {
        currentUserIdRef.current = nextUserId;
        router.refresh();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router]);

  return null;
}
