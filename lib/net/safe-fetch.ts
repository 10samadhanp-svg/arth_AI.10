import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const DEFAULT_MAX_LINK_BYTES = 15 * 1024 * 1024; // 15 MB
export const DEFAULT_FETCH_TIMEOUT_MS = 15_000; // 15 seconds
export const DEFAULT_MAX_REDIRECTS = 3;

export class SafeFetchError extends Error {
  readonly code: "INVALID_URL" | "BLOCKED_URL" | "TOO_LARGE" | "TIMEOUT" | "FETCH_FAILED" | "UNSUPPORTED";
  constructor(
    code: SafeFetchError["code"],
    message: string
  ) {
    super(message);
    this.name = "SafeFetchError";
    this.code = code;
  }
}

/**
 * Returns true if an IPv4 address belongs to loopback, private, link-local,
 * carrier-grade NAT, multicast, documentation, or unspecified ranges.
 */
export function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a >= 224) return true; // multicast & reserved
  return false;
}

/**
 * Returns true if an IPv6 address belongs to loopback, private (ULA),
 * link-local, multicast, unspecified, or IPv4-mapped blocked ranges.
 */
export function isBlockedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase().trim();
  if (lower === "::" || lower === "::1" || lower === "0:0:0:0:0:0:0:1" || lower === "0:0:0:0:0:0:0:0") {
    return true;
  }
  // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (lower.startsWith("::ffff:")) {
    const rest = lower.slice("::ffff:".length);
    if (rest.includes(".")) {
      return isBlockedIpv4(rest);
    }
    const hexParts = rest.split(":");
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isBlockedIpv4(ipv4);
      }
    }
    return true;
  }
  // Unique Local Addresses (fc00::/7)
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  // Link-local (fe80::/10)
  if (
    lower.startsWith("fe8") ||
    lower.startsWith("fe9") ||
    lower.startsWith("fea") ||
    lower.startsWith("feb")
  ) {
    return true;
  }
  // Multicast (ff00::/8)
  if (lower.startsWith("ff")) return true;
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "").trim();
  const kind = isIP(clean);
  if (kind === 4) return isBlockedIpv4(clean);
  if (kind === 6) return isBlockedIpv6(clean);
  return true;
}

export function validatePublicHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new SafeFetchError("INVALID_URL", "Please enter a valid web address starting with https:// or http://.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new SafeFetchError(
      "BLOCKED_URL",
      "Only public http:// and https:// links are allowed."
    );
  }

  if (parsed.username || parsed.password) {
    throw new SafeFetchError(
      "BLOCKED_URL",
      "Links containing embedded login credentials are not allowed."
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new SafeFetchError(
      "BLOCKED_URL",
      "Local or private network links cannot be fetched."
    );
  }

  if (isIP(host) !== 0 && isBlockedIp(host)) {
    throw new SafeFetchError(
      "BLOCKED_URL",
      "Private or loopback IP addresses are blocked for security."
    );
  }

  return parsed;
}

async function assertHostResolvesPublic(hostname: string): Promise<void> {
  const clean = hostname.replace(/^\[|\]$/g, "").trim();
  if (isIP(clean) !== 0) {
    if (isBlockedIp(clean)) {
      throw new SafeFetchError(
        "BLOCKED_URL",
        "Private or loopback IP addresses are blocked for security."
      );
    }
    return;
  }

  let records: Array<{ address: string }>;
  try {
    records = await lookup(clean, { all: true, verbatim: true });
  } catch {
    throw new SafeFetchError(
      "FETCH_FAILED",
      "Could not resolve that website address. Please check the link and try again."
    );
  }

  if (records.length === 0) {
    throw new SafeFetchError(
      "FETCH_FAILED",
      "Could not find a public address for that link."
    );
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new SafeFetchError(
        "BLOCKED_URL",
        "That link resolves to a private or local network address and was blocked."
      );
    }
  }
}

export interface SafeFetchResult {
  finalUrl: string;
  contentType: string;
  bytes: Uint8Array;
}

/**
 * Fetches a public HTTP(S) URL with SSRF checks BEFORE the first request
 * AND after every redirect hop, plus timeout and streaming byte limits.
 */
export async function safeFetchPublicUrl(
  rawUrl: string,
  options?: {
    maxBytes?: number;
    timeoutMs?: number;
    maxRedirects?: number;
  }
): Promise<SafeFetchResult> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_LINK_BYTES;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;

  let currentUrl = validatePublicHttpUrl(rawUrl);

  const deadline = Date.now() + timeoutMs;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    await assertHostResolvesPublic(currentUrl.hostname);

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new SafeFetchError(
        "TIMEOUT",
        "That link took too long to respond. Please try a smaller or faster link."
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remainingMs);

    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "ArthAI-Study-Importer/1.0",
          Accept: "text/html,application/pdf,image/png,image/jpeg,text/plain,*/*;q=0.1",
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === "AbortError") {
        throw new SafeFetchError(
          "TIMEOUT",
          "That link took too long to respond. Please try again."
        );
      }
      throw new SafeFetchError(
        "FETCH_FAILED",
        "Could not reach that link. It may be private, blocked, or offline."
      );
    }

    if (
      response.status === 301 ||
      response.status === 302 ||
      response.status === 303 ||
      response.status === 307 ||
      response.status === 308
    ) {
      clearTimeout(timer);
      if (hop >= maxRedirects) {
        throw new SafeFetchError(
          "BLOCKED_URL",
          "This link redirected too many times and was stopped."
        );
      }
      const location = response.headers.get("location");
      if (!location) {
        throw new SafeFetchError(
          "FETCH_FAILED",
          "This link returned an incomplete redirect."
        );
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = validatePublicHttpUrl(nextUrl);
      continue;
    }

    if (response.status === 401 || response.status === 403) {
      clearTimeout(timer);
      throw new SafeFetchError(
        "BLOCKED_URL",
        "That link requires sign-in or blocked access. Only public links can be imported."
      );
    }

    if (!response.ok) {
      clearTimeout(timer);
      throw new SafeFetchError(
        "FETCH_FAILED",
        `Could not download that link (HTTP ${response.status}).`
      );
    }

    const declaredLength = Number(response.headers.get("content-length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      clearTimeout(timer);
      throw new SafeFetchError(
        "TOO_LARGE",
        `That file is larger than the ${Math.round(maxBytes / (1024 * 1024))} MB link limit.`
      );
    }

    const reader = response.body?.getReader();
    if (!reader) {
      clearTimeout(timer);
      throw new SafeFetchError("FETCH_FAILED", "That link returned an empty response.");
    }

    const chunks: Uint8Array[] = [];
    let total = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            throw new SafeFetchError(
              "TOO_LARGE",
              `That link exceeded the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`
            );
          }
          chunks.push(value);
        }
      }
    } catch (err) {
      if (err instanceof SafeFetchError) throw err;
      if (err instanceof Error && err.name === "AbortError") {
        throw new SafeFetchError(
          "TIMEOUT",
          "Downloading that link timed out. Please try again."
        );
      }
      throw new SafeFetchError(
        "FETCH_FAILED",
        "Could not finish reading content from that link."
      );
    } finally {
      clearTimeout(timer);
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return {
      finalUrl: currentUrl.toString(),
      contentType: (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase(),
      bytes: merged,
    };
  }

  throw new SafeFetchError("BLOCKED_URL", "Too many redirects.");
}
