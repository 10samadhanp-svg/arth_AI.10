"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  FlaskConical,
  GitBranch,
  Info,
  MessageSquare,
  RotateCcw,
  Volume2,
  Zap,
} from "lucide-react";
import { PageHeader } from "@/components/layout";
import { Badge, Button, Card } from "@/components/ui";
import {
  CPU_CYCLE_STEPS,
  CPU_MEMORY_SNAPSHOT,
  LOGIC_GATE_META,
  LOGIC_GATE_TYPES,
  buildTruthTable,
  calculateOhmsLaw,
  evaluateLogicGate,
  type Bit,
  type LogicGateType,
} from "@/lib/explore/labs";

type LabTab = "ohms" | "logic" | "cpu" | "bio";

function speakLiveExplanation(text: string, onError: (msg: string) => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    onError("Browser voice playback is not supported in this browser.");
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "en-IN";
  window.speechSynthesis.speak(utter);
}

function LogicGateSchematic({
  gate,
  a,
  b,
  out,
}: {
  gate: LogicGateType;
  a: Bit;
  b: Bit;
  out: Bit;
}) {
  const high = "#19b5cc";
  const low = "#4b628c";
  const unary = LOGIC_GATE_META[gate].unary;

  return (
    <svg
      viewBox="0 0 420 180"
      className="h-auto w-full max-w-[460px]"
      role="img"
      aria-label={`${LOGIC_GATE_META[gate].name} with Input A=${a}${unary ? "" : `, Input B=${b}`}, Output=${out}`}
    >
      {/* Input wires */}
      <line
        x1="28"
        y1={unary ? "90" : "66"}
        x2="145"
        y2={unary ? "90" : "66"}
        stroke={a ? high : low}
        strokeWidth="4"
        strokeLinecap="round"
      />
      {!unary && (
        <line
          x1="28"
          y1="114"
          x2="145"
          y2="114"
          stroke={b ? high : low}
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}

      {/* Output wire */}
      <line
        x1={gate === "NAND" || gate === "NOR" || gate === "NOT" ? "266" : "250"}
        y1="90"
        x2="372"
        y2="90"
        stroke={out ? high : low}
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Gate symbol */}
      {gate === "AND" || gate === "NAND" ? (
        <path
          d="M 145 48 H 200 A 42 42 0 0 1 200 132 H 145 Z"
          fill="#18284b"
          stroke="#f1f5fb"
          strokeWidth="2.5"
        />
      ) : gate === "NOT" ? (
        <polygon
          points="145,48 242,90 145,132"
          fill="#18284b"
          stroke="#f1f5fb"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      ) : (
        <>
          {gate === "XOR" && (
            <path
              d="M 131 48 Q 154 90 131 132"
              fill="none"
              stroke="#f1f5fb"
              strokeWidth="2.5"
            />
          )}
          <path
            d="M 142 48 Q 165 90 142 132 H 178 Q 225 130 250 90 Q 225 50 178 48 Z"
            fill="#18284b"
            stroke="#f1f5fb"
            strokeWidth="2.5"
          />
        </>
      )}

      {/* Inversion bubble */}
      {(gate === "NAND" || gate === "NOR" || gate === "NOT") && (
        <circle
          cx={gate === "NOT" ? "252" : "257"}
          cy="90"
          r="9"
          fill="#18284b"
          stroke="#f1f5fb"
          strokeWidth="2.5"
        />
      )}

      {/* Gate label */}
      <text
        x="192"
        y="95"
        textAnchor="middle"
        fill="#f1f5fb"
        fontSize="13"
        fontWeight="700"
        fontFamily="monospace"
      >
        {gate}
      </text>

      {/* Input nodes */}
      <circle cx="28" cy={unary ? "90" : "66"} r="12" fill={a ? high : "#18284b"} stroke="#f1f5fb" strokeWidth="2" />
      <text x="28" y={unary ? "94" : "70"} textAnchor="middle" fill={a ? "#101b36" : "#f1f5fb"} fontSize="12" fontWeight="700" fontFamily="monospace">
        {a}
      </text>
      <text x="64" y={unary ? "76" : "54"} fill="#9eb0cc" fontSize="11" fontFamily="monospace">
        A
      </text>

      {!unary && (
        <>
          <circle cx="28" cy="114" r="12" fill={b ? high : "#18284b"} stroke="#f1f5fb" strokeWidth="2" />
          <text x="28" y="118" textAnchor="middle" fill={b ? "#101b36" : "#f1f5fb"} fontSize="12" fontWeight="700" fontFamily="monospace">
            {b}
          </text>
          <text x="64" y="132" fill="#9eb0cc" fontSize="11" fontFamily="monospace">
            B
          </text>
        </>
      )}

      {/* Output LED */}
      <circle
        cx="384"
        cy="90"
        r="18"
        fill={out ? "#19b5cc" : "#18284b"}
        stroke={out ? "#dcfce7" : "#4b628c"}
        strokeWidth="2.5"
      />
      <text
        x="384"
        y="95"
        textAnchor="middle"
        fill={out ? "#101b36" : "#9eb0cc"}
        fontSize="14"
        fontWeight="700"
        fontFamily="monospace"
      >
        {out}
      </text>
      <text x="384" y="128" textAnchor="middle" fill="#9eb0cc" fontSize="11" fontFamily="monospace">
        OUT (Y)
      </text>
    </svg>
  );
}

export function ExploreView() {
  const [activeTab, setActiveTab] = useState<LabTab>("ohms");
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  // Ohm's Law state
  const [voltage, setVoltage] = useState(12);
  const [resistance, setResistance] = useState(100);
  const ohm = useMemo(() => calculateOhmsLaw(voltage, resistance), [voltage, resistance]);

  // Logic Gates state
  const [gate, setGate] = useState<LogicGateType>("AND");
  const [inputA, setInputA] = useState<Bit>(1);
  const [inputB, setInputB] = useState<Bit>(0);
  const gateMeta = LOGIC_GATE_META[gate];
  const gateOutput = evaluateLogicGate(gate, inputA, inputB);
  const truthRows = useMemo(() => buildTruthTable(gate), [gate]);

  // CPU Instruction Cycle state
  const [cpuStepIdx, setCpuStepIdx] = useState(0);
  const cpuStep = CPU_CYCLE_STEPS[cpuStepIdx];

  const bulbOpacity = Math.min(1, 0.15 + ohm.currentAmps * 1.4);
  const isCpuBlockActive = (
    name: "PC" | "MAR" | "MDR" | "MEM" | "IR" | "CU" | "ALU" | "ACC"
  ) => cpuStep.activeBlocks.includes(name);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <PageHeader
        title="Interactive STEM Labs"
        badge="Real math & logic"
        subtitle="Adjust real circuit variables, flip logic gate inputs, and step through the CPU instruction cycle. Every value is calculated live."
      />

      {/* Lab switcher */}
      <div
        role="tablist"
        aria-label="STEM lab modules"
        className="flex flex-wrap gap-2"
      >
        {(
          [
            { id: "ohms", label: "Ohm's Law Circuit", icon: Zap },
            { id: "logic", label: "Logic Gates", icon: GitBranch },
            { id: "cpu", label: "CPU Instruction Cycle", icon: Cpu },
            { id: "bio", label: "Biology / 3D Models", icon: FlaskConical },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setSpeechNotice(null);
              }}
              className={`inline-flex items-center gap-2 rounded-control border px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? "border-primary bg-primary text-white"
                  : "border-border-subtle bg-card text-ink hover:border-border-strong hover:bg-surface-muted"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {speechNotice && (
        <p role="alert" className="text-xs font-medium text-warning">
          {speechNotice}
        </p>
      )}

      {/* TAB 1: Ohm's Law Circuit */}
      {activeTab === "ohms" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <Card className="flex flex-col items-center justify-center gap-4 border-navy-border bg-sidebar p-6 text-on-sidebar">
            <div className="flex w-full items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-sidebar-muted">
                DC Series Circuit · Live Calculation
              </span>
              <Badge
                variant={
                  ohm.level === "overload"
                    ? "error"
                    : ohm.level === "high"
                      ? "warning"
                      : "success"
                }
              >
                {ohm.level === "overload"
                  ? "High power warning"
                  : ohm.level === "high"
                    ? "High current"
                    : ohm.level === "low"
                      ? "Low current"
                      : "Steady"}
              </Badge>
            </div>

            <svg
              viewBox="0 0 460 250"
              className="h-auto w-full max-w-[500px]"
              role="img"
              aria-label={`Circuit with ${ohm.voltage} volts, ${ohm.resistance} ohms, ${ohm.currentMilliAmps.toFixed(1)} milliamps current`}
            >
              {/* Main loop wire */}
              <rect
                x="55"
                y="45"
                width="350"
                height="160"
                rx="16"
                fill="none"
                stroke="#283f6c"
                strokeWidth="5"
              />
              {/* Animated current flow dashes scaled to actual I = V / R */}
              <rect
                x="55"
                y="45"
                width="350"
                height="160"
                rx="16"
                fill="none"
                stroke={ohm.level === "overload" ? "#e9a23b" : "#19b5cc"}
                strokeWidth="4"
                strokeDasharray="10 18"
                style={{
                  animation: `arthai-arrow-flow ${ohm.flowDurationSeconds}s linear infinite`,
                }}
              />

              {/* Battery (left side) */}
              <rect x="30" y="96" width="50" height="58" rx="6" fill="#101b36" />
              <line x1="40" y1="112" x2="70" y2="112" stroke="#f1f5fb" strokeWidth="4" />
              <line x1="46" y1="126" x2="64" y2="126" stroke="#19b5cc" strokeWidth="3" />
              <line x1="40" y1="138" x2="70" y2="138" stroke="#f1f5fb" strokeWidth="2.5" />
              <text x="55" y="170" textAnchor="middle" fill="#f1f5fb" fontSize="12" fontWeight="700" fontFamily="monospace">
                {ohm.voltage} V
              </text>

              {/* Resistor (top) */}
              <rect x="170" y="28" width="120" height="34" rx="6" fill="#18284b" stroke="#f1f5fb" strokeWidth="2" />
              <path
                d="M 182 45 L 194 36 L 206 54 L 218 36 L 230 54 L 242 36 L 254 54 L 266 36 L 278 45"
                fill="none"
                stroke="#e9a23b"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <text x="230" y="20" textAnchor="middle" fill="#f1f5fb" fontSize="12" fontWeight="700" fontFamily="monospace">
                R = {ohm.resistance} Ω
              </text>

              {/* Load / Bulb (right side) */}
              <circle
                cx="405"
                cy="125"
                r="26"
                fill={ohm.level === "overload" ? "#e9a23b" : "#19b5cc"}
                opacity={bulbOpacity}
              />
              <circle cx="405" cy="125" r="22" fill="#18284b" stroke="#f1f5fb" strokeWidth="2.5" />
              <circle
                cx="405"
                cy="125"
                r="11"
                fill={ohm.level === "overload" ? "#e9a23b" : "#19b5cc"}
                opacity={bulbOpacity}
              />
              <text x="405" y="168" textAnchor="middle" fill="#9eb0cc" fontSize="11" fontFamily="monospace">
                Load
              </text>

              {/* Ammeter readout (bottom) */}
              <rect x="170" y="188" width="120" height="34" rx="17" fill="#18284b" stroke="#19b5cc" strokeWidth="2" />
              <text x="230" y="209" textAnchor="middle" fill="#19b5cc" fontSize="12" fontWeight="700" fontFamily="monospace">
                I = {ohm.currentMilliAmps.toFixed(1)} mA
              </text>
            </svg>

            <p className="text-center text-xs leading-relaxed text-sidebar-muted">
              Dash speed reflects actual current: faster flow means higher{" "}
              <code className="font-mono text-signal">I = V / R</code>.
            </p>
          </Card>

          <Card className="flex flex-col gap-5 p-5">
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between text-xs font-semibold text-ink">
                  <span>Voltage (V)</span>
                  <span className="font-mono text-primary">{voltage} V</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={24}
                  step={0.5}
                  value={voltage}
                  onChange={(e) => setVoltage(Number(e.target.value))}
                  className="accent-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between text-xs font-semibold text-ink">
                  <span>Resistance (R)</span>
                  <span className="font-mono text-primary">{resistance} Ω</span>
                </span>
                <input
                  type="range"
                  min={10}
                  max={1000}
                  step={10}
                  value={resistance}
                  onChange={(e) => setResistance(Number(e.target.value))}
                  className="accent-primary"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-control border border-border-subtle bg-surface p-3">
                <p className="text-[11px] font-medium text-ink-muted">Current (I = V / R)</p>
                <p className="mt-1 font-mono text-lg font-semibold text-ink">
                  {ohm.currentAmps.toFixed(3)} A
                </p>
                <p className="font-mono text-[11px] text-ink-muted">
                  {ohm.currentMilliAmps.toFixed(1)} mA
                </p>
              </div>
              <div className="rounded-control border border-border-subtle bg-surface p-3">
                <p className="text-[11px] font-medium text-ink-muted">Power (P = V × I)</p>
                <p className="mt-1 font-mono text-lg font-semibold text-ink">
                  {ohm.powerWatts.toFixed(2)} W
                </p>
                <p className="font-mono text-[11px] text-ink-muted">
                  {ohm.powerMilliWatts.toFixed(0)} mW
                </p>
              </div>
            </div>

            <p className="rounded-control border border-highlight bg-highlight/60 p-3 text-xs leading-relaxed text-on-highlight">
              {ohm.explanation}
            </p>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => speakLiveExplanation(ohm.explanation, setSpeechNotice)}
                className="h-9 px-3 text-xs"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Speak readout (browser voice)</span>
              </Button>
              <Link
                href={`/tutor?q=${encodeURIComponent(
                  `In Ohm's Law, if V=${ohm.voltage}V and R=${ohm.resistance}Ω, I get I=${ohm.currentMilliAmps.toFixed(1)}mA and P=${ohm.powerWatts.toFixed(2)}W. Explain intuitively why this happens.`
                )}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-control bg-primary px-3 text-xs font-medium text-white hover:bg-primary-hover"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ask AI Tutor</span>
              </Link>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: Logic Gates */}
      {activeTab === "logic" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <Card className="flex flex-col items-center justify-center gap-5 border-navy-border bg-sidebar p-6 text-on-sidebar">
            <div className="flex flex-wrap justify-center gap-1.5">
              {LOGIC_GATE_TYPES.map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={gate === g}
                  onClick={() => setGate(g)}
                  className={`rounded-control border px-3 py-1.5 font-mono text-xs font-semibold cursor-pointer transition-colors ${
                    gate === g
                      ? "border-signal bg-signal text-sidebar"
                      : "border-navy-border bg-navy-surface text-sidebar-muted hover:text-on-sidebar"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <LogicGateSchematic gate={gate} a={inputA} b={inputB} out={gateOutput} />

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                aria-pressed={inputA === 1}
                onClick={() => setInputA((prev) => (prev === 1 ? 0 : 1))}
                className={`rounded-control border px-4 py-2 font-mono text-xs font-semibold cursor-pointer transition-colors ${
                  inputA === 1
                    ? "border-signal bg-signal/20 text-signal"
                    : "border-navy-border bg-navy-surface text-sidebar-muted"
                }`}
              >
                Toggle A: {inputA}
              </button>
              {!gateMeta.unary && (
                <button
                  type="button"
                  aria-pressed={inputB === 1}
                  onClick={() => setInputB((prev) => (prev === 1 ? 0 : 1))}
                  className={`rounded-control border px-4 py-2 font-mono text-xs font-semibold cursor-pointer transition-colors ${
                    inputB === 1
                      ? "border-signal bg-signal/20 text-signal"
                      : "border-navy-border bg-navy-surface text-sidebar-muted"
                  }`}
                >
                  Toggle B: {inputB}
                </button>
              )}
            </div>
          </Card>

          <Card className="flex flex-col gap-4 p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-semibold text-ink">
                  {gateMeta.name}
                </h2>
                <Badge variant="primary" className="font-mono">
                  {gateMeta.expression}
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {gateMeta.summary}
              </p>
            </div>

            <div className="overflow-hidden rounded-control border border-border-subtle">
              <table className="w-full text-left font-mono text-xs">
                <thead className="bg-surface text-ink-muted">
                  <tr>
                    <th className="px-3 py-2">A</th>
                    {!gateMeta.unary && <th className="px-3 py-2">B</th>}
                    <th className="px-3 py-2">Output (Y)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {truthRows.map((row, idx) => {
                    const isActive =
                      row.a === inputA && (gateMeta.unary || row.b === inputB);
                    return (
                      <tr
                        key={idx}
                        className={
                          isActive
                            ? "bg-highlight font-semibold text-on-highlight"
                            : "bg-card text-ink"
                        }
                      >
                        <td className="px-3 py-2">{row.a}</td>
                        {!gateMeta.unary && <td className="px-3 py-2">{row.b}</td>}
                        <td className="px-3 py-2">{row.out}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  speakLiveExplanation(
                    `${gateMeta.name}. ${gateMeta.summary} Right now Input A is ${inputA}${gateMeta.unary ? "" : `, Input B is ${inputB}`}, so output is ${gateOutput}.`,
                    setSpeechNotice
                  )
                }
                className="h-9 px-3 text-xs"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Speak state (browser voice)</span>
              </Button>
              <Link
                href={`/tutor?q=${encodeURIComponent(
                  `Explain the ${gateMeta.name} (${gateMeta.expression}) with a real-life example when A=${inputA}${gateMeta.unary ? "" : ` and B=${inputB}`} gives output ${gateOutput}.`
                )}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-control bg-primary px-3 text-xs font-medium text-white hover:bg-primary-hover"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ask AI Tutor</span>
              </Link>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: CPU Instruction Cycle */}
      {activeTab === "cpu" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
          <Card className="flex flex-col gap-4 border-navy-border bg-sidebar p-6 text-on-sidebar">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-sidebar-muted">
                  Mini-program: 14 + 8 → Memory[0x06]
                </p>
                <p className="font-heading text-lg font-semibold text-white">
                  {cpuStep.instructionText} ·{" "}
                  <span className="text-signal">{cpuStep.stage}</span>
                </p>
              </div>
              <Badge variant="neutral" className="font-mono">
                Step {cpuStepIdx + 1} / {CPU_CYCLE_STEPS.length}
              </Badge>
            </div>

            {/* Interactive CPU Architecture Blocks */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  { id: "PC", label: "PC", val: cpuStep.pc },
                  { id: "MAR", label: "MAR", val: cpuStep.mar },
                  { id: "MDR", label: "MDR", val: cpuStep.mdr },
                  { id: "IR", label: "IR", val: cpuStep.ir },
                  { id: "CU", label: "Control Unit", val: cpuStep.stage },
                  { id: "ALU", label: "ALU", val: cpuStep.aluOp },
                  { id: "ACC", label: "ACC / R1", val: cpuStep.acc },
                  { id: "MEM", label: "Mem[0x06]", val: cpuStep.mem06 },
                ] as const
              ).map((blk) => {
                const active = isCpuBlockActive(blk.id);
                return (
                  <div
                    key={blk.id}
                    className={`rounded-control border p-3 transition-colors ${
                      active
                        ? "border-signal bg-primary/35 text-white"
                        : "border-navy-border bg-navy-surface/70 text-sidebar-muted"
                    }`}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[0.06em]">
                      {blk.label}
                    </p>
                    <p className="mt-1 truncate font-mono text-xs font-bold">
                      {blk.val}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="rounded-control border border-navy-border bg-navy-surface/80 p-3.5 text-xs leading-relaxed text-on-sidebar">
              <span className="font-mono font-semibold text-signal">
                Active bus: {cpuStep.activeBus.toUpperCase()} —{" "}
              </span>
              {cpuStep.explanation}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  disabled={cpuStepIdx === 0}
                  onClick={() => setCpuStepIdx((i) => Math.max(0, i - 1))}
                  className="h-9 border-navy-border bg-navy-surface px-3 text-xs text-on-sidebar hover:bg-primary/40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </Button>
                <Button
                  variant="primary"
                  disabled={cpuStepIdx === CPU_CYCLE_STEPS.length - 1}
                  onClick={() =>
                    setCpuStepIdx((i) => Math.min(CPU_CYCLE_STEPS.length - 1, i + 1))
                  }
                  className="h-9 px-3 text-xs"
                >
                  <span>Next step</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setCpuStepIdx(0)}
                  className="h-9 border-navy-border bg-navy-surface px-3 text-xs text-on-sidebar hover:bg-primary/40"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </Button>
              </div>
              <Button
                variant="outline"
                onClick={() => speakLiveExplanation(cpuStep.explanation, setSpeechNotice)}
                className="h-9 border-navy-border bg-navy-surface px-3 text-xs text-on-sidebar hover:bg-primary/40"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Speak step</span>
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col gap-4 p-5">
            <h2 className="font-heading text-sm font-semibold text-ink">
              Memory Snapshot
            </h2>
            <ul className="divide-y divide-border-subtle rounded-control border border-border-subtle">
              {CPU_MEMORY_SNAPSHOT.map((cell) => {
                const isTarget = cell.addr === "0x06";
                const isMar = cell.addr === cpuStep.mar;
                return (
                  <li
                    key={cell.addr}
                    className={`flex items-center justify-between px-3 py-2 font-mono text-xs ${
                      isMar
                        ? "bg-highlight font-semibold text-on-highlight"
                        : "bg-card text-ink"
                    }`}
                  >
                    <span>{cell.addr}</span>
                    <span>
                      {isTarget ? cpuStep.mem06 : cell.label}
                    </span>
                  </li>
                );
              })}
            </ul>
            <Link
              href={`/tutor?q=${encodeURIComponent(
                `Explain the ${cpuStep.stage} stage of the CPU instruction cycle for "${cpuStep.instructionText}" when PC=${cpuStep.pc}, MAR=${cpuStep.mar}, MDR=${cpuStep.mdr}, and ACC=${cpuStep.acc}.`
              )}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-control bg-primary px-3 text-xs font-medium text-white hover:bg-primary-hover"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ask AI Tutor about this stage</span>
            </Link>
          </Card>
        </div>
      )}

      {/* TAB 4: Honest Biology / 3D status */}
      {activeTab === "bio" && (
        <Card className="flex flex-col items-start gap-3 p-6">
          <div className="flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="font-heading text-base font-semibold text-ink">
              Interactive 3D Biological Models — Not Yet Included
            </h2>
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
            Per ArthAI&apos;s honesty standard, static pictures are never presented as
            interactive 3D simulations. Interactive Three.js/WebGL biological models
            (such as a rotatable 3D human heart) are not installed in this build yet.
          </p>
          <p className="text-xs text-ink-muted">
            Right now, you can upload any textbook diagram page and explore clickable
            components, arrows, and audio-synced walkthroughs in the Spatial Diagram Explorer.
          </p>
          <Link
            href="/explorer"
            className="mt-1 inline-flex h-10 items-center rounded-control bg-primary px-4 text-xs font-medium text-white hover:bg-primary-hover"
          >
            Open Spatial Diagram Explorer
          </Link>
        </Card>
      )}
    </div>
  );
}
