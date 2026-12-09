import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dailySpendSeries, weeklyTotals, monthPace, categoryTrend, weekVsLastWeek, yearMonthlyTrend,
  filterSource, incomeBySourceRange, incomeEntriesRange,
} from "./logic.js";

const E = (over) => ({ id: Math.random().toString(36), status: "active", type: "expense", ...over });

const entries = [
  E({ bucket: "Needs", amount: 700, date: "2026-11-28" }),
  E({ bucket: "Needs", amount: 100, date: "2026-11-30" }),
  E({ bucket: "Fun", amount: 300, date: "2026-11-05" }),
  E({ bucket: "Needs", amount: 200, date: "2026-12-01" }),
  E({ bucket: "Fun", amount: 50, date: "2026-12-03" }),
  E({ bucket: "Needs", amount: 999, date: "2026-12-03", status: "reverted" }),
  E({ type: "credit", amount: 50000, date: "2026-12-01", credit_source: "salary" }),
  E({ type: "credit", amount: 120, date: "2026-12-02" }), // no source → other
  E({ type: "credit", amount: 80, date: "2026-12-02", credit_source: "split_return", parent_id: "x" }),
];

test("dailySpendSeries stops at today and the 7-day average looks into last month", () => {
  const rows = dailySpendSeries(entries, "2026-12", "2026-12-03");
  assert.equal(rows.length, 3);
  assert.equal(rows[0].spent, 200);
  assert.equal(rows[2].spent, 50); // reverted excluded
  assert.equal(rows[0].avg7, (700 + 100 + 200) / 7);
  assert.equal(dailySpendSeries(entries, "2026-11", "2026-12-03").length, 30);
  assert.equal(dailySpendSeries(entries, "2027-01", "2026-12-03").length, 0);
});

test("weeklyTotals: n Monday weeks ending with the week of endDay", () => {
  const rows = weeklyTotals(entries, "2026-12-03", 2);
  assert.deepEqual(rows.map((r) => r.start), ["2026-11-23", "2026-11-30"]);
  assert.equal(rows[0].spent, 700);
  assert.equal(rows[1].spent, 350);
  assert.equal(rows[1].credited, 50120); // split return not income
});

test("monthPace compares cumulative spend at the same day", () => {
  const p = monthPace(entries, "2026-12", "2026-12-03");
  assert.equal(p.rows.length, 31);
  assert.equal(p.day, 3);
  assert.equal(p.rows[2].cur, 250);
  assert.equal(p.rows[3].cur, null);
  assert.equal(p.rows[2].prev, 0);
  assert.equal(p.rows[30].prev, null); // November has 30 days
  assert.equal(p.diff, 250);
  const nov = monthPace(entries, "2026-11", "2026-12-03");
  assert.equal(nov.day, 30);
  assert.equal(nov.diff, 1100);
});

test("categoryTrend: one key per bucket per month", () => {
  const rows = categoryTrend(entries, ["Needs", "Fun"], "2026-12", 2);
  assert.deepEqual(rows, [
    { month: "2026-11", Needs: 800, Fun: 300 },
    { month: "2026-12", Needs: 200, Fun: 50 },
  ]);
});

test("weekVsLastWeek pairs each weekday", () => {
  const rows = weekVsLastWeek(entries, "2026-11-30");
  assert.equal(rows.length, 7);
  assert.equal(rows[0].label, "Mon");
  assert.deepEqual(rows.map((r) => r.cur), [100, 200, 0, 50, 0, 0, 0]);
  assert.equal(rows[5].prev, 700); // Sat 28 Nov
});

test("yearMonthlyTrend: future months null, 3-month average", () => {
  const rows = yearMonthlyTrend(entries, "2026", "2026-12-03");
  assert.equal(rows[11].spent, 250);
  assert.equal(rows[11].avg3, (250 + 1100 + 0) / 3);
  const next = yearMonthlyTrend(entries, "2027", "2026-12-03");
  assert.equal(next[0].spent, null);
});

test("income: filterSource, by-source and entries exclude split returns", () => {
  assert.equal(filterSource(entries, []).length, 2);
  assert.equal(filterSource(entries, ["other"]).length, 1);
  assert.deepEqual(incomeBySourceRange(entries, "2026-12-01", "2026-12-31"), { salary: 50000, other: 120 });
  const list = incomeEntriesRange(entries, "2026-12-01", "2026-12-31");
  assert.deepEqual(list.map((e) => e.amount), [120, 50000]);
});
