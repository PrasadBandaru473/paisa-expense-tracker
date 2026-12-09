import { test } from "node:test";
import assert from "node:assert/strict";
import { yearTotals, bucketSpendYear, yearSummary } from "./logic.js";

const E = (over) => ({ id: Math.random().toString(36), status: "active", type: "expense", ...over });

const entries = [
  E({ type: "credit", amount: 100000, date: "2026-07-01" }),
  E({ type: "credit", amount: 100000, date: "2026-08-01" }),
  E({ bucket: "Needs", amount: 11000, date: "2026-07-02" }),
  E({ bucket: "Needs", amount: 11000, date: "2026-08-02" }),
  E({ bucket: "Extra expenses", amount: 800, date: "2026-08-05" }),
  E({ bucket: "Needs", amount: 9999, date: "2025-12-25" }), // previous year — excluded
  E({ bucket: "Needs", amount: 5000, date: "2026-03-01", status: "reverted" }), // reverted — excluded
];

test("yearTotals: 12 rows, correct月 sums, other years excluded", () => {
  const rows = yearTotals(entries, "2026");
  assert.equal(rows.length, 12);
  assert.equal(rows[6].month, "2026-07");
  assert.equal(rows[6].credited, 100000);
  assert.equal(rows[6].spent, 11000);
  assert.equal(rows[7].spent, 11800);
  assert.equal(rows[2].spent, 0); // reverted March entry excluded
});

test("bucketSpendYear sums per bucket for that year only", () => {
  const map = bucketSpendYear(entries, "2026");
  assert.equal(map["Needs"], 22000);
  assert.equal(map["Extra expenses"], 800);
});

test("yearSummary nets credited vs spent", () => {
  const s = yearSummary(entries, "2026");
  assert.equal(s.credited, 200000);
  assert.equal(s.spent, 22800);
  assert.equal(s.net, 177200);
});
