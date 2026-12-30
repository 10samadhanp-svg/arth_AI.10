import assert from "node:assert/strict";
import {
  buildMonthGrid,
  formatIstTime,
  getIstMonthUtcRange,
  shiftMonthKey,
  toIstMonthKey,
} from "../lib/learning/calendar.ts";

// 1. IST month key crosses month boundary accurately at UTC+05:30
// 2026-12-31T18:30:00Z === 2027-01-01T00:00:00+05:30
assert.equal(toIstMonthKey("2026-12-31T18:29:59Z"), "2026-12");
assert.equal(toIstMonthKey("2026-12-31T18:30:00Z"), "2027-01");

// 2. shiftMonthKey wraps year boundaries cleanly
assert.equal(shiftMonthKey("2026-12", 1), "2027-01");
assert.equal(shiftMonthKey("2027-01", -1), "2026-12");

// 3. Exact UTC range for IST month (starts previous day 18:30:00Z)
const dec = getIstMonthUtcRange("2026-12");
assert.equal(dec.startUtcIso, "2026-11-30T18:30:00.000Z");
assert.equal(dec.endUtcIso, "2026-12-31T18:30:00.000Z");

// 4. Month grid is full Sun-Sat weeks covering all days in month
const grid = buildMonthGrid("2026-12");
assert.equal(grid.length % 7, 0);
const inMonthCount = grid.filter((c) => c.inMonth).length;
assert.equal(inMonthCount, 31);
assert.equal(grid.find((c) => c.dateKey === "2026-12-01")?.inMonth, true);
assert.equal(grid.find((c) => c.dateKey === "2026-12-31")?.inMonth, true);

// 5. IST time label includes IST suffix
assert.match(formatIstTime("2026-12-30T10:45:00Z"), /04:15\s*PM\s*IST/i);

console.log("LEARNING_LOG_TESTS_PASSED");
