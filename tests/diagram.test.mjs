import assert from "node:assert/strict";
import {
  convertAndValidatePath,
  convertBox2dToBbox,
  sanitizeDiagramAnalysis,
} from "../lib/ai/diagram.ts";

// 1. Valid box_2d conversion [ymin, xmin, ymax, xmax] (0-1000) -> {x, y, width, height} (0-1)
assert.deepEqual(convertBox2dToBbox([400, 350, 550, 600]), {
  x: 0.35,
  y: 0.4,
  width: 0.25,
  height: 0.15,
});

// Boundary box [0, 0, 1000, 1000]
assert.deepEqual(convertBox2dToBbox([0, 0, 1000, 1000]), {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
});

// 2. Invalid boxes rejected
assert.equal(convertBox2dToBbox([-10, 0, 500, 500]), null); // negative
assert.equal(convertBox2dToBbox([0, 0, 1001, 500]), null); // > 1000
assert.equal(convertBox2dToBbox([500, 100, 500, 400]), null); // zero height
assert.equal(convertBox2dToBbox([100, 400, 500, 400]), null); // zero width
assert.equal(convertBox2dToBbox([600, 100, 300, 400]), null); // inverted y
assert.equal(convertBox2dToBbox([100, 500, 300, 200]), null); // inverted x
assert.equal(convertBox2dToBbox([100, 200, 300]), null); // wrong length
assert.equal(convertBox2dToBbox([Number.NaN, 0, 200, 200]), null); // NaN

// 3. Full sanitize: drops invalid box, duplicate ID, dangling connection, filters narration
const result = sanitizeDiagramAnalysis({
  isDiagram: true,
  title: "Basic CPU",
  description: "Control Unit sits above ALU.",
  components: [
    {
      id: "ALU",
      name: "Arithmetic Logic Unit",
      kind: "component",
      box_2d: [400, 350, 550, 600],
      explanation: "Performs math and logic.",
      confidence: "high",
    },
    {
      id: "alu", // duplicate ID (case-insensitive)
      name: "Duplicate ALU",
      kind: "component",
      box_2d: [100, 100, 200, 200],
      explanation: "Should be dropped.",
      confidence: "low",
    },
    {
      id: "cu",
      name: "Control Unit",
      kind: "component",
      box_2d: [150, 350, 300, 600],
      explanation: "Directs other parts.",
      confidence: "high",
    },
    {
      id: "bad-box",
      name: "Invalid Block",
      kind: "component",
      box_2d: [0, 0, 1200, 500], // out of bounds
      explanation: "Should be dropped.",
      confidence: "low",
    },
    {
      id: "data-bus",
      name: "System Bus",
      kind: "bus",
      box_2d: [600, 100, 650, 900],
      explanation: "Shared bus.",
      confidence: "medium",
    },
  ],
  connections: [
    {
      from: "cu",
      to: "alu",
      label: "control signals",
      direction: "one-way",
      confidence: "high",
    },
    {
      from: "cu",
      to: "bad-box", // points to dropped component
      label: "dangling",
      direction: "one-way",
      confidence: "low",
    },
    {
      from: "cu",
      to: "ghost", // unknown component
      label: "unknown",
      direction: "two-way",
      confidence: "low",
    },
    {
      from: "alu",
      to: "alu", // self-loop dropped
      label: "self",
      direction: "one-way",
      confidence: "low",
    },
  ],
  narration: [
    {
      step: 1,
      componentIds: ["cu", "bad-box", "ALU"],
      text: "Control Unit sends signals to ALU.",
    },
  ],
  warnings: [],
});

assert.equal(result.ok, true);
assert.equal(result.data.components.length, 3);
assert.deepEqual(
  result.data.components.map((c) => c.id),
  ["alu", "cu", "data-bus"]
);
assert.equal(result.data.components[2].kind, "bus");
assert.equal(result.data.connections.length, 1);
assert.equal(result.data.connections[0].from, "cu");
assert.equal(result.data.connections[0].to, "alu");
assert.deepEqual(result.data.narration[0].componentIds, ["cu", "alu"]);
assert.equal(result.data.warnings.length, 3); // invalid box, duplicate id, dropped connections

// 4. Non-diagram clears arrays
const nonDiagram = sanitizeDiagramAnalysis({
  isDiagram: false,
  title: "Flower Photo",
  description: "Not a technical diagram.",
  components: [
    {
      id: "petal",
      name: "Petal",
      kind: "component",
      box_2d: [100, 100, 500, 500],
      explanation: "Should be removed.",
      confidence: "low",
    },
  ],
  connections: [],
  narration: [{ step: 1, componentIds: ["petal"], text: "Skip." }],
  warnings: [],
});

assert.equal(nonDiagram.ok, true);
assert.equal(nonDiagram.data.isDiagram, false);
assert.equal(nonDiagram.data.components.length, 0);
assert.equal(nonDiagram.data.narration.length, 0);

// 5. Connection path conversion ([x, y] on 0-1000 scale), snapping, and validation
const fromBox = { x: 0.35, y: 0.15, width: 0.25, height: 0.15 }; // cu
const toBox = { x: 0.35, y: 0.4, width: 0.25, height: 0.15 }; // alu

// Valid multi-corner [x, y] path with slight wobble (snapped straight)
const snappedPath = convertAndValidatePath(
  [
    [475, 300],
    [480, 350], // dx = 0.005 <= 0.015 -> snaps x to 0.475
    [650, 352], // dy = 0.002 <= 0.015 -> snaps y to 0.35
    [648, 400], // dx = 0.002 <= 0.015 -> snaps x to 0.65
  ],
  fromBox,
  { x: 0.55, y: 0.4, width: 0.2, height: 0.15 }
);
assert.ok(snappedPath);
assert.equal(snappedPath.length, 4);
assert.deepEqual(snappedPath[0], { x: 0.475, y: 0.3 });
assert.deepEqual(snappedPath[1], { x: 0.475, y: 0.35 }); // vertical snapped
assert.deepEqual(snappedPath[2], { x: 0.65, y: 0.35 }); // horizontal snapped
assert.deepEqual(snappedPath[3], { x: 0.65, y: 0.4 }); // vertical snapped

// Out-of-range point discarded
assert.equal(
  convertAndValidatePath(
    [
      [475, 300],
      [475, 1050],
    ],
    fromBox,
    toBox
  ),
  undefined
);

// Too few (< 2) or too many (> 12) points discarded
assert.equal(convertAndValidatePath([[475, 300]], fromBox, toBox), undefined);
assert.equal(
  convertAndValidatePath(
    Array.from({ length: 13 }, (_, i) => [475, 300 + i * 5]),
    fromBox,
    toBox
  ),
  undefined
);

// Ends far from from/to boxes discarded
assert.equal(
  convertAndValidatePath(
    [
      [900, 900],
      [475, 400],
    ],
    fromBox,
    toBox
  ),
  undefined
);

// sanitizeDiagramAnalysis keeps valid path/style/heads, strips invalid path, and supports old records without style/heads/path
const withPaths = sanitizeDiagramAnalysis({
  isDiagram: true,
  title: "Path test",
  description: "Testing connection paths.",
  components: [
    { id: "a", name: "A", kind: "component", box_2d: [150, 350, 300, 600], explanation: "", confidence: "high" },
    { id: "b", name: "B", kind: "component", box_2d: [400, 350, 550, 600], explanation: "", confidence: "high" },
  ],
  connections: [
    { from: "a", to: "b", label: "good", direction: "one-way", confidence: "high", path: [[475, 300], [475, 400]], style: "block", heads: "end" },
    { from: "b", to: "a", label: "old-format", direction: "two-way", confidence: "medium" },
    { from: "b", to: "a", label: "bad", direction: "one-way", confidence: "low", path: [[900, 900], [100, 100]], style: "dashed", heads: "both" },
  ],
  narration: [],
  warnings: [],
});
assert.equal(withPaths.ok, true);
assert.equal(withPaths.data.connections.length, 3);
assert.ok(withPaths.data.connections[0].path);
assert.equal(withPaths.data.connections[0].style, "block");
assert.equal(withPaths.data.connections[0].heads, "end");
assert.equal(withPaths.data.connections[1].path, undefined);
assert.equal(withPaths.data.connections[1].style, undefined);
assert.equal(withPaths.data.connections[1].heads, undefined);
assert.equal(withPaths.data.connections[2].path, undefined);
assert.equal(withPaths.data.connections[2].style, "dashed");
assert.equal(withPaths.data.connections[2].heads, "both");

console.log("DIAGRAM_TESTS_PASSED");
