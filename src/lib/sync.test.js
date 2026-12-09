import { test } from "node:test";
import assert from "node:assert/strict";
import { changedRows } from "./logic.js";

const a = { id: "a", amount: 10 };
const b = { id: "b", amount: 20 };
const d = { id: "d", name: "loan" };
const base = { entries: [a, b], debts: [d], accounts: [], emis: [], settings: { x: 1 } };

test("changedRows: added, replaced and removed ids; untouched rows skipped", () => {
  const b2 = { ...b, amount: 25 };
  const c = { id: "c", amount: 5 };
  const next = { ...base, entries: [a, b2, c], debts: [] };
  assert.deepEqual(changedRows(base, next), { entries: ["b", "c"], debts: ["d"] });
});

test("changedRows: settings flagged only when replaced", () => {
  assert.deepEqual(changedRows(base, { ...base }), {});
  assert.deepEqual(changedRows(base, { ...base, settings: { x: 2 } }), { settings: true });
});

