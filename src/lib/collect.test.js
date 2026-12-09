import { test } from "node:test";
import assert from "node:assert/strict";
import { collectItems, collectGroups, owedByNames } from "./collect.js";
import { proposeDistribution } from "./logic.js";

const es = [
  { id: "l1", status: "active", type: "expense", bucket: "Lent out", amount: 7644, date: "2026-07-15", split_state: "open", owed_by: "Vikram" },
  { id: "l2", status: "active", type: "expense", bucket: "Lent out", amount: 1344, date: "2026-07-09", split_state: "open", owed_by: "vikram " },
  { id: "s1", status: "active", type: "expense", bucket: "Needs", amount: 2000, date: "2026-07-04", split_state: "open", owed_by: "Rahul" },
  { id: "r1", status: "active", type: "credit", credit_source: "split_return", parent_id: "s1", amount: 500, date: "2026-07-05" },
  { id: "n1", status: "active", type: "expense", bucket: "Lent out", amount: 300, date: "2026-07-01", split_state: "open" },
  { id: "settled", status: "active", type: "expense", bucket: "Lent out", amount: 999, date: "2026-06-01", split_state: "settled", owed_by: "Vikram" },
];

test("collectItems lists only open collectables with their outstanding", () => {
  const items = collectItems(es);
  assert.equal(items.length, 4); // settled one excluded
  assert.equal(items.find((i) => i.entry.id === "s1").outstanding, 1500); // 2000 − 500
  assert.equal(items.find((i) => i.entry.id === "s1").isLent, false);
  assert.equal(items.find((i) => i.entry.id === "l1").isLent, true);
});

test("collectGroups clubs by who owes, case-insensitively, unnamed last", () => {
  const gs = collectGroups(es);
  const veer = gs.find((g) => g.name.toLowerCase() === "vikram");
  assert.equal(veer.items.length, 2); // "Vikram" + "vikram " merge
  assert.equal(veer.total, 8988); // 7644 + 1344
  assert.equal(veer.lentTotal, 8988);
  const ram = gs.find((g) => g.name === "Rahul");
  assert.equal(ram.total, 1500);
  assert.equal(ram.splitTotal, 1500); // a split bill, not a loan
  assert.equal(gs[0].name.toLowerCase(), "vikram"); // biggest first
  assert.equal(gs[gs.length - 1].name, ""); // unnamed group trails
  assert.equal(gs[gs.length - 1].total, 300);
});

test("a lump repayment distributes across a group's items", () => {
  const veer = collectGroups(es).find((g) => g.name.toLowerCase() === "vikram");
  const alloc = proposeDistribution(veer.items.map((i) => ({ myCostSoFar: i.outstanding })), 5000);
  assert.equal(alloc.reduce((s, v) => s + v, 0), 5000); // nothing lost to rounding
  assert.ok(alloc.every((v, i) => v <= veer.items[i].outstanding)); // never over-allocates
});

test("owedByNames lists each person once", () => {
  assert.deepEqual(owedByNames(es), ["Rahul", "Vikram"]);
});

test("debtGroups clubs liabilities by who you owe", async () => {
  const { debtGroups, owedToNames } = await import("./collect.js");
  const { debtOutstanding, debtPaid } = await import("./logic.js");
  const debts = [
    { id: "d1", name: "chit 1", total_owed: 9500, owed_to: "Sunita", closed_at: null },
    { id: "d2", name: "chit 2", total_owed: 5000, owed_to: "sunita", closed_at: null },
    { id: "d3", name: "bike loan", total_owed: 20000, owed_to: "Bank", closed_at: null },
    { id: "d4", name: "misc", total_owed: 1000, closed_at: null },
    { id: "d5", name: "old", total_owed: 500, owed_to: "Bank", closed_at: "2026-06-01T00:00:00Z" }, // closed → excluded
  ];
  const paid = [{ id: "p1", status: "active", type: "expense", bucket: "Debt clear", amount: 2000, date: "2026-07-02", debt_id: "d1" }];
  const gs = debtGroups(paid, debts, debtOutstanding, debtPaid);
  const chin = gs.find((g) => g.name.toLowerCase() === "sunita");
  assert.equal(chin.items.length, 2); // case-insensitive merge
  assert.equal(chin.total, 12500); // (9500 − 2000) + 5000
  assert.equal(chin.items.find((i) => i.debt.id === "d1").paid, 2000);
  assert.equal(gs[0].name, "Bank"); // 20000 is the biggest
  assert.equal(gs[gs.length - 1].name, ""); // unnamed last
  assert.equal(gs.some((g) => g.items.some((i) => i.debt.id === "d5")), false);
  assert.deepEqual(owedToNames(debts), ["Bank", "Sunita"]);
});
