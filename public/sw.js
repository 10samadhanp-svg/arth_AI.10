const CACHE_VERSION = "arthai-offline-v1";
const PRECACHE_URLS = ["/offline"];

function shouldNeverCache(url) {
  // Never cache API calls, Supabase storage/auth, or signed URLs with tokens
  if (url.pathname.startsWith("/api/")) return true;
  if (url.hostname.endsWith(".supabase.co")) return true;
  if (url.pathname.includes("/object/sign/")) return true;
  if (url.searchParams.has("token")) return true;
  return false;
}

function isStaticAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname.endsWith(".css") ||
      url.pathname.endsWith(".js") ||
      url.pathname.endsWith(".woff2") ||
      url.pathname.endsWith(".svg") ||
      url.pathname.endsWith(".png"))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "CACHE_STATIC_URLS" || !Array.isArray(data.urls)) {
    return;
  }
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      for (const rawUrl of data.urls) {
        try {
          const parsed = new URL(rawUrl, self.location.origin);
          if (parsed.origin !== self.location.origin) continue;
          if (shouldNeverCache(parsed)) continue;
          if (parsed.pathname !== "/offline" && !isStaticAsset(parsed)) continue;
          const existing = await cache.match(parsed.href);
          if (!existing) {
            const res = await fetch(parsed.href);
            if (res && res.ok) {
              await cache.put(parsed.href, res);
            }
          }
        } catch {
          // Ignore individual asset failures while warming cache.
        }
      }
    })
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldNeverCache(url)) {
    return;
  }

  // Only cache /offline page and same-origin static assets (JS/CSS/fonts/images)
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Navigation requests: network first; fall back to cached /offline when offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (
            url.origin === self.location.origin &&
            url.pathname === "/offline" &&
            response.ok
          ) {
            const cache = await caches.open(CACHE_VERSION);
            await cache.put("/offline", response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          const offlinePage = await cache.match("/offline");
          return offlinePage || new Response("Offline", { status: 503 });
        })
    );
  }
});
