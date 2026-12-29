import assert from "node:assert/strict";
import { COACH_ACTION_KINDS, pickNextCoachAction } from "../lib/learning/coach.ts";

const docId = "11111111-1111-4111-8111-111111111111";
const diagId = "22222222-2222-4222-8222-222222222222";

// Due revision takes priority
const due = pickNextCoachAction({
  documentId: docId,
  topic: "ALU",
  ownedDiagramId: diagId,
  savedMessageId: "msg-1",
  weakTopics: ["Cache"],
  dueRevisions: ["Registers"],
  foundInDocument: true,
});
assert.equal(due?.kind, "revise");
assert.ok(COACH_ACTION_KINDS.includes(due.kind));

// Weak topic suggests Concept Bridge
const weak = pickNextCoachAction({
  documentId: docId,
  topic: "ALU",
  ownedDiagramId: null,
  savedMessageId: "msg-1",
  weakTopics: ["Pipelining"],
  dueRevisions: [],
  foundInDocument: true,
});
assert.equal(weak?.kind, "concept_bridge");
assert.ok(weak?.href?.includes("Pipelining"));

// Never suggests open_diagram without an owned diagramId
const noDiag = pickNextCoachAction({
  documentId: docId,
  topic: "ALU",
  ownedDiagramId: null,
  savedMessageId: "msg-1",
  weakTopics: [],
  dueRevisions: [],
  foundInDocument: true,
});
assert.equal(noDiag?.kind, "quiz");

// Suggests open_diagram when ownedDiagramId exists
const withDiag = pickNextCoachAction({
  documentId: docId,
  topic: "ALU",
  ownedDiagramId: diagId,
  savedMessageId: "msg-1",
  weakTopics: [],
  dueRevisions: [],
  foundInDocument: true,
});
assert.equal(withDiag?.kind, "open_diagram");
assert.equal(withDiag?.href, `/explorer/${diagId}`);

// Falls back to audio if not in doc but message was saved
const audioOnly = pickNextCoachAction({
  documentId: docId,
  topic: null,
  ownedDiagramId: null,
  savedMessageId: "msg-9",
  weakTopics: [],
  dueRevisions: [],
  foundInDocument: false,
});
assert.equal(audioOnly?.kind, "audio");

// Returns null if nothing valid is available
const none = pickNextCoachAction({
  documentId: docId,
  topic: null,
  ownedDiagramId: null,
  savedMessageId: null,
  weakTopics: [],
  dueRevisions: [],
  foundInDocument: false,
});
assert.equal(none, null);

console.log("COACH_TESTS_PASSED");
