export interface OhmsLawResult {
  voltage: number;
  resistance: number;
  currentAmps: number;
  currentMilliAmps: number;
  powerWatts: number;
  powerMilliWatts: number;
  level: "low" | "normal" | "high" | "overload";
  flowDurationSeconds: number;
  explanation: string;
}

export function calculateOhmsLaw(voltage: number, resistance: number): OhmsLawResult {
  const safeV = Math.max(0.5, Math.min(24, Number.isFinite(voltage) ? voltage : 12));
  const safeR = Math.max(10, Math.min(1000, Number.isFinite(resistance) ? resistance : 100));

  const currentAmps = safeV / safeR;
  const currentMilliAmps = currentAmps * 1000;
  const powerWatts = safeV * currentAmps;
  const powerMilliWatts = powerWatts * 1000;

  let level: OhmsLawResult["level"] = "normal";
  if (currentMilliAmps < 20) level = "low";
  else if (currentMilliAmps <= 200) level = "normal";
  else if (currentMilliAmps <= 500) level = "high";
  else level = "overload";

  // Higher current → shorter animation period (faster moving charge dots)
  const flowDurationSeconds = Number(
    Math.max(0.45, Math.min(4.0, 0.9 / Math.max(0.1, currentAmps))).toFixed(2)
  );

  const explanation =
    level === "overload"
      ? `At ${safeV} V across ${safeR} Ω, current reaches ${currentMilliAmps.toFixed(0)} mA (${powerWatts.toFixed(2)} W). That exceeds a typical 0.25 W resistor rating — increase resistance or lower voltage to protect the circuit.`
      : level === "high"
        ? `Current is ${currentMilliAmps.toFixed(0)} mA and power is ${powerWatts.toFixed(2)} W. Because resistance is fairly low for ${safeV} V, charge flows quickly and the load glows brightly.`
        : level === "low"
          ? `High resistance (${safeR} Ω) limits current to ${currentMilliAmps.toFixed(1)} mA (${powerMilliWatts.toFixed(0)} mW). Charge moves slowly and the load is dim.`
          : `Using Ohm's Law (I = V / R), ${safeV} V divided by ${safeR} Ω produces ${currentMilliAmps.toFixed(1)} mA of current and ${powerMilliWatts.toFixed(0)} mW of power in a steady operating range.`;

  return {
    voltage: safeV,
    resistance: safeR,
    currentAmps,
    currentMilliAmps,
    powerWatts,
    powerMilliWatts,
    level,
    flowDurationSeconds,
    explanation,
  };
}

export type LogicGateType = "AND" | "OR" | "NOT" | "NAND" | "NOR" | "XOR";
export type Bit = 0 | 1;

export const LOGIC_GATE_TYPES: readonly LogicGateType[] = [
  "AND",
  "OR",
  "NOT",
  "NAND",
  "NOR",
  "XOR",
] as const;

export const LOGIC_GATE_META: Record<
  LogicGateType,
  { name: string; expression: string; summary: string; unary: boolean }
> = {
  AND: {
    name: "AND Gate",
    expression: "Y = A · B",
    summary: "Output is 1 only when both Input A and Input B are 1.",
    unary: false,
  },
  OR: {
    name: "OR Gate",
    expression: "Y = A + B",
    summary: "Output is 1 when at least one input is 1.",
    unary: false,
  },
  NOT: {
    name: "NOT Gate (Inverter)",
    expression: "Y = Ā",
    summary: "Flips the single input: 0 becomes 1, and 1 becomes 0.",
    unary: true,
  },
  NAND: {
    name: "NAND Gate",
    expression: "Y = ¬(A · B)",
    summary: "Opposite of AND: output is 0 only when both inputs are 1.",
    unary: false,
  },
  NOR: {
    name: "NOR Gate",
    expression: "Y = ¬(A + B)",
    summary: "Opposite of OR: output is 1 only when both inputs are 0.",
    unary: false,
  },
  XOR: {
    name: "XOR Gate",
    expression: "Y = A ⊕ B",
    summary: "Output is 1 when the two inputs are different.",
    unary: false,
  },
};

export function evaluateLogicGate(
  gate: LogicGateType,
  a: Bit,
  b: Bit
): Bit {
  switch (gate) {
    case "AND":
      return a && b ? 1 : 0;
    case "OR":
      return a || b ? 1 : 0;
    case "NOT":
      return a ? 0 : 1;
    case "NAND":
      return a && b ? 0 : 1;
    case "NOR":
      return a || b ? 0 : 1;
    case "XOR":
      return a !== b ? 1 : 0;
  }
}

export interface TruthTableRow {
  a: Bit;
  b: Bit | null;
  out: Bit;
}

export function buildTruthTable(gate: LogicGateType): TruthTableRow[] {
  if (gate === "NOT") {
    return [
      { a: 0, b: null, out: evaluateLogicGate("NOT", 0, 0) },
      { a: 1, b: null, out: evaluateLogicGate("NOT", 1, 0) },
    ];
  }
  const pairs: Array<[Bit, Bit]> = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  return pairs.map(([a, b]) => ({
    a,
    b,
    out: evaluateLogicGate(gate, a, b),
  }));
}

export type CpuStageName = "Fetch" | "Decode" | "Execute" | "Store";

export interface CpuStepState {
  instructionIndex: number;
  stage: CpuStageName;
  instructionText: string;
  pc: string;
  mar: string;
  mdr: string;
  ir: string;
  acc: string;
  mem06: string;
  aluOp: string;
  activeBlocks: Array<"PC" | "MAR" | "MDR" | "MEM" | "IR" | "CU" | "ALU" | "ACC">;
  activeBus: "address" | "data" | "control" | "internal";
  explanation: string;
}

export const CPU_MEMORY_SNAPSHOT = [
  { addr: "0x00", label: "LOAD [04]" },
  { addr: "0x01", label: "ADD [05]" },
  { addr: "0x02", label: "STORE [06]" },
  { addr: "0x04", label: "14 (operand A)" },
  { addr: "0x05", label: "8 (operand B)" },
  { addr: "0x06", label: "Result slot" },
] as const;

export const CPU_CYCLE_STEPS: readonly CpuStepState[] = [
  {
    instructionIndex: 0,
    stage: "Fetch",
    instructionText: "LOAD [04]",
    pc: "0x00",
    mar: "0x00",
    mdr: "LOAD [04]",
    ir: "LOAD [04]",
    acc: "0",
    mem06: "0",
    aluOp: "IDLE",
    activeBlocks: ["PC", "MAR", "MEM", "MDR", "IR"],
    activeBus: "address",
    explanation:
      "The Program Counter (PC) holds 0x00. It copies 0x00 into MAR, reads the instruction LOAD [04] from Memory into MDR, and places it in the Instruction Register (IR).",
  },
  {
    instructionIndex: 0,
    stage: "Decode",
    instructionText: "LOAD [04]",
    pc: "0x01",
    mar: "0x04",
    mdr: "LOAD [04]",
    ir: "LOAD [04]",
    acc: "0",
    mem06: "0",
    aluOp: "IDLE",
    activeBlocks: ["IR", "CU", "MAR"],
    activeBus: "control",
    explanation:
      "The Control Unit (CU) decodes LOAD [04], increments PC to 0x01 for the next cycle, and puts operand address 0x04 into MAR.",
  },
  {
    instructionIndex: 0,
    stage: "Execute",
    instructionText: "LOAD [04]",
    pc: "0x01",
    mar: "0x04",
    mdr: "14",
    ir: "LOAD [04]",
    acc: "0",
    mem06: "0",
    aluOp: "PASS 14",
    activeBlocks: ["MEM", "MDR", "ALU"],
    activeBus: "data",
    explanation:
      "Memory sends the value 14 from address 0x04 across the data bus into MDR and prepares it to enter the accumulator.",
  },
  {
    instructionIndex: 0,
    stage: "Store",
    instructionText: "LOAD [04]",
    pc: "0x01",
    mar: "0x04",
    mdr: "14",
    ir: "LOAD [04]",
    acc: "14",
    mem06: "0",
    aluOp: "IDLE",
    activeBlocks: ["ALU", "ACC"],
    activeBus: "internal",
    explanation:
      "The value 14 is written into the accumulator register (ACC = 14). Instruction 1 is complete.",
  },
  {
    instructionIndex: 1,
    stage: "Fetch",
    instructionText: "ADD [05]",
    pc: "0x01",
    mar: "0x01",
    mdr: "ADD [05]",
    ir: "ADD [05]",
    acc: "14",
    mem06: "0",
    aluOp: "IDLE",
    activeBlocks: ["PC", "MAR", "MEM", "MDR", "IR"],
    activeBus: "address",
    explanation:
      "PC now points to 0x01. The CPU fetches ADD [05] from memory into MDR and loads it into IR.",
  },
  {
    instructionIndex: 1,
    stage: "Decode",
    instructionText: "ADD [05]",
    pc: "0x02",
    mar: "0x05",
    mdr: "ADD [05]",
    ir: "ADD [05]",
    acc: "14",
    mem06: "0",
    aluOp: "ADD",
    activeBlocks: ["IR", "CU", "MAR"],
    activeBus: "control",
    explanation:
      "CU decodes ADD [05], advances PC to 0x02, sets MAR to 0x05, and configures the ALU for addition.",
  },
  {
    instructionIndex: 1,
    stage: "Execute",
    instructionText: "ADD [05]",
    pc: "0x02",
    mar: "0x05",
    mdr: "8",
    ir: "ADD [05]",
    acc: "14",
    mem06: "0",
    aluOp: "14 + 8 = 22",
    activeBlocks: ["MEM", "MDR", "ACC", "ALU"],
    activeBus: "data",
    explanation:
      "Memory supplies operand B (8) into MDR. The ALU adds ACC (14) + MDR (8) to compute 22.",
  },
  {
    instructionIndex: 1,
    stage: "Store",
    instructionText: "ADD [05]",
    pc: "0x02",
    mar: "0x05",
    mdr: "8",
    ir: "ADD [05]",
    acc: "22",
    mem06: "0",
    aluOp: "IDLE",
    activeBlocks: ["ALU", "ACC"],
    activeBus: "internal",
    explanation:
      "The ALU result 22 is saved back into the accumulator register (ACC = 22).",
  },
  {
    instructionIndex: 2,
    stage: "Fetch",
    instructionText: "STORE [06]",
    pc: "0x02",
    mar: "0x02",
    mdr: "STORE [06]",
    ir: "STORE [06]",
    acc: "22",
    mem06: "0",
    aluOp: "IDLE",
    activeBlocks: ["PC", "MAR", "MEM", "MDR", "IR"],
    activeBus: "address",
    explanation:
      "PC holds 0x02. The CPU fetches STORE [06] into IR.",
  },
  {
    instructionIndex: 2,
    stage: "Decode",
    instructionText: "STORE [06]",
    pc: "0x03",
    mar: "0x06",
    mdr: "STORE [06]",
    ir: "STORE [06]",
    acc: "22",
    mem06: "0",
    aluOp: "IDLE",
    activeBlocks: ["IR", "CU", "MAR"],
    activeBus: "control",
    explanation:
      "CU decodes STORE [06], moves PC to 0x03, and loads destination address 0x06 into MAR.",
  },
  {
    instructionIndex: 2,
    stage: "Execute",
    instructionText: "STORE [06]",
    pc: "0x03",
    mar: "0x06",
    mdr: "22",
    ir: "STORE [06]",
    acc: "22",
    mem06: "0",
    aluOp: "PASS 22",
    activeBlocks: ["ACC", "MDR"],
    activeBus: "internal",
    explanation:
      "ACC sends 22 to MDR to prepare writing it to memory address 0x06.",
  },
  {
    instructionIndex: 2,
    stage: "Store",
    instructionText: "STORE [06]",
    pc: "0x03",
    mar: "0x06",
    mdr: "22",
    ir: "STORE [06]",
    acc: "22",
    mem06: "22",
    aluOp: "IDLE",
    activeBlocks: ["MDR", "MEM"],
    activeBus: "data",
    explanation:
      "MDR writes 22 over the data bus into Memory[0x06]. The mini-program is finished with 14 + 8 = 22 stored.",
  },
];
