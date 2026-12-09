import { test } from "node:test";
import assert from "node:assert/strict";
import { changedRows, revertRows } from "./logic.js";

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

test("revertRows: undoes one change and keeps a later one", () => {
  const b2 = { ...b, amount: 25 };
  const first = { ...base, entries: [a, b2] }; // this write fails
  const c = { id: "c", amount: 5 };
  const cur = { ...first, entries: [...first.entries, c] }; // later write, kept
  const out = revertRows(cur, base, changedRows(base, first));
  assert.deepEqual(out.entries, [a, b, c]);
});

test("revertRows: removes an added row and restores a removed one", () => {
  const c = { id: "c", amount: 5 };
  const next = { ...base, entries: [a, b, c], debts: [] };
  const out = revertRows(next, base, changedRows(base, next));
  assert.deepEqual(out.entries, [a, b]);
  assert.deepEqual(out.debts, [d]);
});

test("revertRows: restores settings", () => {
  const next = { ...base, settings: { x: 2 } };
  assert.deepEqual(revertRows(next, base, changedRows(base, next)).settings, { x: 1 });
});
