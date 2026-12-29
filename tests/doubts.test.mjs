import assert from "node:assert/strict";
import {
  filterClustersForMinStudents,
  redactPii,
} from "../lib/doubts/privacy.ts";
import { clusterDoubtsByKeyword } from "../lib/doubts/cluster.ts";

// 1. PII redaction removes emails, phone numbers, and name intros
const redacted = redactPii(
  "Hi my name is Aarav Kulkarni, email me at aarav.test@example.com or call +91 98765 43210 about ALU flags."
);
assert.equal(redacted.includes("aarav.test@example.com"), false);
assert.equal(redacted.includes("98765"), false);
assert.equal(redacted.includes("Aarav Kulkarni"), false);
assert.equal(redacted.includes("ALU flags"), true);

// Marathi name phrase redaction
const mrRedacted = redactPii("माझे नाव समाधन आहे आणि ALU समजला नाही");
assert.equal(mrRedacted.includes("समाधन"), false);
assert.equal(mrRedacted.includes("ALU"), true);

// 2. Clusters require >= 3 distinct students; IDs are never returned
const clusters = [
  {
    id: "c1",
    topic: "ALU",
    label: "ALU carry flag confusion",
    suggestion: "Work through one example.",
    count: 5,
    distinctStudentIds: new Set(["s1", "s2"]), // only 2 distinct students -> hidden!
  },
  {
    id: "c2",
    topic: "Pipelining",
    label: "Pipeline data hazards",
    suggestion: "Draw a 5-stage diagram.",
    count: 4,
    distinctStudentIds: new Set(["s1", "s2", "s3"]), // 3 distinct -> shown!
  },
];

const realVisible = filterClustersForMinStudents(clusters, 3);
assert.equal(realVisible.length, 1);
assert.equal(realVisible[0].id, "c2");
assert.equal("distinctStudentIds" in realVisible[0], false);
assert.deepEqual(Object.keys(realVisible[0]).sort(), [
  "count",
  "id",
  "label",
  "suggestion",
  "topic",
]);

// 3. Keyword clustering fallback groups CE doubts and returns summaries only
const drafted = clusterDoubtsByKeyword([
  { id: "d1", topic: "CPU", redactedQuestion: "How does ALU overflow flag work?" },
  { id: "d2", topic: "CPU", redactedQuestion: "ALU carry vs overflow difference" },
  { id: "d3", topic: "OS", redactedQuestion: "What causes deadlock?" },
]);
assert.equal(drafted.length, 2);
const aluCluster = drafted.find((c) => c.topic === "ALU");
assert.ok(aluCluster);
assert.deepEqual(aluCluster.doubtIds, ["d1", "d2"]);
assert.equal(aluCluster.label.includes("How does ALU overflow"), false);

console.log("DOUBTS_TESTS_PASSED");
