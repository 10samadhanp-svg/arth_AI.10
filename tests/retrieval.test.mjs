import assert from "node:assert/strict";
import { retrieveDocumentContext } from "../lib/ai/retrieval.ts";

// 1. Small document (< 24,000 chars) returns all pages with [Page n] markers
const small = retrieveDocumentContext({
  pages: [
    { pageNumber: 1, text: "The CPU executes instructions." },
    { pageNumber: 2, text: "The ALU performs arithmetic and logic." },
  ],
  message: "What does ALU do?",
});
assert.equal(small.usedFullDocument, true);
assert.deepEqual(small.pageNumbers, [1, 2]);
assert.ok(small.contextText.includes("[Page 1]"));
assert.ok(small.contextText.includes("[Page 2]"));

// 2. Large document (>= 24,000 chars) picks keyword-matched chunks
const filler = "General textbook filler content without matching words. ".repeat(120);
const bigPages = [
  { pageNumber: 1, text: filler },
  { pageNumber: 2, text: filler },
  { pageNumber: 3, text: filler + " Pipelining overlaps fetch, decode, and execute stages." },
  { pageNumber: 4, text: filler },
  { pageNumber: 5, text: filler + " Interrupt handling pauses the current process." },
];
const big = retrieveDocumentContext({
  pages: bigPages,
  message: "How does pipelining work?",
  topic: "pipelining",
});
assert.equal(big.usedFullDocument, false);
assert.ok(big.pageNumbers.includes(3));
assert.ok(big.contextText.includes("Pipelining"));

console.log("RETRIEVAL_TESTS_PASSED");
