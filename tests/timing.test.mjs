import assert from "node:assert/strict";
import {
  buildEstimatedSentenceSpans,
  buildStaticWaveformHeights,
  findActiveSentenceIndex,
  formatPlaybackTime,
  splitIntoSentences,
} from "../lib/audio/timing.ts";

// English sentence splitting with abbreviation & decimal preservation
const en = splitIntoSentences(
  "The ALU runs math e.g. 3.14 plus 2. Next, Fig. 1 shows the bus! Does it work? Yes."
);
assert.equal(en.length, 4);
assert.equal(en[0], "The ALU runs math e.g. 3.14 plus 2.");
assert.equal(en[1], "Next, Fig. 1 shows the bus!");
assert.equal(en[2], "Does it work?");
assert.equal(en[3], "Yes.");

// Devanagari danda sentence splitting
const mr = splitIntoSentences("ही पहिली ओळ आहे। ही दुसरी ओळ आहे? होय!");
assert.equal(mr.length, 3);
assert.equal(mr[0], "ही पहिली ओळ आहे।");
assert.equal(mr[1], "ही दुसरी ओळ आहे?");
assert.equal(mr[2], "होय!");

// Empty input
assert.deepEqual(splitIntoSentences("   "), []);

// Estimated spans cover full duration monotonically
const spans = buildEstimatedSentenceSpans(
  ["Short.", "This is a considerably longer middle sentence.", "End."],
  30
);
assert.equal(spans.length, 3);
assert.equal(spans[0].startTime, 0);
assert.equal(spans[2].endTime, 30);
assert.ok(spans[1].endTime - spans[1].startTime > spans[0].endTime - spans[0].startTime);
assert.equal(spans[0].endTime, spans[1].startTime);
assert.equal(spans[1].endTime, spans[2].startTime);

// Active sentence lookup
assert.equal(findActiveSentenceIndex(spans, 0), 0);
assert.equal(findActiveSentenceIndex(spans, spans[1].startTime + 0.1), 1);
assert.equal(findActiveSentenceIndex(spans, 999), 2);
assert.equal(findActiveSentenceIndex([], 5), -1);

// Static waveform envelope stays within safe [0.18, 0.95] range
const bars = buildStaticWaveformHeights(24, "cpu-bus");
assert.equal(bars.length, 24);
for (const h of bars) {
  assert.ok(h >= 0.18 && h <= 0.95);
}

// Time formatting
assert.equal(formatPlaybackTime(0), "0:00");
assert.equal(formatPlaybackTime(65.9), "1:05");
assert.equal(formatPlaybackTime(-3), "0:00");

console.log("TIMING_TESTS_PASSED");
