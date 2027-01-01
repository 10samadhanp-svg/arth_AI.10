import assert from "node:assert/strict";
import {
  CPU_CYCLE_STEPS,
  buildTruthTable,
  calculateOhmsLaw,
  evaluateLogicGate,
} from "../lib/explore/labs.ts";

// Ohm's Law exact calculations
const steady = calculateOhmsLaw(12, 100);
assert.equal(steady.voltage, 12);
assert.equal(steady.resistance, 100);
assert.ok(Math.abs(steady.currentAmps - 0.12) < 1e-6);
assert.ok(Math.abs(steady.currentMilliAmps - 120) < 1e-4);
assert.ok(Math.abs(steady.powerWatts - 1.44) < 1e-6);
assert.equal(steady.level, "normal");

const overload = calculateOhmsLaw(24, 10);
assert.equal(overload.level, "overload");
assert.ok(overload.currentAmps === 2.4);

const low = calculateOhmsLaw(5, 1000);
assert.equal(low.level, "low");

// Logic Gates truth tables
assert.equal(evaluateLogicGate("AND", 1, 1), 1);
assert.equal(evaluateLogicGate("AND", 1, 0), 0);
assert.equal(evaluateLogicGate("OR", 0, 1), 1);
assert.equal(evaluateLogicGate("OR", 0, 0), 0);
assert.equal(evaluateLogicGate("NOT", 0, 1), 1);
assert.equal(evaluateLogicGate("NOT", 1, 0), 0);
assert.equal(evaluateLogicGate("NAND", 1, 1), 0);
assert.equal(evaluateLogicGate("NAND", 0, 1), 1);
assert.equal(evaluateLogicGate("NOR", 0, 0), 1);
assert.equal(evaluateLogicGate("NOR", 0, 1), 0);
assert.equal(evaluateLogicGate("XOR", 1, 0), 1);
assert.equal(evaluateLogicGate("XOR", 1, 1), 0);

assert.equal(buildTruthTable("NOT").length, 2);
assert.equal(buildTruthTable("XOR").length, 4);

// CPU Instruction Cycle completes 14 + 8 = 22
assert.equal(CPU_CYCLE_STEPS.length, 12);
assert.equal(CPU_CYCLE_STEPS[0].stage, "Fetch");
assert.equal(CPU_CYCLE_STEPS[0].pc, "0x00");
assert.equal(CPU_CYCLE_STEPS[CPU_CYCLE_STEPS.length - 1].stage, "Store");
assert.equal(CPU_CYCLE_STEPS[CPU_CYCLE_STEPS.length - 1].acc, "22");
assert.equal(CPU_CYCLE_STEPS[CPU_CYCLE_STEPS.length - 1].mem06, "22");

console.log("LABS_TESTS_PASSED");
