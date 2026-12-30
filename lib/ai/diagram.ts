import { z } from "zod";

const DIAGRAM_LANGUAGES = ["en", "mr", "hi", "gu", "kn"] as const;

export const COMPONENT_KINDS = ["component", "group", "bus"] as const;
export type ComponentKind = (typeof COMPONENT_KINDS)[number];

export const CONFIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export const CONNECTION_DIRECTIONS = ["one-way", "two-way", "undirected"] as const;
export type ConnectionDirection = (typeof CONNECTION_DIRECTIONS)[number];

export const CONNECTION_STYLES = ["block", "line", "dashed"] as const;
export type ConnectionStyle = (typeof CONNECTION_STYLES)[number];

export const CONNECTION_HEADS = ["start", "end", "both", "none"] as const;
export type ConnectionHeads = (typeof CONNECTION_HEADS)[number];

export interface NormalizedBbox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface DiagramComponent {
  id: string;
  name: string;
  kind: ComponentKind;
  bbox: NormalizedBbox;
  explanation: string;
  confidence: ConfidenceLevel;
  sourceRef?: string;
}

export interface DiagramConnection {
  from: string;
  to: string;
  label: string;
  direction: ConnectionDirection;
  confidence: ConfidenceLevel;
  path?: NormalizedPoint[];
  style?: ConnectionStyle;
  heads?: ConnectionHeads;
  uncertain?: boolean;
}

export interface DiagramNarrationStep {
  step: number;
  componentIds: string[];
  text: string;
}

export interface DiagramAnalysis {
  isDiagram: boolean;
  mode?: "image" | "generated";
  sourceUrl?: string | null;
  title: string;
  description: string;
  components: DiagramComponent[];
  connections: DiagramConnection[];
  narration: DiagramNarrationStep[];
  warnings: string[];
}

export const diagramAnalyzeRequestSchema = z.object({
  documentId: z.string().uuid(),
  pageNumber: z.number().int().min(1).max(100),
  language: z.enum(DIAGRAM_LANGUAGES).optional().default("en"),
  force: z.boolean().optional().default(false),
});

export const rawDiagramResponseSchema = z.object({
  isDiagram: z.boolean(),
  title: z.string().min(1).max(200),
  description: z.string().max(4000).default(""),
  components: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        name: z.string().min(1).max(160),
        kind: z.enum(COMPONENT_KINDS).default("component"),
        box_2d: z.array(z.number()),
        explanation: z.string().max(1000).default(""),
        confidence: z.enum(CONFIDENCE_LEVELS).default("medium"),
      })
    )
    .default([]),
  connections: z
    .array(
      z.object({
        from: z.string().min(1).max(80),
        to: z.string().min(1).max(80),
        label: z.string().max(160).default(""),
        direction: z.enum(CONNECTION_DIRECTIONS).default("one-way"),
        confidence: z.enum(CONFIDENCE_LEVELS).default("medium"),
        path: z.array(z.array(z.number())).optional(),
        style: z.enum(CONNECTION_STYLES).optional(),
        heads: z.enum(CONNECTION_HEADS).optional(),
      })
    )
    .default([]),
  narration: z
    .array(
      z.object({
        step: z.number().int().positive(),
        componentIds: z.array(z.string().min(1).max(80)).default([]),
        text: z.string().min(1).max(1000),
      })
    )
    .default([]),
  warnings: z.array(z.string().max(400)).default([]),
});

export const sanitizedDiagramAnalysisSchema = z.object({
  isDiagram: z.boolean(),
  mode: z.enum(["image", "generated"]).optional(),
  sourceUrl: z.string().nullable().optional(),
  title: z.string(),
  description: z.string(),
  components: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(COMPONENT_KINDS),
      bbox: z.object({
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        width: z.number().gt(0).max(1),
        height: z.number().gt(0).max(1),
      }),
      explanation: z.string(),
      confidence: z.enum(CONFIDENCE_LEVELS),
      sourceRef: z.string().optional(),
    })
  ),
  connections: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      label: z.string(),
      direction: z.enum(CONNECTION_DIRECTIONS),
      confidence: z.enum(CONFIDENCE_LEVELS),
      path: z
        .array(
          z.object({
            x: z.number().min(0).max(1),
            y: z.number().min(0).max(1),
          })
        )
        .min(2)
        .max(12)
        .optional(),
      style: z.enum(CONNECTION_STYLES).optional(),
      heads: z.enum(CONNECTION_HEADS).optional(),
      uncertain: z.boolean().optional(),
    })
  ),
  narration: z.array(
    z.object({
      step: z.number().int().positive(),
      componentIds: z.array(z.string()),
      text: z.string(),
    })
  ),
  warnings: z.array(z.string()),
});

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Converts Gemini's `[ymin, xmin, ymax, xmax]` (0-1000 scale)
 * into normalized `{ x, y, width, height }` (0-1 scale).
 * Returns null if the box is out of bounds, malformed, or has no area.
 */
export function convertBox2dToBbox(box2d: readonly number[]): NormalizedBbox | null {
  if (!Array.isArray(box2d) || box2d.length !== 4) {
    return null;
  }

  const [ymin, xmin, ymax, xmax] = box2d;
  if (
    !Number.isFinite(ymin) ||
    !Number.isFinite(xmin) ||
    !Number.isFinite(ymax) ||
    !Number.isFinite(xmax)
  ) {
    return null;
  }

  if (
    ymin < 0 ||
    xmin < 0 ||
    ymax < 0 ||
    xmax < 0 ||
    ymin > 1000 ||
    xmin > 1000 ||
    ymax > 1000 ||
    xmax > 1000
  ) {
    return null;
  }

  if (ymax <= ymin || xmax <= xmin) {
    return null;
  }

  const x = round4(xmin / 1000);
  const y = round4(ymin / 1000);
  const width = round4((xmax - xmin) / 1000);
  const height = round4((ymax - ymin) / 1000);

  if (width <= 0 || height <= 0 || x + width > 1.0005 || y + height > 1.0005) {
    return null;
  }

  return {
    x: Math.min(1, x),
    y: Math.min(1, y),
    width: Math.min(1 - Math.min(1, x), width),
    height: Math.min(1 - Math.min(1, y), height),
  };
}

function distancePointToBbox(point: NormalizedPoint, bbox: NormalizedBbox): number {
  const closestX = Math.min(Math.max(point.x, bbox.x), bbox.x + bbox.width);
  const closestY = Math.min(Math.max(point.y, bbox.y), bbox.y + bbox.height);
  return Math.hypot(point.x - closestX, point.y - closestY);
}

const PATH_ENDPOINT_TOLERANCE = 0.08;
const PATH_SNAP_TOLERANCE = 0.015;

/**
 * Converts Gemini's `[x, y]` points (0-1000 scale) into normalized `{ x, y }` (0-1),
 * discarding paths that are out of range, wrong length, or not anchored near `from`/`to` boxes.
 * Snaps nearly horizontal or vertical segments straight.
 */
export function convertAndValidatePath(
  rawPath: readonly (readonly number[])[] | undefined,
  fromBbox: NormalizedBbox,
  toBbox: NormalizedBbox
): NormalizedPoint[] | undefined {
  if (!Array.isArray(rawPath) || rawPath.length < 2 || rawPath.length > 12) {
    return undefined;
  }

  const points: NormalizedPoint[] = [];
  for (const pt of rawPath) {
    if (!Array.isArray(pt) || pt.length !== 2) return undefined;
    const [x, y] = pt;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
    if (x < 0 || x > 1000 || y < 0 || y > 1000) return undefined;
    points.push({ x: round4(x / 1000), y: round4(y / 1000) });
  }

  const startDist = distancePointToBbox(points[0], fromBbox);
  const endDist = distancePointToBbox(points[points.length - 1], toBbox);
  if (startDist > PATH_ENDPOINT_TOLERANCE || endDist > PATH_ENDPOINT_TOLERANCE) {
    return undefined;
  }

  // Snap nearly horizontal or vertical segments straight.
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const dx = Math.abs(curr.x - prev.x);
    const dy = Math.abs(curr.y - prev.y);
    if (dx <= PATH_SNAP_TOLERANCE && dy > PATH_SNAP_TOLERANCE) {
      points[i] = { x: prev.x, y: curr.y };
    } else if (dy <= PATH_SNAP_TOLERANCE && dx > PATH_SNAP_TOLERANCE) {
      points[i] = { x: curr.x, y: prev.y };
    }
  }

  return points;
}

/**
 * Validates raw Gemini diagram JSON and strips invalid boxes, duplicate IDs,
 * and connections pointing to unknown component IDs.
 */
export function sanitizeDiagramAnalysis(
  raw: unknown
): { ok: true; data: DiagramAnalysis } | { ok: false; error: string } {
  const parsed = rawDiagramResponseSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Invalid diagram JSON",
    };
  }

  const value = parsed.data;
  const warnings = [...value.warnings];

  if (!value.isDiagram) {
    return {
      ok: true,
      data: {
        isDiagram: false,
        title: value.title.trim(),
        description: value.description.trim(),
        components: [],
        connections: [],
        narration: [],
        warnings,
      },
    };
  }

  const seenIds = new Set<string>();
  const components: DiagramComponent[] = [];
  let droppedBoxes = 0;
  let droppedDupes = 0;

  for (const comp of value.components) {
    const id = comp.id.trim().toLowerCase();
    if (!id) {
      droppedBoxes += 1;
      continue;
    }

    if (seenIds.has(id)) {
      droppedDupes += 1;
      continue;
    }

    const bbox = convertBox2dToBbox(comp.box_2d);
    if (!bbox) {
      droppedBoxes += 1;
      continue;
    }

    seenIds.add(id);
    components.push({
      id,
      name: comp.name.trim(),
      kind: comp.kind,
      bbox,
      explanation: comp.explanation.trim(),
      confidence: comp.confidence,
    });
  }

  if (droppedBoxes > 0) {
    warnings.push(
      `Dropped ${droppedBoxes} component${droppedBoxes === 1 ? "" : "s"} with invalid bounding boxes.`
    );
  }
  if (droppedDupes > 0) {
    warnings.push(
      `Dropped ${droppedDupes} duplicate component ID${droppedDupes === 1 ? "" : "s"}.`
    );
  }

  const compMap = new Map<string, DiagramComponent>();
  for (const c of components) compMap.set(c.id, c);

  const connections: DiagramConnection[] = [];
  let droppedConnections = 0;

  for (const conn of value.connections) {
    const from = conn.from.trim().toLowerCase();
    const to = conn.to.trim().toLowerCase();
    const fromComp = compMap.get(from);
    const toComp = compMap.get(to);
    if (!fromComp || !toComp || from === to) {
      droppedConnections += 1;
      continue;
    }

    const validPath = convertAndValidatePath(conn.path, fromComp.bbox, toComp.bbox);
    connections.push({
      from,
      to,
      label: conn.label.trim(),
      direction: conn.direction,
      confidence: conn.confidence,
      ...(validPath ? { path: validPath } : {}),
      ...(conn.style ? { style: conn.style } : {}),
      ...(conn.heads ? { heads: conn.heads } : {}),
    });
  }

  if (droppedConnections > 0) {
    warnings.push(
      `Dropped ${droppedConnections} connection${droppedConnections === 1 ? "" : "s"} referencing unknown components.`
    );
  }

  const narration: DiagramNarrationStep[] = value.narration
    .map((step, index) => ({
      step: index + 1,
      componentIds: Array.from(
        new Set(
          step.componentIds
            .map((id) => id.trim().toLowerCase())
            .filter((id) => seenIds.has(id))
        )
      ),
      text: step.text.trim(),
    }))
    .filter((step) => step.text.length > 0);

  return {
    ok: true,
    data: {
      isDiagram: true,
      title: value.title.trim(),
      description: value.description.trim(),
      components,
      connections,
      narration,
      warnings,
    },
  };
}

export interface RawGeneratedDiagramInput {
  title: string;
  nodes: Array<{
    id: string;
    label: string;
    detail: string;
    sourceRef?: string;
  }>;
  links: Array<{
    from: string;
    to: string;
    label: string;
    uncertain?: boolean;
  }>;
}

/**
 * Converts a Mode 2 AI-generated concept graph into the exact same normalized
 * `DiagramAnalysis` shape used by `/explorer/[diagramId]`.
 * - Deduplicates node IDs and assigns clean non-overlapping normalized boxes.
 * - Drops any link referencing a missing node or self-loop.
 * - Marks unclear links `uncertain: true` with `style: "dashed"`.
 */
export function buildGeneratedDiagramAnalysis(
  raw: RawGeneratedDiagramInput,
  options?: { sourceUrl?: string | null; defaultSourceRef?: string }
): DiagramAnalysis {
  const seenIds = new Set<string>();
  const validNodes = raw.nodes
    .map((n) => ({
      id: n.id.trim().replace(/\s+/g, "_").slice(0, 60),
      label: n.label.trim().slice(0, 80),
      detail: n.detail.trim().slice(0, 400),
      sourceRef:
        (n.sourceRef?.trim() || options?.defaultSourceRef || "Uploaded material").slice(
          0,
          140
        ),
    }))
    .filter((n) => {
      if (!n.id || !n.label || seenIds.has(n.id)) return false;
      seenIds.add(n.id);
      return true;
    });

  const count = validNodes.length;
  const cols = count <= 2 ? Math.max(1, count) : count <= 4 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(count / cols));

  const padX = 0.06;
  const padY = 0.1;
  const gapX = cols > 1 ? 0.06 : 0;
  const gapY = rows > 1 ? 0.12 : 0;
  const cellW = (1 - padX * 2 - gapX * (cols - 1)) / cols;
  const cellH = Math.min(0.28, (1 - padY * 2 - gapY * (rows - 1)) / rows);

  const components: DiagramComponent[] = validNodes.map((node, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return {
      id: node.id,
      name: node.label,
      kind: "component",
      bbox: {
        x: round4(padX + col * (cellW + gapX)),
        y: round4(padY + row * (cellH + gapY)),
        width: round4(cellW),
        height: round4(cellH),
      },
      explanation: node.detail,
      confidence: "medium",
      sourceRef: node.sourceRef,
    };
  });

  const connections: DiagramConnection[] = raw.links
    .filter((l) => seenIds.has(l.from) && seenIds.has(l.to) && l.from !== l.to)
    .map((l) => {
      const uncertain = Boolean(l.uncertain);
      return {
        from: l.from,
        to: l.to,
        label: l.label.trim().slice(0, 80),
        direction: "one-way" as const,
        confidence: uncertain ? "low" : "medium",
        style: uncertain ? "dashed" : "line",
        heads: "end" as const,
        uncertain,
      };
    });

  return {
    isDiagram: components.length > 0,
    mode: "generated",
    sourceUrl: options?.sourceUrl ?? null,
    title: raw.title.trim().slice(0, 160),
    description:
      "AI-generated concept diagram built strictly from your uploaded material. Each node cites its source page, timestamp, or URL; dashed connections are uncertain.",
    components,
    connections,
    narration: components.map((c, idx) => ({
      step: idx + 1,
      componentIds: [c.id],
      text: `${c.name}: ${c.explanation}${c.sourceRef ? ` (${c.sourceRef})` : ""}`,
    })),
    warnings: [
      "AI-generated from your material — verify key relationships against your original source.",
    ],
  };
}
