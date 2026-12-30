import { z } from "zod";

export const CONCEPT_MAP_LAYOUTS = [
  "flow",
  "tree",
  "comparison",
  "timeline",
  "network",
] as const;
export type ConceptMapLayout = (typeof CONCEPT_MAP_LAYOUTS)[number];

/**
 * Normalizes legacy layout names (`cycle`, `cause_effect`) into one of the
 * 5 core layouts so old saved maps always open cleanly.
 */
export function normalizeMapLayout(value: unknown): ConceptMapLayout {
  if (value === "flow" || value === "tree" || value === "comparison" || value === "timeline" || value === "network") {
    return value;
  }
  if (value === "cause_effect") return "flow";
  if (value === "cycle") return "network";
  return "network";
}

export const conceptMapNodeDetailsSchema = z.object({
  simpleExplanation: z.string().min(1).max(1200),
  howItWorks: z.string().max(900).optional(),
  everydayExample: z.string().max(600).optional(),
  extraBackground: z.string().max(500).nullable().optional(),
  whyItMatters: z.string().max(400).optional(),
  keyTakeaway: z.string().max(400).optional(),
  sourceRef: z.string().min(1).max(160),
});

export type ConceptMapNodeDetails = z.infer<typeof conceptMapNodeDetailsSchema>;

export const conceptMapNodeSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().min(1).max(80),
  explanation: z.string().min(1).max(1600).optional(),
  simpleExplanation: z.string().min(1).max(1200).optional(),
  howItWorks: z.string().max(900).optional(),
  everydayExample: z.string().max(600).optional(),
  whyItMatters: z.string().max(400).optional(),
  keyTakeaway: z.string().max(400).optional(),
  sourceRef: z.string().min(1).max(160),
  group: z.string().max(40).optional(),
  level: z.number().int().min(0).max(5).optional(),
});

export type ConceptMapNode = z.infer<typeof conceptMapNodeSchema>;

export const conceptMapLinkSchema = z.object({
  from: z.string().min(1).max(60),
  to: z.string().min(1).max(60),
  label: z.string().min(1).max(60),
});

export type ConceptMapLink = z.infer<typeof conceptMapLinkSchema>;

export const analysisMetaSchema = z.object({
  sectionsTotal: z.number().int().min(1),
  sectionsAnalyzed: z.number().int().min(1),
  truncated: z.boolean(),
});

export type ConceptMapAnalysisMeta = z.infer<typeof analysisMetaSchema>;

export const conceptMapSchema = z.object({
  title: z.string().min(1).max(140),
  layout: z.preprocess(normalizeMapLayout, z.enum(CONCEPT_MAP_LAYOUTS)),
  layoutReason: z.string().min(1).max(260),
  nodes: z.array(conceptMapNodeSchema).min(2).max(14),
  links: z.array(conceptMapLinkSchema).max(28),
  sourceUrl: z.string().nullable().optional(),
  nodeDetails: z.record(z.string(), conceptMapNodeDetailsSchema).optional(),
  analysisMeta: analysisMetaSchema.optional(),
});

export type ConceptMapData = z.infer<typeof conceptMapSchema>;

/**
 * Resolves a simple, detailed explanation string for a node across v3 maps,
 * older v1 inline maps, and older v2 lazy `nodeDetails` maps.
 */
export function getNodeExplanation(
  map: ConceptMapData,
  node: ConceptMapNode
): { text: string; keyTakeaway?: string; sourceRef: string } {
  const lazy = map.nodeDetails?.[node.id];
  const sourceRef = lazy?.sourceRef ?? node.sourceRef;

  if (node.explanation && node.explanation.trim()) {
    return {
      text: node.explanation.trim(),
      keyTakeaway: node.keyTakeaway?.trim() || undefined,
      sourceRef,
    };
  }

  const parts = [
    lazy?.simpleExplanation ?? node.simpleExplanation,
    lazy?.howItWorks ?? node.howItWorks,
    lazy?.everydayExample ?? node.everydayExample,
    lazy?.whyItMatters ?? node.whyItMatters,
  ]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));

  return {
    text:
      parts.length > 0
        ? parts.join("\n\n")
        : "No detailed explanation was saved for this concept.",
    keyTakeaway: (lazy?.keyTakeaway ?? node.keyTakeaway)?.trim() || undefined,
    sourceRef,
  };
}

export interface TextSection {
  index: number;
  label: string;
  text: string;
  startPage: number;
  endPage: number;
}

/**
 * Splits document pages into ordered sections along `[Page n]` boundaries
 * so long items can be analyzed section by section before combining.
 */
export function splitPagesIntoSections(
  pages: Array<{ pageNumber: number; text: string }>,
  maxSectionChars = 12000,
  maxSections = 6
): { sections: TextSection[]; totalSections: number; truncated: boolean } {
  const allSections: TextSection[] = [];
  let currentChunks: string[] = [];
  let currentLen = 0;
  let startPage = pages[0]?.pageNumber ?? 1;
  let endPage = startPage;

  const flush = () => {
    if (currentChunks.length === 0) return;
    const label =
      startPage === endPage ? `Page ${startPage}` : `Pages ${startPage}–${endPage}`;
    allSections.push({
      index: allSections.length + 1,
      label,
      text: currentChunks.join("\n\n"),
      startPage,
      endPage,
    });
    currentChunks = [];
    currentLen = 0;
  };

  for (const page of pages) {
    const clean = page.text.trim();
    if (!clean) continue;
    const piece = `[Page ${page.pageNumber}]\n${clean}`;

    if (currentChunks.length > 0 && currentLen + piece.length > maxSectionChars) {
      flush();
      startPage = page.pageNumber;
    }

    if (currentChunks.length === 0) {
      startPage = page.pageNumber;
    }
    endPage = page.pageNumber;

    // If a single page itself exceeds maxSectionChars, slice safely so nothing crashes
    const boundedPiece =
      piece.length > maxSectionChars ? piece.slice(0, maxSectionChars) : piece;
    currentChunks.push(boundedPiece);
    currentLen += boundedPiece.length + 2;
  }

  flush();

  const totalSections = allSections.length;
  const truncated = totalSections > maxSections;
  const sections = truncated ? allSections.slice(0, maxSections) : allSections;

  return { sections, totalSections, truncated };
}

/**
 * Returns the point on a rectangle's boundary along the ray from (cx, cy) to (tx, ty).
 */
export function clipLineToBoxEdge(
  cx: number,
  cy: number,
  tx: number,
  ty: number,
  halfW: number,
  halfH: number
): { x: number; y: number } {
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const scaleX = dx !== 0 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const scaleY = dy !== 0 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const scale = Math.min(scaleX, scaleY);
  return {
    x: cx + dx * scale,
    y: cy + dy * scale,
  };
}

export interface PositionedNode {
  node: ConceptMapNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ComputedLayout {
  width: number;
  height: number;
  positioned: PositionedNode[];
  positionsById: Map<string, PositionedNode>;
}

/**
 * Deduplicates node IDs and drops links referencing missing nodes or self-loops.
 * Never pads or trims to a forced node count.
 */
export function sanitizeConceptMap(
  raw: ConceptMapData,
  fallbackSourceRef = "Page 1"
): ConceptMapData {
  const seen = new Set<string>();
  const nodes: ConceptMapNode[] = [];

  for (const node of raw.nodes) {
    const cleanId = node.id
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);
    if (!cleanId || seen.has(cleanId)) continue;
    seen.add(cleanId);
    nodes.push({
      ...node,
      id: cleanId,
      label: node.label.trim().slice(0, 80),
      sourceRef: (node.sourceRef?.trim() || fallbackSourceRef).slice(0, 160),
    });
  }

  const linkSeen = new Set<string>();
  const links: ConceptMapLink[] = [];
  for (const link of raw.links) {
    const from = link.from
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const to = link.to
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const label = link.label.trim().slice(0, 60);
    if (!seen.has(from) || !seen.has(to) || from === to || !label) continue;
    const key = `${from}->${to}|${label.toLowerCase()}`;
    if (linkSeen.has(key)) continue;
    linkSeen.add(key);
    links.push({ from, to, label });
  }

  return {
    ...raw,
    layout: normalizeMapLayout(raw.layout),
    nodes,
    links,
  };
}

/**
 * Computes real distinct coordinates for the 5 content-driven layout shapes:
 * - flow: left-to-right wrapped process steps
 * - tree: top-down category/system hierarchy
 * - comparison: side-by-side columns
 * - timeline: horizontal chronological sequence
 * - network: clean spaced radial ring
 */
export function computeConceptMapLayout(map: ConceptMapData): ComputedLayout {
  const layout = normalizeMapLayout(map.layout);
  const count = map.nodes.length;
  const nodeW = 168;
  const nodeH = 66;
  const positioned: PositionedNode[] = [];

  if (layout === "timeline") {
    const gap = 58;
    const width = Math.max(760, count * (nodeW + gap) + 60);
    const height = 280;
    const centerY = 140;
    const startX = 40;
    map.nodes.forEach((node, idx) => {
      positioned.push({
        node,
        x: startX + idx * (nodeW + gap),
        y: idx % 2 === 0 ? centerY - nodeH - 18 : centerY + 18,
        w: nodeW,
        h: nodeH,
      });
    });
    const byId = new Map(positioned.map((p) => [p.node.id, p]));
    return { width, height, positioned, positionsById: byId };
  }

  if (layout === "flow") {
    const perRow = count <= 4 ? count : Math.ceil(count / 2);
    const gapX = 64;
    const gapY = 86;
    const rows = Math.max(1, Math.ceil(count / perRow));
    const width = Math.max(740, perRow * nodeW + (perRow - 1) * gapX + 80);
    const height = Math.max(280, rows * nodeH + (rows - 1) * gapY + 90);
    map.nodes.forEach((node, idx) => {
      const r = Math.floor(idx / perRow);
      const c = idx % perRow;
      const col = r % 2 === 1 ? perRow - 1 - c : c;
      positioned.push({
        node,
        x: 40 + col * (nodeW + gapX),
        y: 45 + r * (nodeH + gapY),
        w: nodeW,
        h: nodeH,
      });
    });
    const byId = new Map(positioned.map((p) => [p.node.id, p]));
    return { width, height, positioned, positionsById: byId };
  }

  if (layout === "tree") {
    const levels = new Map<number, ConceptMapNode[]>();
    map.nodes.forEach((node, idx) => {
      const lvl =
        typeof node.level === "number"
          ? node.level
          : idx === 0
            ? 0
            : idx <= 3
              ? 1
              : 2;
      const list = levels.get(lvl) ?? [];
      list.push(node);
      levels.set(lvl, list);
    });
    const sortedLevels = Array.from(levels.entries()).sort((a, b) => a[0] - b[0]);
    const maxRowLen = Math.max(...sortedLevels.map(([, arr]) => arr.length), 1);
    const gapX = 36;
    const gapY = 82;
    const width = Math.max(760, maxRowLen * nodeW + (maxRowLen - 1) * gapX + 80);
    const height = Math.max(
      320,
      sortedLevels.length * nodeH + (sortedLevels.length - 1) * gapY + 90
    );

    sortedLevels.forEach(([, arr], rIdx) => {
      const rowTotalW = arr.length * nodeW + (arr.length - 1) * gapX;
      const startX = (width - rowTotalW) / 2;
      arr.forEach((node, cIdx) => {
        positioned.push({
          node,
          x: startX + cIdx * (nodeW + gapX),
          y: 45 + rIdx * (nodeH + gapY),
          w: nodeW,
          h: nodeH,
        });
      });
    });
    const byId = new Map(positioned.map((p) => [p.node.id, p]));
    return { width, height, positioned, positionsById: byId };
  }

  if (layout === "comparison") {
    const groups = new Map<string, ConceptMapNode[]>();
    map.nodes.forEach((node, idx) => {
      const g = node.group?.trim() || (idx % 2 === 0 ? "Side A" : "Side B");
      const list = groups.get(g) ?? [];
      list.push(node);
      groups.set(g, list);
    });
    const groupEntries = Array.from(groups.entries());
    const colCount = Math.max(2, groupEntries.length);
    const maxRows = Math.max(...groupEntries.map(([, arr]) => arr.length), 1);
    const colGap = 110;
    const rowGap = 36;
    const width = Math.max(740, colCount * nodeW + (colCount - 1) * colGap + 120);
    const height = Math.max(300, maxRows * nodeH + (maxRows - 1) * rowGap + 110);

    groupEntries.forEach(([, arr], cIdx) => {
      const x = 60 + cIdx * (nodeW + colGap);
      arr.forEach((node, rIdx) => {
        positioned.push({
          node,
          x,
          y: 65 + rIdx * (nodeH + rowGap),
          w: nodeW,
          h: nodeH,
        });
      });
    });
    const byId = new Map(positioned.map((p) => [p.node.id, p]));
    return { width, height, positioned, positionsById: byId };
  }

  // Default: network (clean spaced radial ring)
  const radiusX = Math.max(220, count * 38);
  const radiusY = Math.max(150, count * 24);
  const width = Math.max(780, radiusX * 2 + nodeW + 100);
  const height = Math.max(460, radiusY * 2 + nodeH + 100);
  const cx = width / 2;
  const cy = height / 2;

  map.nodes.forEach((node, idx) => {
    const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
    positioned.push({
      node,
      x: Math.round(cx + Math.cos(angle) * radiusX - nodeW / 2),
      y: Math.round(cy + Math.sin(angle) * radiusY - nodeH / 2),
      w: nodeW,
      h: nodeH,
    });
  });

  const byId = new Map(positioned.map((p) => [p.node.id, p]));
  return { width, height, positioned, positionsById: byId };
}
