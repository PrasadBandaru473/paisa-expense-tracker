import { test } from "node:test";
import assert from "node:assert/strict";
import {
  goalSaved,
  goalPace,
  netWorthSeries,
  emiMonths,
  emiPaidCount,
  emiPaidInMonth,
  emiFinished,
  emiAlerts,
} from "./logic.js";

const E = (over) => ({ id: Math.random().toString(36), status: "active", type: "expense", ...over });

test("goalSaved sums the source since the goal started; goalPace computes need/month", () => {
  const entries = [
    E({ bucket: "Savings", amount: 27200, date: "2026-06-05" }), // before goal start
    E({ bucket: "Savings", amount: 27200, date: "2026-07-05" }),
    E({ bucket: "Needs", amount: 11000, date: "2026-07-02" }),
    E({ bucket: "Extra expenses", amount: 5000, date: "2026-07-08", sub_tag: "goa fund" }),
  ];
  const bucketGoal = { name: "Nest egg", target: 100000, from: "2026-07", by: "2026-10", source: { kind: "bucket", value: "Savings" } };
  assert.equal(goalSaved(entries, bucketGoal), 27200); // June excluded
  const pace = goalPace(bucketGoal, 27200, "2026-07-09");
  assert.equal(pace.monthsLeft, 4); // Jul..Oct
  assert.equal(Math.round(pace.perMonth), Math.round(72800 / 4));
  const tagGoal = { name: "Goa", target: 20000, from: "2026-07", source: { kind: "tag", value: "goa fund" } };
  assert.equal(goalSaved(entries, tagGoal), 5000);
  assert.equal(goalPace(tagGoal, 5000, "2026-07-09"), null); // no deadline
});

test("netWorthSeries replays month-ends: cash + collect − dues − debts", () => {
  const accounts = [{ id: "acc1", name: "HDFC", kind: "credit_card", closed_at: null }];
  const debts = [{ id: "d1", name: "chit", total_owed: 9500, created_at: "2026-06-01T00:00:00Z", closed_at: null }];
  const entries = [
    E({ type: "credit", credit_source: "salary", amount: 100000, date: "2026-06-01" }),
    E({ bucket: "Needs", amount: 20000, date: "2026-06-10" }),
    // July: card swipe (no cash impact, +dues) and a split with money out
    E({ id: "cs", bucket: "Extra expenses", amount: 5000, date: "2026-07-03", account_id: "acc1" }),
    E({ id: "sp", bucket: "Extra expenses", amount: 2000, date: "2026-07-04", split_state: "open" }),
  ];
  const s = netWorthSeries(entries, debts, accounts, "2026-07-09", 2);
  assert.equal(s.length, 2);
  const june = s[0], july = s[1];
  assert.equal(june.month, "2026-06");
  assert.equal(june.cash, 80000);
  assert.equal(june.net, 80000 - 9500);
  assert.equal(july.cash, 78000); // split paid in cash
  assert.equal(july.dues, 5000);
  assert.equal(july.collect, 2000);
  assert.equal(july.net, 78000 + 2000 - 5000 - 9500);
});

test("EMI helpers: months, paid tracking, finish, alerts", () => {
  const emi = { id: "emi1", name: "phone", total: 24000, monthly: 2000, due_day: 12, closed_at: null };
  assert.equal(emiMonths(emi), 12);
  const entries = [
    E({ bucket: "Needs", amount: 2000, date: "2026-06-12", emi_id: "emi1" }),
    E({ bucket: "Needs", amount: 2000, date: "2026-07-05", emi_id: "emi1" }),
  ];
  assert.equal(emiPaidCount(entries, emi), 2);
  assert.equal(emiPaidInMonth(entries, emi, "2026-07"), true);
  assert.equal(emiFinished(entries, emi), false);
  // paid this month → no alert even though due day is near
  assert.equal(emiAlerts(entries, [emi], "2026-07-09").length, 0);
  // unpaid month → alert with days left
  const unpaid = [E({ bucket: "Needs", amount: 2000, date: "2026-06-12", emi_id: "emi1" })];
  const al = emiAlerts(unpaid, [emi], "2026-07-09");
  assert.equal(al.length, 1);
  assert.equal(al[0].daysLeft, 3);
  // fully paid EMI never alerts
  const done = Array.from({ length: 12 }, (_, i) =>
    E({ bucket: "Needs", amount: 2000, date: `2025-${String(i + 1).padStart(2, "0")}-12`, emi_id: "emi1" })
  );
  assert.equal(emiFinished(done, emi), true);
  assert.equal(emiAlerts(done, [emi], "2026-07-09").length, 0);
});

test("isNetworkError classifies fetch failures vs server errors", async () => {
  const { isNetworkError } = await import("./store.js");
  assert.equal(isNetworkError(new TypeError("Failed to fetch")), true);
  assert.equal(isNetworkError(new Error("NetworkError when attempting to fetch resource")), true);
  assert.equal(isNetworkError(new Error("duplicate key value violates unique constraint")), false);
  assert.equal(isNetworkError({ message: "permission denied for table entries" }), false);
});
