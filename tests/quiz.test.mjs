import assert from "node:assert/strict";
import {
  buildQuizAttemptResult,
  getLatestWrongAnswers,
  hasDistinctOptions,
  scoreQuiz,
  shuffleQuizQuestions,
  toPublicQuizGenerateResponse,
} from "../lib/ai/quiz.ts";

const sampleQuestions = [
  {
    id: 1,
    text: "Which unit performs addition?",
    options: ["ALU", "Control Unit", "Register", "Cache"],
    correctChoice: 0,
    why: "The ALU executes arithmetic operations.",
    concept: "ALU arithmetic",
    pageRef: 2,
  },
  {
    id: 2,
    text: "Which unit decodes instructions?",
    options: ["Control Unit", "ALU", "Bus", "RAM"],
    correctChoice: 0,
    why: "The Control Unit decodes and coordinates instructions.",
    concept: "Control Unit decode",
    pageRef: 3,
  },
  {
    id: 3,
    text: "What stores data temporarily inside the CPU?",
    options: ["Registers", "Monitor", "Keyboard", "SSD"],
    correctChoice: 0,
    why: "Registers provide fast temporary CPU storage.",
    concept: "CPU Registers",
    pageRef: 4,
  },
  {
    id: 4,
    text: "What carries signals between components?",
    options: ["System Bus", "PSU", "Speaker", "Mouse"],
    correctChoice: 0,
    why: "Buses carry data, addresses, and control signals.",
    concept: "System Bus",
    pageRef: 5,
  },
  {
    id: 5,
    text: "What is volatile main memory?",
    options: ["RAM", "ROM", "HDD", "DVD"],
    correctChoice: 0,
    why: "RAM loses its contents when power is off.",
    concept: "Main Memory",
    pageRef: 6,
  },
];

// 1. Distinct options check
assert.equal(hasDistinctOptions(["ALU", "CU", "RAM", "ROM"]), true);
assert.equal(hasDistinctOptions(["ALU", "alu", "RAM", "ROM"]), false);
assert.equal(hasDistinctOptions(["ALU", " ", "RAM", "ROM"]), false);
assert.equal(hasDistinctOptions(["ALU", "CU", "RAM"]), false);

// 2. Shuffle preserves right answer text, concept, and pageRef
const shuffled = shuffleQuizQuestions(sampleQuestions, () => 0.2);
assert.equal(shuffled.length, 5);
for (let i = 0; i < sampleQuestions.length; i += 1) {
  const origRight = sampleQuestions[i].options[sampleQuestions[i].correctChoice];
  const shufRight = shuffled[i].options[shuffled[i].correctChoice];
  assert.equal(shufRight, origRight);
  assert.equal(shuffled[i].id, i + 1);
  assert.equal(shuffled[i].concept, sampleQuestions[i].concept);
  assert.equal(shuffled[i].pageRef, sampleQuestions[i].pageRef);
  assert.equal(hasDistinctOptions(shuffled[i].options), true);
}

// 3. Generate response contains NO answer keys or internal metadata anywhere
const publicPayload = toPublicQuizGenerateResponse("quiz-123", shuffled);
assert.equal(publicPayload.quizId, "quiz-123");
assert.equal(publicPayload.questions.length, 5);

const forbiddenKeys = new Set([
  "correctChoice",
  "correctIndex",
  "correct",
  "answer",
  "answerKey",
  "why",
  "reason",
  "concept",
  "pageRef",
]);

function assertNoForbiddenKeys(value) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach(assertNoForbiddenKeys);
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    assert.equal(
      forbiddenKeys.has(k),
      false,
      `Forbidden key "${k}" leaked in quiz generate response!`
    );
    assertNoForbiddenKeys(v);
  }
}
assertNoForbiddenKeys(publicPayload);

for (const q of publicPayload.questions) {
  assert.deepEqual(Object.keys(q).sort(), ["id", "options", "text"]);
  assert.equal(q.options.length, 4);
}

// 4. Server scoring, weakConcepts, and allCorrect check
const answers = shuffled.map((q, idx) => ({
  id: q.id,
  choice: idx < 3 ? q.correctChoice : (q.correctChoice + 1) % 4,
}));
const scored = scoreQuiz(shuffled, answers);
assert.equal(scored.score, 3);
assert.equal(scored.total, 5);
assert.equal(scored.allCorrect, false);
assert.deepEqual(scored.weakConcepts, ["System Bus", "Main Memory"]);
assert.equal(scored.results[0].correct, true);
assert.equal(scored.results[3].correct, false);
assert.equal(scored.results[3].correctChoice, shuffled[3].correctChoice);
assert.ok(scored.results[3].why.length > 0);

// Perfect score check
const perfectAnswers = shuffled.map((q) => ({ id: q.id, choice: q.correctChoice }));
const perfectScored = scoreQuiz(shuffled, perfectAnswers);
assert.equal(perfectScored.score, 5);
assert.equal(perfectScored.allCorrect, true);
assert.deepEqual(perfectScored.weakConcepts, []);

// 5. Attempt result log & getLatestWrongAnswers
const attemptEntry = buildQuizAttemptResult(
  shuffled,
  answers,
  scored.score,
  "2026-12-29T00:00:00.000Z"
);
assert.equal(attemptEntry.time, "2026-12-29T00:00:00.000Z");
assert.equal(attemptEntry.score, 3);
assert.equal(attemptEntry.total, 5);
assert.equal(attemptEntry.wrongAnswers.length, 2);
assert.equal(attemptEntry.wrongAnswers[0].concept, "System Bus");
assert.equal(attemptEntry.wrongAnswers[0].pageRef, 5);
assert.equal(attemptEntry.wrongAnswers[0].correctOption, "System Bus");
assert.notEqual(
  attemptEntry.wrongAnswers[0].chosenOption,
  attemptEntry.wrongAnswers[0].correctOption
);

const latestWrong = getLatestWrongAnswers([
  { time: "2026-12-28T00:00:00.000Z", score: 1, wrongAnswers: [{ concept: "Old", question: "Old Q", chosenOption: "A", correctOption: "B", pageRef: 1 }] },
  attemptEntry,
]);
assert.equal(latestWrong.length, 2);
assert.equal(latestWrong[0].concept, "System Bus");

console.log("QUIZ_TESTS_PASSED");
