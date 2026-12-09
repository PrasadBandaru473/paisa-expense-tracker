import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDaysStr,
  weekStart,
  rangeTotals,
  bucketSpendRange,
  weekDailySeries,
  weekdaySpend,
  monthStats,
  entriesOnDay,
} from "./logic.js";

const E = (over) => ({ id: Math.random().toString(36), status: "active", type: "expense", ...over });

const entries = [
  E({ type: "credit", credit_source: "salary", amount: 100000, date: "2026-07-01" }),
  E({ bucket: "Needs", amount: 11000, date: "2026-07-02", note: "rent" }),
  E({ bucket: "Extra expenses", amount: 800, date: "2026-07-05", note: "KFC" }),
  E({ bucket: "Extra expenses", amount: 1700, date: "2026-07-05", note: "lulu mall" }),
  E({ bucket: "Sent out", amount: 1000, date: "2026-07-06", note: "Ravi" }),
  E({ bucket: "Needs", amount: 500, date: "2026-06-30", note: "prev month" }),
  E({ bucket: "Needs", amount: 999, date: "2026-07-03", status: "deleted" }), // excluded
];

test("addDaysStr crosses month boundaries", () => {
  assert.equal(addDaysStr("2026-06-30", 1), "2026-07-01");
  assert.equal(addDaysStr("2026-07-01", -1), "2026-06-30");
});

test("weekStart is Monday", () => {
  assert.equal(weekStart("2026-07-05"), "2026-06-29"); // Sun 5 Jul → Mon 29 Jun
  assert.equal(weekStart("2026-07-06"), "2026-07-06"); // Mon stays
});

test("rangeTotals sums active only within range", () => {
  const t = rangeTotals(entries, "2026-07-01", "2026-07-05");
  assert.equal(t.spent, 13500);
  assert.equal(t.credited, 100000);
  assert.equal(t.net, 86500);
});

test("bucketSpendRange for a single day", () => {
  const m = bucketSpendRange(entries, "2026-07-05", "2026-07-05");
  assert.deepEqual(m, { "Extra expenses": 2500 });
});

test("weekDailySeries returns 7 labeled days", () => {
  const s = weekDailySeries(entries, "2026-06-29");
  assert.equal(s.length, 7);
  assert.equal(s[0].date, "2026-06-29");
  assert.equal(s[1].spent, 500); // Tue 30 Jun
  assert.equal(s[6].spent, 2500); // Sun 5 Jul
});

test("weekdaySpend maps to Mon..Sun", () => {
  const w = weekdaySpend(entries, "2026-07");
  assert.equal(w[3].label, "Thu");
  assert.equal(w[3].spent, 11000); // 2 Jul 2026 is a Thursday
  assert.equal(w[6].spent, 2500); // Sunday 5 Jul
});

test("monthStats: avg, highest day, no-spend days, projection", () => {
  const st = monthStats(entries, "2026-07", "2026-07-05");
  assert.equal(st.elapsed, 5);
  assert.equal(Math.round(st.dailyAvg), Math.round(14500 / 5));
  assert.equal(st.highestDay.date, "2026-07-02");
  assert.equal(st.highestDay.amount, 11000);
  assert.equal(st.noSpendDays, 3); // 1,3,4 July
  assert.equal(Math.round(st.projected), Math.round((14500 / 5) * 31));
  // past month: no projection, full-month average
  const past = monthStats(entries, "2026-06", "2026-07-05");
  assert.equal(past.projected, null);
  assert.equal(past.elapsed, 30);
});

test("weekendSplit separates Sat/Sun from weekdays (elapsed-aware)", async () => {
  const { weekendSplit } = await import("./logic.js");
  // July 2026: 4th=Sat, 5th=Sun. Today = 5th → elapsed 5 days (2 weekend, 3 weekday)
  const s = weekendSplit(entries, "2026-07", "2026-07-05");
  assert.equal(s.weekendDays, 2);
  assert.equal(s.weekdayDays, 3);
  assert.equal(s.weekendSpent, 2500); // KFC + lulu on Sunday 5th
  assert.equal(s.weekdaySpent, 11000); // rent on Thursday 2nd
  assert.equal(s.weekendAvg, 1250);
  assert.equal(s.weekendPct, Math.round((2500 / 13500) * 100));
});

test("spendByDate builds calendar marker map", async () => {
  const { spendByDate } = await import("./logic.js");
  const m = spendByDate(entries);
  assert.equal(m["2026-07-05"], 2500);
  assert.equal(m["2026-07-02"], 11000);
  assert.equal(m["2026-07-03"], undefined); // deleted entry excluded
});

test("entriesOnDay returns that day's active transactions", () => {
  assert.equal(entriesOnDay(entries, "2026-07-05").length, 2);
  assert.equal(entriesOnDay(entries, "2026-07-03").length, 0); // deleted excluded
});

test("consumptionEntries excludes savings/debt/sent-out from projections", async () => {
  const { consumptionEntries, monthStats } = await import("./logic.js");
  const mix = [
    E({ bucket: "Needs", amount: 11000, date: "2026-07-02" }),
    E({ bucket: "Extra expenses", amount: 800, date: "2026-07-05" }),
    E({ bucket: "Savings", amount: 27200, date: "2026-07-01" }),
    E({ bucket: "Debt clear", amount: 6500, date: "2026-07-03" }),
    E({ bucket: "Sent out", amount: 10000, date: "2026-07-03" }),
    E({ type: "credit", credit_source: "salary", amount: 100000, date: "2026-07-01" }),
  ];
  const c = consumptionEntries(mix);
  assert.equal(c.filter((e) => e.type === "expense").length, 2); // Needs + Extra only
  assert.ok(c.some((e) => e.type === "credit")); // credits untouched
  const st = monthStats(c, "2026-07", "2026-07-05");
  assert.equal(Math.round(st.projected), Math.round((11800 / 5) * 31));
});

test("filterBucket accepts a single name or an array (multi-select)", async () => {
  const { filterBucket } = await import("./logic.js");
  const single = filterBucket(entries, "Needs");
  assert.ok(single.every((e) => e.bucket === "Needs"));
  // array: Needs + Extra expenses together
  const multi = filterBucket(entries, ["Needs", "Extra expenses"]);
  assert.ok(multi.every((e) => e.type === "expense" && ["Needs", "Extra expenses"].includes(e.bucket)));
  assert.ok(multi.length > single.length);
  // empty array = everything (credits included)
  assert.equal(filterBucket(entries, []).length, entries.length);
  assert.equal(filterBucket(entries, "").length, entries.length);
});

test("filters keep split returns with their parent so netting survives filtering", async () => {
  const { filterBucket, filterMethod, rangeTotals } = await import("./logic.js");
  const es = [
    E({ id: "p1", bucket: "Needs", amount: 2000, date: "2026-07-10", split_state: "open", account_id: "acc1" }),
    E({ id: "r1", type: "credit", credit_source: "split_return", parent_id: "p1", amount: 1500, date: "2026-07-11" }),
    E({ id: "x1", bucket: "Savings", amount: 500, date: "2026-07-10" }),
  ];
  // category filter: Needs total must be net (2000 − 1500 = 500), not gross
  const byBucket = rangeTotals(filterBucket(es, ["Needs"]), "2026-07-01", "2026-07-31");
  assert.equal(byBucket.spent, 500);
  assert.equal(byBucket.credited, 0); // the return is netting, never income
  // method filter: same story via the card
  const byMethod = rangeTotals(filterMethod(es, ["acc1"]), "2026-07-01", "2026-07-31");
  assert.equal(byMethod.spent, 500);
  // no filter: still net
  assert.equal(rangeTotals(es, "2026-07-01", "2026-07-31").spent, 1000);
});
