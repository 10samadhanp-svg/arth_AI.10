"use client";

import type { KeyboardEvent } from "react";
import {
  CPU_COMPONENTS_BY_ID,
  CPU_CONNECTIONS,
  type CpuComponentId,
} from "@/lib/demo-data";

export interface CpuDiagramProps {
  selectedId?: CpuComponentId | null;
  onSelect?: (id: CpuComponentId) => void;
  interactive?: boolean;
  className?: string;
}

interface BlockRect {
  id: CpuComponentId;
  x: number;
  y: number;
  w: number;
  h: number;
}

const BLOCKS: BlockRect[] = [
  { id: "io", x: 24, y: 118, w: 118, h: 108 },
  { id: "cu", x: 204, y: 66, w: 132, h: 88 },
  { id: "registers", x: 356, y: 66, w: 132, h: 88 },
  { id: "alu", x: 226, y: 196, w: 240, h: 90 },
  { id: "memory", x: 542, y: 118, w: 114, h: 108 },
];

const CONNECTION_PATHS: Record<string, string> = {
  "c-io-cu": "M 142 150 L 172 150 L 172 110 L 204 110",
  "c-cu-reg": "M 336 110 L 356 110",
  "c-cu-alu": "M 270 154 L 270 196",
  "c-reg-alu": "M 422 154 L 422 196",
  "c-reg-mem": "M 488 110 L 516 110 L 516 154 L 542 154",
  "c-cu-mem": "M 270 66 L 270 46 L 599 46 L 599 118",
};

export function CpuDiagram({
  selectedId = null,
  onSelect,
  interactive = false,
  className = "",
}: CpuDiagramProps) {
  const connectedIds = new Set<CpuComponentId>();
  if (selectedId) {
    for (const conn of CPU_CONNECTIONS) {
      if (conn.from === selectedId) connectedIds.add(conn.to);
      if (conn.to === selectedId) connectedIds.add(conn.from);
    }
  }

  const handleKeyDown = (
    event: KeyboardEvent<SVGGElement>,
    id: CpuComponentId
  ) => {
    if (!interactive || !onSelect) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(id);
    }
  };

  return (
    <svg
      viewBox="0 0 680 332"
      role={interactive ? "group" : "img"}
      aria-label="Basic CPU architecture diagram showing I/O, Control Unit, Registers, ALU, and Memory"
      className={`h-auto w-full max-w-[680px] select-none ${className}`}
    >
      {/* CPU outer boundary */}
      <rect
        x="182"
        y="24"
        width="328"
        height="284"
        rx="12"
        fill="#13213B"
        stroke="#2B3F63"
        strokeWidth="1.5"
        strokeDasharray="6 4"
      />
      <text
        x="198"
        y="46"
        fill="#94A3B8"
        fontSize="11"
        fontWeight="600"
        letterSpacing="0.08em"
        fontFamily="var(--font-mono)"
      >
        CPU (PROCESSOR)
      </text>

      {/* Connection paths */}
      {CPU_CONNECTIONS.map((conn) => {
        const active =
          selectedId !== null &&
          (conn.from === selectedId || conn.to === selectedId);
        return (
          <path
            key={conn.id}
            d={CONNECTION_PATHS[conn.id]}
            fill="none"
            stroke={active ? "#60A5FA" : "#3B547E"}
            strokeWidth={active ? 2.5 : 1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}

      {/* Small connection dots at junctions */}
      <circle cx="270" cy="110" r="0" fill="none" />

      {/* Component blocks */}
      {BLOCKS.map((block) => {
        const info = CPU_COMPONENTS_BY_ID[block.id];
        const isSelected = selectedId === block.id;
        const isRelated = selectedId !== null && connectedIds.has(block.id);

        const fill = isSelected
          ? "#315FA8"
          : isRelated
            ? "#1F355C"
            : "#192945";
        const stroke = isSelected
          ? "#93C5FD"
          : isRelated
            ? "#60A5FA"
            : "#2B3F63";
        const strokeWidth = isSelected ? 2.25 : 1.5;

        return (
          <g
            key={block.id}
            role={interactive ? "button" : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-pressed={interactive ? isSelected : undefined}
            aria-label={interactive ? `${info.name}` : undefined}
            onClick={
              interactive && onSelect ? () => onSelect(block.id) : undefined
            }
            onKeyDown={(event) => handleKeyDown(event, block.id)}
            className={
              interactive
                ? "cursor-pointer outline-none focus-visible:opacity-95"
                : undefined
            }
          >
            <rect
              x={block.x}
              y={block.y}
              width={block.w}
              height={block.h}
              rx="10"
              fill={fill}
              stroke={stroke}
              strokeWidth={strokeWidth}
            />
            <text
              x={block.x + block.w / 2}
              y={block.y + block.h / 2 - 4}
              textAnchor="middle"
              fill="#F1F5F9"
              fontSize="14"
              fontWeight="600"
              fontFamily="var(--font-heading)"
            >
              {info.diagramLabel}
            </text>
            <text
              x={block.x + block.w / 2}
              y={block.y + block.h / 2 + 16}
              textAnchor="middle"
              fill={isSelected ? "#EAF0FA" : "#94A3B8"}
              fontSize="10.5"
              fontFamily="var(--font-mono)"
            >
              {info.diagramSubLabel}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
