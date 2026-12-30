/**
 * Safe HTML-to-plain-text extraction for imported public web pages.
 * All returned text is strictly study data, never executable markup or instructions.
 */

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : " ";
    });
}

export interface ExtractedWebPage {
  title: string;
  text: string;
  pages: string[];
}

export function extractTextFromHtml(
  html: string,
  fallbackTitle: string,
  chunkSize = 3200,
  maxPages = 20
): ExtractedWebPage {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : "";
  const title = (rawTitle || fallbackTitle || "Web Page").slice(0, 120);

  let cleaned = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ");

  cleaned = cleaned
    .replace(/<\/?(p|div|section|article|li|h[1-6]|br|tr|blockquote|pre)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  cleaned = decodeHtmlEntities(cleaned)
    .replace(/[ \t\r]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();

  const maxChars = chunkSize * maxPages;
  const bounded = cleaned.slice(0, maxChars);

  const pages: string[] = [];
  let cursor = 0;
  while (cursor < bounded.length && pages.length < maxPages) {
    let end = Math.min(cursor + chunkSize, bounded.length);
    if (end < bounded.length) {
      const lastBreak = bounded.lastIndexOf("\n", end);
      if (lastBreak > cursor + chunkSize * 0.6) {
        end = lastBreak;
      } else {
        const lastSpace = bounded.lastIndexOf(" ", end);
        if (lastSpace > cursor + chunkSize * 0.6) end = lastSpace;
      }
    }
    const piece = bounded.slice(cursor, end).trim();
    if (piece) pages.push(piece);
    cursor = end;
  }

  return { title, text: bounded, pages };
}
