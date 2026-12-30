import assert from "node:assert/strict";
import {
  CONCEPT_MAP_LAYOUTS,
  clipLineToBoxEdge,
  computeConceptMapLayout,
  conceptMapSchema,
  getNodeExplanation,
  normalizeMapLayout,
  sanitizeConceptMap,
  splitPagesIntoSections,
} from "../lib/concept/map-layout.ts";

function makeNode(id, extra = {}) {
  return {
    id,
    label: `Node ${id}`,
    explanation: `Detailed explanation for ${id}.`,
    sourceRef: "Page 1",
    ...extra,
  };
}

// 1. Deduplicates IDs & drops invalid/self-loop links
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

// 2. All 5 core layouts place nodes at distinct in-bounds coordinates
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

// 3. Legacy layout normalization & old v1/v2 explanation compatibility
assert.equal(normalizeMapLayout("cycle"), "network");
assert.equal(normalizeMapLayout("cause_effect"), "flow");
const legacyCycle = conceptMapSchema.safeParse({
  ...clean,
  layout: "cycle",
  nodes: [
    {
      id: "old",
      label: "Old Node",
      simpleExplanation: "Legacy simple meaning.",
      howItWorks: "Legacy mechanism.",
      keyTakeaway: "Legacy takeaway.",
      sourceRef: "Page 2",
    },
    { id: "old2", label: "Old Node 2", sourceRef: "Page 3" },
  ],
  links: [{ from: "old", to: "old2", label: "links to" }],
  nodeDetails: {
    old2: {
      simpleExplanation: "Lazy-saved v2 explanation.",
      sourceRef: "Page 3",
    },
  },
});
assert.equal(legacyCycle.success, true);
assert.equal(legacyCycle.data.layout, "network");
assert.match(
  getNodeExplanation(legacyCycle.data, legacyCycle.data.nodes[0]).text,
  /Legacy simple meaning/
);
assert.equal(
  getNodeExplanation(legacyCycle.data, legacyCycle.data.nodes[1]).text,
  "Lazy-saved v2 explanation."
);

// 4. Section-by-section chunking for long content
const pages = Array.from({ length: 8 }, (_, idx) => ({
  pageNumber: idx + 1,
  text: "A".repeat(1000),
}));
const split = splitPagesIntoSections(pages, 2500, 3);
assert.equal(split.totalSections, 4);
assert.equal(split.sections.length, 3);
assert.equal(split.truncated, true);
assert.equal(split.sections[0].label, "Pages 1–2");

// 5. Box-edge clipping hits rectangle boundary
const rightEdge = clipLineToBoxEdge(100, 100, 300, 100, 84, 33);
assert.equal(rightEdge.x, 184);
assert.equal(rightEdge.y, 100);

console.log("CONCEPT_MAP_TESTS_PASSED");
