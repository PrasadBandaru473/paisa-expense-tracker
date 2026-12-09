import { test } from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  monthCredits,
  monthSpend,
  bucketSpend,
  debtOutstanding,
  totalOutstandingDebt,
  cumulativeDaily,
  monthlyTotals,
  topExpenses,
} from "./logic.js";

const E = (over) => ({
  id: Math.random().toString(36),
  status: "active",
  type: "expense",
  ...over,
});

const july = [
  E({ type: "credit", credit_source: "opening_balance", amount: 36400, date: "2026-07-01" }),
  E({ type: "credit", credit_source: "salary", amount: 100000, date: "2026-07-01" }),
  E({ bucket: "Needs", amount: 11000, date: "2026-07-02", note: "rent" }),
  E({ bucket: "Savings", amount: 27200, date: "2026-07-02", note: "ramesh chit" }),
  E({ bucket: "Debt clear", amount: 6500, date: "2026-07-03", note: "amazon pay", debt_id: "d1" }),
  E({ bucket: "Sent out", amount: 10000, date: "2026-07-03", note: "Meera" }),
  E({ bucket: "Sent out", amount: 1000, date: "2026-07-03", note: "Ravi" }),
  E({ bucket: "Extra expenses", amount: 800, date: "2026-07-05", note: "KFC", sub_tag: "food" }),
  E({ bucket: "Extra expenses", amount: 1700, date: "2026-07-05", note: "lulu mall", sub_tag: "shopping" }),
];

test("balance starts at zero with no entries", () => {
  assert.equal(balance([]), 0);
});

test("balance = credits − expenses (active only)", () => {
  assert.equal(balance(july), 136400 - 58200);
});

test("reverted entries are excluded everywhere", () => {
  const withRevert = july.map((e) =>
    e.note === "KFC" ? { ...e, status: "reverted" } : e
  );
  assert.equal(balance(withRevert), 136400 - 58200 + 800);
  assert.equal(bucketSpend(withRevert, "2026-07")["Extra expenses"], 1700);
});

test("month totals", () => {
  assert.equal(monthCredits(july, "2026-07"), 136400);
  assert.equal(monthSpend(july, "2026-07"), 58200);
  assert.equal(monthSpend(july, "2026-06"), 0);
});

test("bucket spend matches Prasad's July categories", () => {
  const s = bucketSpend(july, "2026-07");
  assert.equal(s["Needs"], 11000);
  assert.equal(s["Savings"], 27200);
  assert.equal(s["Debt clear"], 6500);
  assert.equal(s["Sent out"], 11000);
  assert.equal(s["Extra expenses"], 2500);
});

test("debt outstanding and totals", () => {
  const debt = { id: "d1", name: "amazon pay", total_owed: 6500, closed_at: null };
  const chit = { id: "d2", name: "sunita chit", total_owed: 9500, closed_at: null };
  assert.equal(debtOutstanding(july, debt), 0);
  assert.equal(debtOutstanding(july, chit), 9500);
  assert.equal(totalOutstandingDebt(july, [debt, chit]), 9500);
});

test("cumulative daily series", () => {
  const series = cumulativeDaily(july, "2026-07");
  assert.equal(series.length, 31);
  assert.equal(series[0].cum, 0); // July 1: only credits
  assert.equal(series[1].cum, 38200); // rent + chit
  assert.equal(series[30].cum, 58200); // month total
});

test("monthlyTotals returns 6 months ending at current", () => {
  const rows = monthlyTotals(july, "2026-07", 6);
  assert.equal(rows.length, 6);
  assert.equal(rows[5].month, "2026-07");
  assert.equal(rows[5].spent, 58200);
  assert.equal(rows[0].spent, 0);
});

test("topExpenses sorts by amount", () => {
  const top = topExpenses(july, "2026-07", 3);
  assert.deepEqual(top.map((e) => e.amount), [27200, 11000, 10000]);
});

test("limitChecks reports month, category and label limits", async () => {
  const { limitChecks } = await import("./logic.js");
  const settings = {
    monthlyLimit: 20000,
    buckets: [{ name: "Needs", budget: 12000 }, { name: "Savings", budget: 0 }, { name: "Expenses", budget: 2000 }],
    labelLimits: { "kerala trip": 5000 },
  };
  const es = [
    { id: "1", status: "active", type: "expense", bucket: "Needs", amount: 11000, date: "2026-07-02" },
    { id: "2", status: "active", type: "expense", bucket: "Expenses", amount: 2500, date: "2026-07-03", sub_tag: "kerala trip" },
    { id: "3", status: "active", type: "expense", bucket: "Savings", amount: 9000, date: "2026-07-04" },
  ];
  const cs = limitChecks(es, settings, "2026-07");
  const month = cs.find((c) => c.kind === "month");
  assert.equal(month.spent, 13500); // savings excluded from the month cap
  assert.equal(month.over, false);
  const needs = cs.find((c) => c.key === "Needs");
  assert.equal(needs.spent, 11000);
  assert.equal(needs.near, true); // 11000 of 12000 = 92%
  const extra = cs.find((c) => c.key === "Expenses");
  assert.equal(extra.over, true); // 2500 of 2000
  const label = cs.find((c) => c.kind === "label");
  assert.equal(label.spent, 2500);
  assert.equal(cs.some((c) => c.key === "Savings"), false); // no limit set → not reported
});

test("limitCrossings flags only the limits a draft expense would break", async () => {
  const { limitCrossings } = await import("./logic.js");
  const settings = { monthlyLimit: 20000, buckets: [{ name: "Needs", budget: 12000 }], labelLimits: { food: 1000 } };
  const es = [{ id: "1", status: "active", type: "expense", bucket: "Needs", amount: 11500, date: "2026-07-02" }];
  // ₹800 in Needs breaks the Needs cap but not the month cap
  const c1 = limitCrossings(es, settings, { amount: 800, bucket: "Needs", date: "2026-07-05" });
  assert.equal(c1.length, 1);
  assert.equal(c1[0].kind, "category");
  assert.equal(c1[0].exceedBy, 300);
  // a labelled expense breaks its label cap
  const c2 = limitCrossings(es, settings, { amount: 1200, bucket: "Savings", sub_tag: "food", date: "2026-07-05" });
  assert.equal(c2.length, 1);
  assert.equal(c2[0].kind, "label");
  // savings never counts against the month cap
  const c3 = limitCrossings(es, settings, { amount: 50000, bucket: "Savings", date: "2026-07-05" });
  assert.equal(c3.length, 0);
  // small spend, nothing crossed
  assert.equal(limitCrossings(es, settings, { amount: 100, bucket: "Needs", date: "2026-07-05" }).length, 0);
});
