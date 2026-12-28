export const MAX_TTS_CHARS = 3000;

interface SymbolWords {
  arrowRight: string;
  arrowLeft: string;
  arrowBoth: string;
  implies: string;
  plus: string;
  multiply: string;
  divide: string;
  equals: string;
  notEquals: string;
  lte: string;
  gte: string;
  and: string;
  percent: string;
}

const SYMBOL_WORDS: Record<string, SymbolWords> = {
  en: {
    arrowRight: " to ",
    arrowLeft: " from ",
    arrowBoth: " bidirectional with ",
    implies: " implies ",
    plus: " plus ",
    multiply: " times ",
    divide: " divided by ",
    equals: " equals ",
    notEquals: " not equal to ",
    lte: " less than or equal to ",
    gte: " greater than or equal to ",
    and: " and ",
    percent: " percent",
  },
  mr: {
    arrowRight: " कडून ",
    arrowLeft: " पासून ",
    arrowBoth: " दोन्ही दिशेने ",
    implies: " म्हणजेच ",
    plus: " अधिक ",
    multiply: " गुणिले ",
    divide: " भागिले ",
    equals: " बरोबर ",
    notEquals: " बरोबर नाही ",
    lte: " पेक्षा लहान किंवा बरोबर ",
    gte: " पेक्षा मोठे किंवा बरोबर ",
    and: " आणि ",
    percent: " टक्के",
  },
  hi: {
    arrowRight: " से ",
    arrowLeft: " की ओर से ",
    arrowBoth: " दोनों दिशाओं में ",
    implies: " अर्थात ",
    plus: " जमा ",
    multiply: " गुना ",
    divide: " भाग ",
    equals: " बराबर ",
    notEquals: " बराबर नहीं ",
    lte: " से छोटा या बराबर ",
    gte: " से बड़ा या बराबर ",
    and: " और ",
    percent: " प्रतिशत",
  },
  gu: {
    arrowRight: " થી ",
    arrowLeft: " તરફથી ",
    arrowBoth: " બંને દિશામાં ",
    implies: " એટલે કે ",
    plus: " વત્તા ",
    multiply: " ગુણ્યા ",
    divide: " ભાગ્યા ",
    equals: " બરાબર ",
    notEquals: " બરાબર નથી ",
    lte: " કરતાં નાનું અથવા બરાબર ",
    gte: " કરતાં મોટું અથવા બરાબર ",
    and: " અને ",
    percent: " ટકા",
  },
  kn: {
    arrowRight: " ಇಂದ ",
    arrowLeft: " ಕಡೆಯಿಂದ ",
    arrowBoth: " ಎರಡೂ ದಿಕ್ಕುಗಳಲ್ಲಿ ",
    implies: " ಎಂದರೆ ",
    plus: " ಕೂಡಿಸಿ ",
    multiply: " ಗುಣಿಸಿ ",
    divide: " ಭಾಗಿಸಿ ",
    equals: " ಸಮ ",
    notEquals: " ಸಮವಲ್ಲ ",
    lte: " ಗಿಂತ ಕಡಿಮೆ ಅಥವಾ ಸಮ ",
    gte: " ಗಿಂತ ಹೆಚ್ಚು ಅಥವಾ ಸಮ ",
    and: " ಮತ್ತು ",
    percent: " ಶೇಕಡಾ",
  },
};

const GENERAL_KNOWLEDGE_INTRO: Record<string, string> = {
  en: "General knowledge, not from your PDF.",
  mr: "सामान्य ज्ञान, तुमच्या पीडीएफमधील नाही.",
  hi: "सामान्य ज्ञान, आपके पीडीएफ से नहीं।",
  gu: "સામાન્ય જ્ઞાન, તમારી પીડીએફમાંથી નથી.",
  kn: "ಸಾಮಾನ್ಯ ಜ್ಞಾನ, ನಿಮ್ಮ ಪಿಡಿಎಫ್ ನಿಂದಲ್ಲ.",
};

/**
 * Strips [Page n] tags, markdown characters, and converts symbols like → and +
 * into spoken words. Caps result at MAX_TTS_CHARS.
 */
export function sanitizeForSpeech(
  rawText: string,
  language = "en",
  maxChars = MAX_TTS_CHARS
): string {
  const words = SYMBOL_WORDS[language] ?? SYMBOL_WORDS.en;
  let text = rawText;

  // Remove [Page n] / [Page 1, 2] citation tags
  text = text.replace(/\[\s*Page\s+\d+(?:\s*,\s*\d+)*\s*\]/gi, " ");
  // Remove simple markdown markers
  text = text.replace(/[*_`#]+/g, " ");
  text = text.replace(/^[•·▪▸]\s*/gm, "");

  // Replace directional and math symbols with spoken words
  text = text
    .replace(/↔|<->/g, words.arrowBoth)
    .replace(/⇒|=>/g, words.implies)
    .replace(/→|->/g, words.arrowRight)
    .replace(/←|<-/g, words.arrowLeft)
    .replace(/≤|<=/g, words.lte)
    .replace(/≥|>=/g, words.gte)
    .replace(/≠|!=/g, words.notEquals)
    .replace(/[×]/g, words.multiply)
    .replace(/[÷]/g, words.divide)
    .replace(/\+/g, words.plus)
    .replace(/=/g, words.equals)
    .replace(/&/g, words.and)
    .replace(/%/g, words.percent);

  // Clean bullets inside text and collapse whitespace
  text = text.replace(/[•·▪▸]/g, ", ");
  text = text.replace(/\s+/g, " ").trim();

  if (text.length <= maxChars) return text;

  // Truncate cleanly at a sentence or word boundary within maxChars
  const slice = text.slice(0, maxChars);
  const lastPeriod = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("। "),
    slice.lastIndexOf("? "),
    slice.lastIndexOf("! ")
  );
  if (lastPeriod > maxChars * 0.6) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace > maxChars * 0.6) {
    return slice.slice(0, lastSpace).trim();
  }
  return slice.trim();
}

interface TutorPartLike {
  explanation?: string | null;
  steps?: string[] | null;
  example?: string | null;
  takeaway?: string | null;
}

function appendPart(part: TutorPartLike | null | undefined, out: string[]) {
  if (!part) return;
  if (part.explanation?.trim()) out.push(part.explanation.trim());
  if (Array.isArray(part.steps)) {
    part.steps.forEach((step, idx) => {
      if (step?.trim()) out.push(`${idx + 1}. ${step.trim()}`);
    });
  }
  if (part.example?.trim()) out.push(part.example.trim());
  if (part.takeaway?.trim()) out.push(part.takeaway.trim());
}

/**
 * Builds clean spoken text from a saved assistant message `content` JSON.
 * Supports both the new (fromDocument/generalKnowledge) and legacy (sections) formats.
 */
export function buildTutorSpeechText(
  content: unknown,
  language = "en"
): string {
  if (typeof content === "string") {
    return sanitizeForSpeech(content, language);
  }
  if (!content || typeof content !== "object") {
    return "";
  }

  const obj = content as {
    fromDocument?: TutorPartLike | null;
    generalKnowledge?: TutorPartLike | null;
    sections?: Array<{ heading?: string; body?: string }>;
    example?: string | null;
    note?: string | null;
    practiceQuestion?: string | null;
    foundInDocument?: boolean;
  };

  const parts: string[] = [];

  if (obj.fromDocument) {
    appendPart(obj.fromDocument, parts);
  } else if (Array.isArray(obj.sections)) {
    for (const sec of obj.sections) {
      if (sec.heading?.trim()) parts.push(sec.heading.trim());
      if (sec.body?.trim()) parts.push(sec.body.trim());
    }
    if (obj.example?.trim()) parts.push(obj.example.trim());
  }

  if (obj.note?.trim()) {
    parts.push(obj.note.trim());
  }

  if (obj.generalKnowledge) {
    parts.push(GENERAL_KNOWLEDGE_INTRO[language] ?? GENERAL_KNOWLEDGE_INTRO.en);
    appendPart(obj.generalKnowledge, parts);
  }

  if (obj.practiceQuestion?.trim()) {
    parts.push(obj.practiceQuestion.trim());
  }

  return sanitizeForSpeech(parts.join(" "), language);
}

/**
 * Checks whether bytes already contain a valid RIFF/WAVE header.
 */
export function hasWavHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  return (
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  );
}

/**
 * Wraps raw 16-bit signed little-endian mono PCM bytes in a 44-byte RIFF/WAVE header.
 * If the bytes already start with a RIFF/WAVE header, returns them as-is.
 */
export function ensureWavBytes(
  rawBytes: Uint8Array,
  sampleRate = 24000
): Uint8Array {
  if (hasWavHeader(rawBytes)) return rawBytes;

  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = rawBytes.byteLength;

  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);
  const writeAscii = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);
  out.set(rawBytes, 44);

  return out;
}
