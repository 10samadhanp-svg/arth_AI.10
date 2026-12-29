import assert from "node:assert/strict";
import {
  addDaysToDateKey,
  diffDateKeys,
  summarizeTopicStatuses,
  toIstDateKey,
} from "../lib/learning/topics.ts";

// 1. Asia/Kolkata midnight boundary: 2026-12-29T18:35:00Z is 2026-12-30 00:05 IST!
assert.equal(toIstDateKey("2026-12-29T18:29:00Z"), "2026-12-29");
assert.equal(toIstDateKey("2026-12-29T18:31:00Z"), "2026-12-30");

// 2. Date key math
assert.equal(addDaysToDateKey("2026-12-29", 1), "2026-12-30");
assert.equal(addDaysToDateKey("2026-12-29", 3), "2027-01-01");
assert.equal(addDaysToDateKey("2026-12-29", 7), "2027-01-05");
assert.equal(diffDateKeys("2026-12-29", "2026-12-30"), 1);

// 3. Wrong answer marks topic weak with 1-day revision interval
const weakList = summarizeTopicStatuses(
  [
    {
      topic: "CPU",
      timeIso: "2026-12-28T10:00:00Z",
      score: 2,
      total: 5,
      wrongConcepts: ["ALU", "Control Unit"],
    },
  ],
  "2026-12-30T05:00:00Z"
);

const alu = weakList.find((t) => t.topic === "ALU");
assert.ok(alu, "ALU should be tracked");
assert.equal(alu.status, "weak");
assert.equal(alu.intervalDays, 1);
assert.equal(alu.revisionDue, true);

// 4. Subsequent clean pass marks topic learned with 3-day interval
const mastered = summarizeTopicStatuses(
  [
    {
      topic: "ALU",
      timeIso: "2026-12-25T10:00:00Z",
      score: 2,
      total: 5,
      wrongConcepts: ["ALU"],
    },
    {
      topic: "ALU",
      timeIso: "2026-12-29T10:00:00Z",
      score: 4,
      total: 5,
      wrongConcepts: [],
    },
  ],
  "2026-12-30T05:00:00Z"
);
assert.equal(mastered[0].status, "learned");
assert.equal(mastered[0].intervalDays, 3);
assert.equal(mastered[0].revisionDue, false);

// 5. Two clean passes move revision interval to 7 days
const sevenDay = summarizeTopicStatuses(
  [
    {
      topic: "Cache",
      timeIso: "2026-12-20T10:00:00Z",
      score: 4,
      total: 5,
      wrongConcepts: [],
    },
    {
      topic: "Cache",
      timeIso: "2026-12-24T10:00:00Z",
      score: 5,
      total: 5,
      wrongConcepts: [],
    },
  ],
  "2026-12-30T05:00:00Z"
);
assert.equal(sevenDay[0].status, "learned");
assert.equal(sevenDay[0].intervalDays, 7);
assert.equal(sevenDay[0].nextRevisionDayIst, "2026-12-31");

console.log("TOPICS_TESTS_PASSED");
