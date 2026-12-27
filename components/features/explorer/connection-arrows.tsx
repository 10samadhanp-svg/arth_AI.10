"use client";

import type {
  ConnectionHeads,
  DiagramComponent,
  DiagramConnection,
} from "@/lib/ai/diagram";

export interface ConnectionArrowsProps {
  width: number;
  height: number;
  connections: DiagramConnection[];
  componentById: Map<string, DiagramComponent>;
  allComponents: DiagramComponent[];
  selectedId: string | null;
  activeStepIds: string[] | null;
}

interface Point {
  x: number;
  y: number;
}

function getBoxCenter(comp: DiagramComponent, W: number, H: number): Point {
  return {
    x: (comp.bbox.x + comp.bbox.width / 2) * W,
    y: (comp.bbox.y + comp.bbox.height / 2) * H,
  };
}

function getEdgePoint(
  comp: DiagramComponent,
  target: Point,
  W: number,
  H: number,
  pad = 2
): Point {
  const c = getBoxCenter(comp, W, H);
  const dx = target.x - c.x;
  const dy = target.y - c.y;
  const halfW = (comp.bbox.width * W) / 2 + pad;
  const halfH = (comp.bbox.height * H) / 2 + pad;

  if (dx === 0 && dy === 0) return c;

  const tX = dx !== 0 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const tY = dy !== 0 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const t = Math.min(tX, tY);

  return { x: c.x + dx * t, y: c.y + dy * t };
}

function buildFallbackOrthogonalPath(
  fromComp: DiagramComponent,
  toComp: DiagramComponent,
  W: number,
  H: number
): Point[] {
  const c1 = getBoxCenter(fromComp, W, H);
  const c2 = getBoxCenter(toComp, W, H);
  const start = getEdgePoint(fromComp, c2, W, H, 2);
  const end = getEdgePoint(toComp, c1, W, H, 2);

  if (Math.abs(end.x - start.x) < 12 || Math.abs(end.y - start.y) < 12) {
    return [start, end];
  }

  const midX = (start.x + end.x) / 2;
  return [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
}

function pointsToSvgPath(points: Point[]): string {
  if (points.length === 0) return "";
  return points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
}

/**
 * Shortens the start or end of a polyline by `trimPx` so hollow arrowheads meet the shaft cleanly.
 */
function trimPolylineEnds(
  points: Point[],
  trimStart: number,
  trimEnd: number
): Point[] {
  const out = points.map((p) => ({ ...p }));

  if (trimStart > 0 && out.length >= 2) {
    const dx = out[1].x - out[0].x;
    const dy = out[1].y - out[0].y;
    const len = Math.hypot(dx, dy);
    if (len > trimStart + 2) {
      out[0] = {
        x: out[0].x + (dx / len) * trimStart,
        y: out[0].y + (dy / len) * trimStart,
      };
    }
  }

  if (trimEnd > 0 && out.length >= 2) {
    const last = out.length - 1;
    const dx = out[last - 1].x - out[last].x;
    const dy = out[last - 1].y - out[last].y;
    const len = Math.hypot(dx, dy);
    if (len > trimEnd + 2) {
      out[last] = {
        x: out[last].x + (dx / len) * trimEnd,
        y: out[last].y + (dy / len) * trimEnd,
      };
    }
  }

  return out;
}

/**
 * Builds a hollow triangular arrowhead polygon pointing from `prev` toward `tip`.
 */
function triangleHeadPoints(
  tip: Point,
  prev: Point,
  headLen = 16,
  halfWidth = 11
): string | null {
  const dx = tip.x - prev.x;
  const dy = tip.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const baseX = tip.x - ux * headLen;
  const baseY = tip.y - uy * headLen;

  const left = `${(baseX + px * halfWidth).toFixed(1)},${(baseY + py * halfWidth).toFixed(1)}`;
  const right = `${(baseX - px * halfWidth).toFixed(1)},${(baseY - py * halfWidth).toFixed(1)}`;
  return `${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${left} ${right}`;
}

function getMidpointOnPolyline(points: Point[]): {
  x: number;
  y: number;
  nx: number;
  ny: number;
} {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(
      points[i].x - points[i - 1].x,
      points[i].y - points[i - 1].y
    );
  }
  const target = total / 2;
  let acc = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    const len = Math.hypot(dx, dy);
    if (len > 0 && acc + len >= target) {
      const t = (target - acc) / len;
      return {
        x: points[i - 1].x + dx * t,
        y: points[i - 1].y + dy * t,
        nx: -dy / len,
        ny: dx / len,
      };
    }
    acc += len;
  }
  return { x: points[0].x, y: points[0].y, nx: 0, ny: -1 };
}

function rectOverlaps(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function placeLabelOutsideBoxes(
  mx: number,
  my: number,
  badgeW: number,
  badgeH: number,
  nx: number,
  ny: number,
  components: DiagramComponent[],
  W: number,
  H: number
): Point {
  const offsets = [
    { x: 0, y: 0 },
    { x: nx * 24, y: ny * 24 },
    { x: -nx * 24, y: -ny * 24 },
    { x: 0, y: -28 },
    { x: 0, y: 28 },
    { x: nx * 44, y: ny * 44 },
    { x: -nx * 44, y: -ny * 44 },
  ];

  for (const off of offsets) {
    const cx = Math.min(W - badgeW / 2 - 4, Math.max(badgeW / 2 + 4, mx + off.x));
    const cy = Math.min(H - badgeH / 2 - 4, Math.max(badgeH / 2 + 4, my + off.y));
    const hitsAny = components.some((comp) => {
      if (comp.kind === "group") return false;
      return rectOverlaps(
        cx - badgeW / 2,
        cy - badgeH / 2,
        badgeW,
        badgeH,
        comp.bbox.x * W,
        comp.bbox.y * H,
        comp.bbox.width * W,
        comp.bbox.height * H
      );
    });
    if (!hitsAny) return { x: cx, y: cy };
  }

  return {
    x: Math.min(W - badgeW / 2 - 4, Math.max(badgeW / 2 + 4, mx)),
    y: Math.min(H - badgeH / 2 - 4, Math.max(badgeH / 2 + 4, my)),
  };
}

function resolveHeads(conn: DiagramConnection): ConnectionHeads {
  if (conn.heads) return conn.heads;
  if (conn.direction === "two-way") return "both";
  if (conn.direction === "one-way") return "end";
  return "none";
}

export function ConnectionArrows({
  width,
  height,
  connections,
  componentById,
  allComponents,
  selectedId,
  activeStepIds,
}: ConnectionArrowsProps) {
  const focusSet = new Set<string>();
  if (activeStepIds && activeStepIds.length > 0) {
    for (const id of activeStepIds) focusSet.add(id);
  } else if (selectedId) {
    focusSet.add(selectedId);
  }

  if (focusSet.size === 0 || width <= 0 || height <= 0) {
    return null;
  }

  const visibleConnections = connections.filter(
    (conn) => focusSet.has(conn.from) || focusSet.has(conn.to)
  );

  if (visibleConnections.length === 0) return null;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
    >
      <defs>
        <marker id="arthai-sm-blue-end" viewBox="0 0 12 10" refX="9.5" refY="5" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M 1 1 L 11 5 L 1 9 z" fill="#1D3D72" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
        </marker>
        <marker id="arthai-sm-blue-start" viewBox="0 0 12 10" refX="2.5" refY="5" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M 11 1 L 1 5 L 11 9 z" fill="#1D3D72" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
        </marker>
        <marker id="arthai-sm-orange-end" viewBox="0 0 12 10" refX="9.5" refY="5" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M 1 1 L 11 5 L 1 9 z" fill="#92400E" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
        </marker>
        <marker id="arthai-sm-orange-start" viewBox="0 0 12 10" refX="2.5" refY="5" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M 11 1 L 1 5 L 11 9 z" fill="#92400E" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
        </marker>
      </defs>

      {visibleConnections.map((conn, idx) => {
        const fromComp = componentById.get(conn.from);
        const toComp = componentById.get(conn.to);
        if (!fromComp || !toComp) return null;

        const hasValidPath = Array.isArray(conn.path) && conn.path.length >= 2;
        const rawPoints: Point[] = hasValidPath
          ? conn.path!.map((p) => ({ x: p.x * width, y: p.y * height }))
          : buildFallbackOrthogonalPath(fromComp, toComp, width, height);

        const heads = resolveHeads(conn);
        const isTwoWay = heads === "both" || conn.direction === "two-way";
        const isOutgoing = isTwoWay || focusSet.has(conn.from);
        const colorKey = isOutgoing ? "blue" : "orange";
        const outlineColor = isOutgoing ? "#1D3D72" : "#92400E";
        const strokeColor = isOutgoing ? "#315FA8" : "#B45309";
        const hollowFill = isOutgoing ? "#DBEAFE" : "#FEF3C7";

        const style = conn.style ?? "line";
        const isBlock = hasValidPath && style === "block";

        // No-path fallback: thin dashed line with NO label on the diagram
        if (!hasValidPath) {
          const d = pointsToSvgPath(rawPoints);
          if (!d) return null;
          const markerStart =
            heads === "start" || heads === "both"
              ? `url(#arthai-sm-${colorKey}-start)`
              : undefined;
          const markerEnd =
            heads === "end" || heads === "both"
              ? `url(#arthai-sm-${colorKey}-end)`
              : undefined;

          return (
            <g key={`${conn.from}-${conn.to}-${idx}`}>
              <path
                d={d}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={5}
                strokeOpacity={0.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={d}
                fill="none"
                stroke={outlineColor}
                strokeWidth={2.25}
                strokeOpacity={0.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="6 5"
                markerStart={markerStart}
                markerEnd={markerEnd}
                className="arthai-arrow-flow"
              />
            </g>
          );
        }

        const labelText = conn.label.trim();
        const mid = getMidpointOnPolyline(rawPoints);
        const badgeW = labelText
          ? Math.min(220, Math.max(50, labelText.length * 6.8 + 16))
          : 0;
        const badgeH = 22;
        const labelPos = labelText
          ? placeLabelOutsideBoxes(
              mid.x,
              mid.y,
              badgeW,
              badgeH,
              mid.nx,
              mid.ny,
              allComponents,
              width,
              height
            )
          : null;

        // Textbook hollow block arrow: two parallel dark outlines, light translucent fill, hollow triangular heads
        if (isBlock) {
          const headLen = 15;
          const hasStart = heads === "start" || heads === "both";
          const hasEnd = heads === "end" || heads === "both";

          const shaftPoints = trimPolylineEnds(
            rawPoints,
            hasStart ? headLen - 2 : 0,
            hasEnd ? headLen - 2 : 0
          );
          const shaftD = pointsToSvgPath(shaftPoints);

          const startHead = hasStart
            ? triangleHeadPoints(rawPoints[0], rawPoints[1], headLen, 10.5)
            : null;
          const last = rawPoints.length - 1;
          const endHead = hasEnd
            ? triangleHeadPoints(rawPoints[last], rawPoints[last - 1], headLen, 10.5)
            : null;

          return (
            <g key={`${conn.from}-${conn.to}-${idx}`}>
              {/* Outer dark outline (creates two parallel outlines along bends) */}
              <path
                d={shaftD}
                fill="none"
                stroke={outlineColor}
                strokeWidth={13}
                strokeOpacity={0.95}
                strokeLinecap="butt"
                strokeLinejoin="round"
              />
              {/* Inner light translucent fill */}
              <path
                d={shaftD}
                fill="none"
                stroke={hollowFill}
                strokeWidth={8.5}
                strokeOpacity={0.78}
                strokeLinecap="butt"
                strokeLinejoin="round"
              />

              {/* Hollow triangular arrowheads */}
              {startHead && (
                <polygon
                  points={startHead}
                  fill={hollowFill}
                  fillOpacity={0.85}
                  stroke={outlineColor}
                  strokeWidth={2.25}
                  strokeLinejoin="round"
                />
              )}
              {endHead && (
                <polygon
                  points={endHead}
                  fill={hollowFill}
                  fillOpacity={0.85}
                  stroke={outlineColor}
                  strokeWidth={2.25}
                  strokeLinejoin="round"
                />
              )}

              {/* Subtle flow pulse inside hollow shaft */}
              {heads !== "none" && (
                <path
                  d={shaftD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={2}
                  strokeOpacity={0.45}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="6 14"
                  className="arthai-arrow-flow"
                />
              )}

              {labelText && labelPos && (
                <g>
                  <rect
                    x={labelPos.x - badgeW / 2}
                    y={labelPos.y - badgeH / 2}
                    width={badgeW}
                    height={badgeH}
                    rx={6}
                    fill="#FFFFFF"
                    stroke={outlineColor}
                    strokeWidth={1.25}
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 4}
                    textAnchor="middle"
                    fill="#182337"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="var(--font-sans)"
                  >
                    {labelText.length > 28
                      ? `${labelText.slice(0, 26)}…`
                      : labelText}
                  </text>
                </g>
              )}
            </g>
          );
        }

        // Standard line / dashed traced arrow
        const d = pointsToSvgPath(rawPoints);
        const isDashed = style === "dashed";
        const markerStart =
          heads === "start" || heads === "both"
            ? `url(#arthai-sm-${colorKey}-start)`
            : undefined;
        const markerEnd =
          heads === "end" || heads === "both"
            ? `url(#arthai-sm-${colorKey}-end)`
            : undefined;

        return (
          <g key={`${conn.from}-${conn.to}-${idx}`}>
            <path
              d={d}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={6}
              strokeOpacity={0.85}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={d}
              fill="none"
              stroke={outlineColor}
              strokeWidth={3}
              strokeOpacity={0.92}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={isDashed ? "9 6" : undefined}
              markerStart={markerStart}
              markerEnd={markerEnd}
              className={isDashed ? "arthai-arrow-flow" : undefined}
            />
            {labelText && labelPos && (
              <g>
                <rect
                  x={labelPos.x - badgeW / 2}
                  y={labelPos.y - badgeH / 2}
                  width={badgeW}
                  height={badgeH}
                  rx={6}
                  fill="#FFFFFF"
                  stroke={outlineColor}
                  strokeWidth={1.25}
                />
                <text
                  x={labelPos.x}
                  y={labelPos.y + 4}
                  textAnchor="middle"
                  fill="#182337"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  {labelText.length > 28
                    ? `${labelText.slice(0, 26)}…`
                    : labelText}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
