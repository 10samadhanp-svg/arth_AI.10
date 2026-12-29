/**
 * Pure YouTube URL parsing and timestamp conversion helpers (Stage 15A).
 * Accepts ONLY public single-video YouTube URLs.
 */

export interface ParsedYouTubeVideo {
  videoId: string;
  canonicalUrl: string;
}

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

export function parseYouTubeUrl(rawUrl: string): ParsedYouTubeVideo | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return null;
  }

  let candidateId: string | null = null;

  if (host === "youtu.be" || host === "www.youtu.be") {
    const seg = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    candidateId = seg;
  } else if (parsed.pathname === "/watch") {
    candidateId = parsed.searchParams.get("v");
  } else if (parsed.pathname.startsWith("/shorts/")) {
    candidateId = parsed.pathname.split("/")[2] ?? "";
  } else if (parsed.pathname.startsWith("/embed/")) {
    candidateId = parsed.pathname.split("/")[2] ?? "";
  }

  if (!candidateId || !VIDEO_ID_REGEX.test(candidateId)) {
    return null;
  }

  return {
    videoId: candidateId,
    canonicalUrl: `https://www.youtube.com/watch?v=${candidateId}`,
  };
}

/**
 * Converts "MM:SS" or "HH:MM:SS" into integer seconds for YouTube `&t=` deep links.
 */
export function timestampToSeconds(timestamp: string): number {
  const parts = timestamp
    .trim()
    .split(":")
    .map((p) => Number(p));

  if (parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return 0;
  }
  if (parts.length === 2) {
    return Math.floor(parts[0] * 60 + parts[1]);
  }
  if (parts.length === 3) {
    return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  }
  return 0;
}
