import assert from "node:assert/strict";
import {
  MAX_TTS_CHARS,
  buildTutorSpeechText,
  ensureWavBytes,
  hasWavHeader,
  sanitizeForSpeech,
} from "../lib/audio/tts-text.ts";

// Skips [Page n] tags and converts symbols to English words
const en = sanitizeForSpeech("CU → ALU: 5 + 3 = 8 [Page 1] & 100% [Page 2, 3]", "en");
assert.equal(en.includes("Page"), false);
assert.equal(en.includes("→"), false);
assert.equal(en.includes("+"), false);
assert.equal(en.includes("="), false);
assert.equal(en.includes("to"), true);
assert.equal(en.includes("plus"), true);
assert.equal(en.includes("equals"), true);
assert.equal(en.includes("percent"), true);
assert.equal(en.includes("and"), true);

// Marathi symbol words
const mr = sanitizeForSpeech("CU → ALU: 5 + 3 = 8 [Page 4]", "mr");
assert.equal(mr.includes("Page"), false);
assert.equal(mr.includes("कडून"), true);
assert.equal(mr.includes("अधिक"), true);
assert.equal(mr.includes("बरोबर"), true);

// Caps at 3000 characters
const veryLong = "Artificial intelligence learns from data. ".repeat(200);
const capped = sanitizeForSpeech(veryLong, "en");
assert.ok(capped.length <= MAX_TTS_CHARS);
assert.ok(capped.length > 0);

// New tutor answer shape with generalKnowledge intro
const speech = buildTutorSpeechText(
  {
    fromDocument: {
      explanation: "AI learns patterns [Page 1].",
      steps: ["Input → Model", "Output = Prediction"],
      example: "2 + 2 = 4",
      takeaway: "AI mimics reasoning.",
    },
    generalKnowledge: {
      explanation: "ChatGPT uses transformers.",
      steps: [],
      example: null,
      takeaway: null,
    },
    note: null,
    practiceQuestion: "What is AI?",
  },
  "en"
);
assert.equal(speech.includes("[Page"), false);
assert.equal(speech.includes("to"), true);
assert.equal(speech.includes("General knowledge, not from your PDF."), true);
assert.equal(speech.includes("What is AI?"), true);

// Legacy sections shape
const legacy = buildTutorSpeechText(
  {
    sections: [{ heading: "ALU", body: "A + B = C [Page 2]" }],
    example: null,
    note: null,
    practiceQuestion: null,
  },
  "en"
);
assert.equal(legacy.includes("Page"), false);
assert.equal(legacy.includes("plus"), true);

// ensureWavBytes wraps raw PCM into a valid RIFF/WAVE header
const pcm = new Uint8Array([0, 0, 1, 0, 2, 0]);
const wav = ensureWavBytes(pcm, 24000);
assert.equal(wav.byteLength, 44 + pcm.byteLength);
assert.equal(hasWavHeader(wav), true);
// Existing WAV header is returned unchanged
assert.equal(ensureWavBytes(wav, 24000), wav);

console.log("TTS_TEXT_TESTS_PASSED");
