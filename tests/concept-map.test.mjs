import assert from "node:assert/strict";
import {
  CONCEPT_MAP_LAYOUTS,
  clipLineToBoxEdge,
  computeConceptMapLayout,
  conceptMapSchema,
  getNodeExplanation,
  getNodesNeedingDetails,
  hasRichTermDetail,
  normalizeMapLayout,
  resolveTermDetail,
  sanitizeConceptMap,
  splitPagesIntoSections,
} from "../lib/concept/map-layout.ts";

function makeNode(id, extra = {}) {
  return {
    id,
    label: `Node ${id}`,
    shortMeaning: `Short meaning for ${id}.`,
    sourceRef: "Page 1",
    ...extra,
  };
}

// 1. Deduplicates IDs & drops invalid/self-loop links on fast map outline
const raw = {
  title: "CPU Process",
  layout: "flow",
  layoutReason: "Sequential instruction cycle.",
  nodes: [makeNode("fetch"), makeNode("fetch"), makeNode("decode"), makeNode("execute")],
  links: [
    { from: "fetch", to: "decode", label: "sends data to" },
    { from: "decode", to: "execute", label: "leads to" },
    { from: "fetch", to: "fetch", label: "self" },
    { from: "decode", to: "missing", label: "broken" },
  ],
};
const clean = sanitizeConceptMap(raw);
assert.equal(clean.nodes.length, 3);
assert.equal(clean.links.length, 2);
assert.equal(conceptMapSchema.safeParse(clean).success, true);

// 2. Detects nodes needing rich details vs already-rich batched termDetails
assert.equal(getNodesNeedingDetails(clean).length, 3);
assert.equal(hasRichTermDetail(clean, clean.nodes[0]), false);

const withRich = {
  ...clean,
  termDetails: {
    fetch: {
      meaning:
        "Fetch reads the next instruction from memory into the CPU register so it can be decoded and executed safely.",
      whatMediaSays: "The PDF explains on Page 1 that PC holds the address.",
      howItWorks: "The CPU puts the PC address on the bus and reads the opcode.",
      example: "Like pulling the next recipe card from a stack.",
      exampleIsExtra: true,
      extraExplanation: "Modern CPUs prefetch multiple instructions ahead.",
      takeaway: "Every instruction cycle begins with fetch.",
      sourceRef: "Page 1",
    },
  },
};
assert.equal(conceptMapSchema.safeParse(withRich).success, true);
assert.equal(hasRichTermDetail(withRich, withRich.nodes[0]), true);
assert.equal(getNodesNeedingDetails(withRich).length, 2);
assert.equal(
  resolveTermDetail(withRich, withRich.nodes[0]).detail.exampleIsExtra,
  true
);

// 3. All 5 core layouts place nodes at distinct in-bounds coordinates
for (const layoutType of CONCEPT_MAP_LAYOUTS) {
  const sample = sanitizeConceptMap({
    ...raw,
    layout: layoutType,
    nodes: [
      makeNode("a", { group: "RAM", level: 0 }),
      makeNode("b", { group: "ROM", level: 1 }),
      makeNode("c", { group: "RAM", level: 1 }),
      makeNode("d", { group: "ROM", level: 2 }),
    ],
  });
  const computed = computeConceptMapLayout(sample);
  assert.equal(computed.positioned.length, 4, `${layoutType} node count`);
  const coords = new Set(computed.positioned.map((p) => `${p.x},${p.y}`));
  assert.equal(coords.size, 4, `${layoutType} must place nodes at distinct coordinates`);
  for (const p of computed.positioned) {
    assert.ok(p.x >= 0 && p.x + p.w <= computed.width, `${layoutType} x bounds`);
    assert.ok(p.y >= 0 && p.y + p.h <= computed.height, `${layoutType} y bounds`);
  }
}

// 4. Legacy layout normalization & old v1/v2 explanation compatibility
assert.equal(normalizeMapLayout("cycle"), "network");
assert.equal(normalizeMapLayout("cause_effect"), "flow");
const legacyMap = conceptMapSchema.safeParse({
  ...clean,
  layout: "cycle",
  nodes: [
    {
      id: "old",
      label: "Old Node",
      simpleExplanation: "Legacy one-line meaning.",
      sourceRef: "Page 2",
    },
    { id: "old2", label: "Old Node 2", sourceRef: "Page 3" },
  ],
  links: [{ from: "old", to: "old2", label: "links to" }],
  nodeDetails: {
    old2: {
      simpleExplanation:
        "Legacy v2 explanation with enough text to be considered detailed and complete for the student reading it.",
      howItWorks: "It connects through the bus.",
      sourceRef: "Page 3",
    },
  },
});
assert.equal(legacyMap.success, true);
assert.equal(legacyMap.data.layout, "network");
// Old one-line node MUST be flagged for one-time rich upgrade
assert.equal(hasRichTermDetail(legacyMap.data, legacyMap.data.nodes[0]), false);
// Already-rich legacy v2 node MUST NOT be re-generated unnecessarily
assert.equal(hasRichTermDetail(legacyMap.data, legacyMap.data.nodes[1]), true);
assert.match(
  getNodeExplanation(legacyMap.data, legacyMap.data.nodes[0]).text,
  /Legacy one-line meaning/
);

// 5. Section-by-section chunking for long content
const pages = Array.from({ length: 8 }, (_, idx) => ({
  pageNumber: idx + 1,
  text: "A".repeat(1000),
}));
const split = splitPagesIntoSections(pages, 2500, 3);
assert.equal(split.totalSections, 4);
assert.equal(split.sections.length, 3);
assert.equal(split.truncated, true);
assert.equal(split.sections[0].label, "Pages 1–2");

// 6. Box-edge clipping hits rectangle boundary
const rightEdge = clipLineToBoxEdge(100, 100, 300, 100, 84, 33);
assert.equal(rightEdge.x, 184);
assert.equal(rightEdge.y, 100);

console.log("CONCEPT_MAP_TESTS_PASSED");
