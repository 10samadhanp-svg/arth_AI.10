"use client";

import { useEffect } from "react";

function warmCurrentAssets(registration: ServiceWorkerRegistration) {
  const target =
    registration.active ?? registration.waiting ?? registration.installing;
  if (!target) return;

  const urls: string[] = [];
  if (window.location.pathname === "/offline") {
    urls.push("/offline");
  }
  document.querySelectorAll<HTMLScriptElement>("script[src]").forEach((s) => {
    if (s.src.includes("/_next/static/")) urls.push(s.src);
  });
  document
    .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
    .forEach((l) => {
      if (l.href.includes("/_next/static/")) urls.push(l.href);
    });

  if (urls.length > 0) {
    target.postMessage({ type: "CACHE_STATIC_URLS", urls });
  }
}

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    // In development, unregister any stale service worker so dev tabs never
    // serve cached pre-edit JS chunks.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ("caches" in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => k.startsWith("arthai-offline-"))
                .map((k) => caches.delete(k))
            )
          )
          .catch(() => {});
      }
      return;
    }

    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        if (cancelled) return;
        warmCurrentAssets(reg);
        if (navigator.serviceWorker.controller) {
          warmCurrentAssets(reg);
        }
        navigator.serviceWorker.ready
          .then((readyReg) => {
            if (!cancelled) warmCurrentAssets(readyReg);
          })
          .catch(() => {});
      })
      .catch(() => {
        // Ignore service worker registration errors in unsupported contexts.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
