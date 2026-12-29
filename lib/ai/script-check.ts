import type { SupportedLanguage } from "./schemas";

export interface ScriptCheckResult {
  ok: boolean;
  ratio: number;
  wrongScriptCount: number;
  reason?: string;
}

const SCRIPT_PATTERNS: Record<Exclude<SupportedLanguage, "en">, RegExp> = {
  mr: /\p{Script=Devanagari}/gu,
  hi: /\p{Script=Devanagari}/gu,
  gu: /\p{Script=Gujarati}/gu,
  kn: /\p{Script=Kannada}/gu,
};

const OTHER_INDIC_SCRIPT_REGEX =
  /[\p{Script=Devanagari}\p{Script=Gujarati}\p{Script=Kannada}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Bengali}\p{Script=Malayalam}\p{Script=Gurmukhi}\p{Script=Oriya}]/gu;

const BUILTIN_TECHNICAL_TERMS = [
  "control unit",
  "operating system",
  "machine learning",
  "neural network",
  "neural networks",
  "deep learning",
  "hallucination",
  "hallucinations",
  "algorithm",
  "algorithms",
  "architecture",
  "arithmetic",
  "benchmark",
  "binary",
  "bitwise",
  "boolean",
  "browser",
  "buffer",
  "bus",
  "byte",
  "bytes",
  "cache",
  "chatgpt",
  "circuit",
  "clock",
  "compiler",
  "computer",
  "context",
  "cycle",
  "data",
  "database",
  "dataset",
  "dbms",
  "decode",
  "embedding",
  "execute",
  "fetch",
  "flag",
  "flags",
  "function",
  "gemini",
  "hardware",
  "input",
  "instruction",
  "interrupt",
  "kernel",
  "logic",
  "memory",
  "model",
  "network",
  "opcode",
  "operand",
  "operands",
  "output",
  "overflow",
  "pipeline",
  "pipelining",
  "pointer",
  "process",
  "processor",
  "program",
  "prompt",
  "python",
  "queue",
  "register",
  "registers",
  "scheduler",
  "scheduling",
  "server",
  "signal",
  "signals",
  "software",
  "stack",
  "storage",
  "system",
  "thread",
  "token",
  "transformer",
  "variable",
  "bias",
  "node",
  "code",
  "file",
  "page",
  "bit",
  "bits",
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripAllowedTerms(text: string, extraTerms: readonly string[] = []): string {
  let cleaned = text;

  const terms = [...BUILTIN_TECHNICAL_TERMS, ...extraTerms]
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  // Sort longest first so multi-word phrases strip cleanly before subwords
  terms.sort((a, b) => b.length - a.length);

  for (const term of terms) {
    if (!/[A-Za-z]/.test(term)) continue;
    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, "gi");
    cleaned = cleaned.replace(pattern, " ");
  }

  // Strip short all-caps acronyms (AI, ALU, CPU, RAM, API, I/O, etc.)
  cleaned = cleaned.replace(/\b[A-Z0-9]{2,6}\b/g, " ");
  cleaned = cleaned.replace(/\bI\/O\b/gi, " ");
  // Strip product/code-like camel/Pascal names containing internal uppercase (e.g. ChatGPT, JavaScript)
  cleaned = cleaned.replace(/\b[A-Za-z]*[a-z][A-Z][A-Za-z0-9]*\b/g, " ");

  return cleaned;
}

/**
 * Checks whether most non-technical letters in `text` belong to the target language's script.
 * Returns ok=true for English (`en`).
 */
export function checkTextMatchesScript(
  text: string | null | undefined,
  language: SupportedLanguage,
  extraTerms: readonly string[] = [],
  minRatio = 0.6,
  ignoreBrackets = false
): ScriptCheckResult {
  if (language === "en" || !text || text.trim().length === 0) {
    return { ok: true, ratio: 1, wrongScriptCount: 0 };
  }

  const targetRegex = SCRIPT_PATTERNS[language];
  let normalized = text.replace(/\[\s*Page\s+\d+(?:\s*,\s*\d+)*\s*\]/gi, " ");
  if (ignoreBrackets) {
    normalized = normalized.replace(/\([^)]*\)/g, " ").replace(/\[[^\]]*\]/g, " ");
  }
  const stripped = stripAllowedTerms(normalized, extraTerms);

  const targetMatches = stripped.match(targetRegex) ?? [];
  const latinMatches = stripped.match(/[A-Za-z]/g) ?? [];
  const allIndicMatches = stripped.match(OTHER_INDIC_SCRIPT_REGEX) ?? [];

  const targetCount = targetMatches.length;
  const latinCount = latinMatches.length;
  const wrongScriptCount = Math.max(0, allIndicMatches.length - targetCount);

  // Tolerate 1 stray non-target Indic glyph in a long (>= 50 char) reply
  // so valid Marathi/Hindi explanations are not dropped over a single token.
  const tolerantWrongLimit = targetCount >= 50 ? 1 : 0;
  if (wrongScriptCount > tolerantWrongLimit) {
    return {
      ok: false,
      ratio: targetCount / Math.max(1, targetCount + latinCount + wrongScriptCount),
      wrongScriptCount,
      reason: `Mixed wrong Indian script detected (${wrongScriptCount} characters).`,
    };
  }

  const totalLetters = targetCount + latinCount;
  if (totalLetters === 0) {
    return { ok: true, ratio: 1, wrongScriptCount: 0 };
  }

  const ratio = targetCount / totalLetters;
  if (ratio < minRatio) {
    return {
      ok: false,
      ratio,
      wrongScriptCount: 0,
      reason: `Too many Roman letters (${Math.round(ratio * 100)}% target script).`,
    };
  }

  return { ok: true, ratio, wrongScriptCount: 0 };
}

export function checkConceptBridgeScript(
  output: {
    localized: string;
    analogy: string;
    takeaway: string;
    terms: Array<{ term: string }>;
  },
  language: SupportedLanguage,
  extraTerms: readonly string[] = []
): ScriptCheckResult {
  if (language === "en") return { ok: true, ratio: 1, wrongScriptCount: 0 };

  const allowed = [...extraTerms, ...output.terms.map((t) => t.term)];
  const fields: Array<[string, string]> = [
    ["localized", output.localized],
    ["analogy", output.analogy],
    ["takeaway", output.takeaway],
  ];

  for (const [name, value] of fields) {
    const res = checkTextMatchesScript(value, language, allowed);
    if (!res.ok) {
      return { ...res, reason: `${name}: ${res.reason}` };
    }
  }

  return { ok: true, ratio: 1, wrongScriptCount: 0 };
}

function collectPartTexts(
  part:
    | {
        explanation?: string | null;
        steps?: string[] | null;
        example?: string | null;
        takeaway?: string | null;
      }
    | null
    | undefined,
  out: string[]
) {
  if (!part) return;
  if (part.explanation?.trim()) out.push(part.explanation.trim());
  if (Array.isArray(part.steps)) {
    for (const s of part.steps) {
      if (s?.trim()) out.push(s.trim());
    }
  }
  if (part.example?.trim()) out.push(part.example.trim());
  if (part.takeaway?.trim()) out.push(part.takeaway.trim());
}

export function checkTutorAnswerScript(
  output: {
    fromDocument?: {
      explanation?: string | null;
      steps?: string[] | null;
      example?: string | null;
      takeaway?: string | null;
    } | null;
    generalKnowledge?: {
      explanation?: string | null;
      steps?: string[] | null;
      example?: string | null;
      takeaway?: string | null;
    } | null;
    note?: string | null;
    practiceQuestion?: string | null;
  },
  language: SupportedLanguage,
  extraTerms: readonly string[] = []
): ScriptCheckResult {
  if (language === "en") return { ok: true, ratio: 1, wrongScriptCount: 0 };

  const parts: string[] = [];
  collectPartTexts(output.fromDocument, parts);
  collectPartTexts(output.generalKnowledge, parts);
  if (output.note?.trim()) parts.push(output.note.trim());
  if (output.practiceQuestion?.trim()) parts.push(output.practiceQuestion.trim());

  const combined = parts.join(" ");
  if (!combined) return { ok: true, ratio: 1, wrongScriptCount: 0 };

  return checkTextMatchesScript(combined, language, extraTerms, 0.4, true);
}
