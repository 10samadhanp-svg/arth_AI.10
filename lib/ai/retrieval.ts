export interface RetrievablePage {
  pageNumber: number;
  text: string;
}

export interface RetrievedContext {
  contextText: string;
  pageNumbers: number[];
  usedFullDocument: boolean;
}

export const FULL_DOC_CHAR_LIMIT = 24_000;
const CHUNK_SIZE_CHARS = 800;
const CHUNK_OVERLAP_CHARS = 120;

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "what",
  "how",
  "why",
  "does",
  "about",
  "your",
  "are",
  "was",
  "were",
  "have",
  "has",
  "can",
  "you",
  "explain",
  "tell",
]);

function extractKeywords(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]{2,}/g) ?? [];
  return Array.from(new Set(matches.filter((w) => !STOP_WORDS.has(w))));
}

function splitPageIntoChunks(
  pageNumber: number,
  text: string
): Array<{ pageNumber: number; text: string }> {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= CHUNK_SIZE_CHARS) {
    return [{ pageNumber, text: trimmed }];
  }

  const chunks: Array<{ pageNumber: number; text: string }> = [];
  let start = 0;
  while (start < trimmed.length) {
    const end = Math.min(trimmed.length, start + CHUNK_SIZE_CHARS);
    chunks.push({ pageNumber, text: trimmed.slice(start, end).trim() });
    if (end === trimmed.length) break;
    start = end - CHUNK_OVERLAP_CHARS;
  }
  return chunks;
}

/**
 * Picks document context for the AI Tutor:
 * - Under 24,000 characters: sends every non-empty page with `[Page n]` markers.
 * - 24,000 characters or more: splits into ~800-char chunks and selects the top
 *   keyword matches against the question, topic, and recent English terms.
 */
export function retrieveDocumentContext(params: {
  pages: RetrievablePage[];
  message: string;
  topic?: string | null;
  recentTerms?: string;
}): RetrievedContext {
  const { pages, message, topic, recentTerms } = params;
  const nonEmpty = pages
    .filter((p) => p.text.trim().length > 0)
    .sort((a, b) => a.pageNumber - b.pageNumber);

  if (nonEmpty.length === 0) {
    return { contextText: "", pageNumbers: [], usedFullDocument: true };
  }

  const totalChars = nonEmpty.reduce((sum, p) => sum + p.text.trim().length, 0);
  if (totalChars < FULL_DOC_CHAR_LIMIT) {
    return {
      contextText: nonEmpty
        .map((p) => `[Page ${p.pageNumber}]\n${p.text.trim()}`)
        .join("\n\n"),
      pageNumbers: nonEmpty.map((p) => p.pageNumber),
      usedFullDocument: true,
    };
  }

  const queryKeywords = extractKeywords(
    [message, topic ?? "", recentTerms ?? ""].join(" ")
  );

  const chunks = nonEmpty.flatMap((p) => splitPageIntoChunks(p.pageNumber, p.text));
  const scored = chunks.map((chunk, index) => {
    const lower = chunk.text.toLowerCase();
    let score = 0;
    for (const kw of queryKeywords) {
      if (lower.includes(kw)) {
        score += kw.length >= 4 ? 3 : 2;
      }
    }
    return { chunk, score, index };
  });

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));

  const selected: Array<{ pageNumber: number; text: string; index: number }> = [];
  let usedChars = 0;
  const maxContextChars = FULL_DOC_CHAR_LIMIT - 2000;

  for (const item of scored) {
    if (selected.length >= 12) break;
    if (usedChars + item.chunk.text.length > maxContextChars) continue;
    selected.push({ ...item.chunk, index: item.index });
    usedChars += item.chunk.text.length;
  }

  selected.sort((a, b) =>
    a.pageNumber !== b.pageNumber ? a.pageNumber - b.pageNumber : a.index - b.index
  );

  const pageNumbers = Array.from(new Set(selected.map((s) => s.pageNumber))).sort(
    (a, b) => a - b
  );

  return {
    contextText: selected
      .map((s) => `[Page ${s.pageNumber}]\n${s.text}`)
      .join("\n\n"),
    pageNumbers,
    usedFullDocument: false,
  };
}
