import { test } from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  monthSpend,
  monthCredits,
  bucketSpend,
  openSplits,
  totalToCollect,
  proposeDistribution,
  splitReturnsOf,
  statEntries,
} from "./logic.js";

const E = (over) => ({ id: Math.random().toString(36), status: "active", type: "expense", ...over });

// ₹2,000 group dinner (split), got back 2×₹500; plus a normal ₹800 expense and salary
const parent = E({ id: "p1", bucket: "Extra expenses", amount: 2000, date: "2026-07-04", note: "group dinner", split_state: "open" });
const entries = [
  E({ type: "credit", credit_source: "salary", amount: 100000, date: "2026-07-01" }),
  parent,
  E({ id: "r1", type: "credit", credit_source: "split_return", parent_id: "p1", amount: 500, date: "2026-07-05" }),
  E({ id: "r2", type: "credit", credit_source: "split_return", parent_id: "p1", amount: 500, date: "2026-07-06" }),
  E({ bucket: "Needs", amount: 800, date: "2026-07-04", note: "normal" }),
];

test("balance stays cash-true: −2000 out, +1000 back", () => {
  assert.equal(balance(entries), 100000 - 2000 - 800 + 1000);
});

test("spending stats net the split parent down", () => {
  assert.equal(monthSpend(entries, "2026-07"), 1000 + 800); // dinner cost so far 1000
  assert.equal(bucketSpend(entries, "2026-07")["Extra expenses"], 1000);
});

test("split returns never count as income", () => {
  assert.equal(monthCredits(entries, "2026-07"), 100000);
});

test("openSplits reports received and cost-so-far", () => {
  const s = openSplits(entries);
  assert.equal(s.length, 1);
  assert.equal(s[0].received, 1000);
  assert.equal(s[0].myCostSoFar, 1000);
  assert.equal(totalToCollect(entries), 1000);
});

test("settled splits leave the to-collect list but stay netted in stats", () => {
  const settled = entries.map((e) => (e.id === "p1" ? { ...e, split_state: "settled" } : e));
  assert.equal(openSplits(settled).length, 0);
  assert.equal(monthSpend(settled, "2026-07"), 1800);
});

test("statEntries removes returns and caps parent at zero", () => {
  const over = [...entries, E({ id: "r3", type: "credit", credit_source: "split_return", parent_id: "p1", amount: 5000, date: "2026-07-07" })];
  const parentStat = statEntries(over).find((e) => e.id === "p1");
  assert.equal(parentStat.amount, 0); // never negative spend
});

test("proposeDistribution allocates proportionally and caps at outstanding", () => {
  const splits = [
    { myCostSoFar: 1500 },
    { myCostSoFar: 500 },
  ];
  assert.deepEqual(proposeDistribution(splits, 1000), [750, 250]);
  assert.deepEqual(proposeDistribution(splits, 4000), [1500, 500]); // capped
  const odd = proposeDistribution(splits, 999);
  assert.equal(odd[0] + odd[1], 999); // rounding leftover handed out
});

test("splitReturnsOf lists a parent's returns newest first", () => {
  const rs = splitReturnsOf(entries, "p1");
  assert.equal(rs.length, 2);
  assert.equal(rs[0].date, "2026-07-06");
});

test("tagStats aggregates a trip across dates (netted, with to-collect)", async () => {
  const { tagStats, tagsSummary } = await import("./logic.js");
  const trip = [
    E({ id: "t1", bucket: "Extra expenses", amount: 8000, date: "2026-07-10", note: "hotel", sub_tag: "kerala trip", split_state: "open" }),
    E({ id: "t2", bucket: "Extra expenses", amount: 6000, date: "2026-07-11", note: "food day2", sub_tag: "kerala trip", split_state: "open" }),
    E({ id: "t3", bucket: "Needs", amount: 6000, date: "2026-07-12", note: "cab", sub_tag: "kerala trip" }),
    E({ id: "rr", type: "credit", credit_source: "split_return", parent_id: "t1", amount: 3000, date: "2026-07-13" }),
    E({ bucket: "Needs", amount: 500, date: "2026-07-10", note: "untagged" }),
  ];
  const st = tagStats(trip, "kerala trip");
  assert.equal(st.spent, 17000); // 20000 − 3000 return
  assert.equal(st.days, 3);
  assert.equal(st.from, "2026-07-10");
  assert.equal(st.to, "2026-07-12");
  assert.equal(st.toCollect, 5000 + 6000); // t1 has 5000 left, t2 all 6000
  assert.equal(st.byBucket["Needs"], 6000);
  assert.equal(st.perDay.length, 3);
  assert.equal(tagsSummary(trip)[0].tag, "kerala trip");
});

test("parseQuickLine extracts #tag", async () => {
  const { parseQuickLine } = await import("./parse.js");
  assert.deepEqual(parseQuickLine("800 lunch #kerala trip"), { amount: 800, note: "lunch", sub_tag: "kerala trip", account: null });
  assert.deepEqual(parseQuickLine("500 #trip"), { amount: 500, note: null, sub_tag: "trip", account: null });
  assert.deepEqual(parseQuickLine("300 chai"), { amount: 300, note: "chai", sub_tag: null, account: null });
});

test("settled splits net in analytics too (paid 2800, back 2400 → 400)", async () => {
  const { statEntries, monthSpend, rangeTotals } = await import("./logic.js");
  const es = [
    { id: "p", status: "active", type: "expense", bucket: "Needs", amount: 2800, date: "2026-07-04", split_state: "settled" },
    { id: "r1", status: "active", type: "credit", credit_source: "split_return", parent_id: "p", amount: 900, date: "2026-07-04" },
    { id: "r2", status: "active", type: "credit", credit_source: "split_return", parent_id: "p", amount: 500, date: "2026-07-04" },
    { id: "r3", status: "active", type: "credit", credit_source: "split_return", parent_id: "p", amount: 1000, date: "2026-07-04" },
  ];
  const stat = statEntries(es);
  assert.equal(stat.length, 1); // the three returns never appear as income
  assert.equal(stat[0].amount, 400); // 2800 − 2400
  assert.equal(monthSpend(es, "2026-07"), 400);
  const t = rangeTotals(es, "2026-07-01", "2026-07-31");
  assert.equal(t.spent, 400);
  assert.equal(t.credited, 0);
});
