export type TimingMode = "provider" | "estimated";

export interface TimingSpan {
  index: number;
  text: string;
  startTime: number;
  endTime: number;
}

const ABBREVIATIONS = [
  "e.g.",
  "i.e.",
  "etc.",
  "fig.",
  "dr.",
  "mr.",
  "mrs.",
  "ms.",
  "vs.",
  "no.",
  "prof.",
  "approx.",
];

/**
 * Splits English or Indic (Devanagari/Gujarati/Kannada) text into clean spoken sentences.
 * Avoids breaking on decimal numbers (e.g. 3.14) or common abbreviations (e.g. Fig., e.g.).
 */
export function splitIntoSentences(rawText: string): string[] {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const isDevanagariStop = ch === "।" || ch === "॥";
    const isEndPunct = ch === "." || ch === "?" || ch === "!" || isDevanagariStop;

    if (!isEndPunct) continue;

    // Skip decimal numbers like 3.14
    if (
      ch === "." &&
      i > 0 &&
      i + 1 < cleaned.length &&
      /\d/.test(cleaned[i - 1]) &&
      /\d/.test(cleaned[i + 1])
    ) {
      continue;
    }

    // Require whitespace or end-of-string after punctuation
    const nextChar = cleaned[i + 1];
    if (nextChar !== undefined && !/\s/.test(nextChar) && !isDevanagariStop) {
      continue;
    }

    // Collapse double danda "॥"
    let endIdx = i + 1;
    if (ch === "।" && cleaned[endIdx] === "।") {
      endIdx += 1;
      i += 1;
    }

    const candidate = cleaned.slice(start, endIdx).trim();
    if (ch === "." && candidate) {
      const lower = candidate.toLowerCase();
      if (ABBREVIATIONS.some((abbr) => lower.endsWith(abbr))) {
        continue;
      }
    }

    if (candidate) {
      sentences.push(candidate);
      start = endIdx;
    }
  }

  const tail = cleaned.slice(start).trim();
  if (tail) {
    sentences.push(tail);
  }

  return sentences;
}

/**
 * Computes proportional ESTIMATED sentence timing spans across a known audio duration.
 * Never represent these as exact provider-generated word timestamps.
 */
export function buildEstimatedSentenceSpans(
  sentences: readonly string[],
  durationSeconds: number
): TimingSpan[] {
  if (sentences.length === 0) return [];
  const safeDuration =
    Number.isFinite(durationSeconds) && durationSeconds > 0
      ? durationSeconds
      : 0;

  if (safeDuration <= 0) {
    return sentences.map((text, index) => ({
      index,
      text,
      startTime: 0,
      endTime: 0,
    }));
  }

  // Weight by visible non-space characters with a minimum floor so short sentences stay visible.
  const weights = sentences.map((s) => Math.max(6, s.replace(/\s+/g, "").length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  let cursor = 0;
  return sentences.map((text, index) => {
    const isLast = index === sentences.length - 1;
    const share = isLast
      ? safeDuration - cursor
      : (weights[index] / totalWeight) * safeDuration;
    const startTime = cursor;
    const endTime = isLast ? safeDuration : Math.min(safeDuration, cursor + share);
    cursor = endTime;
    return {
      index,
      text,
      startTime,
      endTime,
    };
  });
}

/**
 * Returns the index of the sentence active at `currentTime`, or -1 when empty.
 */
export function findActiveSentenceIndex(
  spans: readonly TimingSpan[],
  currentTime: number
): number {
  if (spans.length === 0) return -1;
  if (!Number.isFinite(currentTime) || currentTime <= 0) return 0;

  for (let i = 0; i < spans.length; i += 1) {
    const span = spans[i];
    if (currentTime < span.endTime || i === spans.length - 1) {
      return i;
    }
  }
  return spans.length - 1;
}

/**
 * Deterministic calm bar envelope for the dotted waveform when Web Audio live
 * frequency analysis is unavailable (e.g. CORS-restricted audio or paused state).
 */
export function buildStaticWaveformHeights(count = 42, seedText = "arthai"): number[] {
  let seed = 0;
  for (let i = 0; i < seedText.length; i += 1) {
    seed = (seed * 31 + seedText.charCodeAt(i)) % 9973;
  }

  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const wave =
      0.35 +
      0.3 * Math.sin(i * 0.48 + (seed % 7)) +
      0.22 * Math.cos(i * 0.92 + (seed % 11));
    const clamped = Math.max(0.18, Math.min(0.95, wave));
    out.push(Number(clamped.toFixed(2)));
  }
  return out;
}

export function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
