import { test } from "node:test";
import assert from "node:assert/strict";
import { anomalyCallouts, detectRecurring, searchEntries, searchStats } from "./logic.js";

const E = (over) => ({ id: Math.random().toString(36), status: "active", type: "expense", ...over });

test("anomalyCallouts flags categories running hot vs prior 3 months", () => {
  const entries = [
    // prior 3 months: ~₹30/day on food (2700 over ~90 days)
    E({ bucket: "Extra expenses", amount: 900, date: "2026-04-15" }),
    E({ bucket: "Extra expenses", amount: 900, date: "2026-05-15" }),
    E({ bucket: "Extra expenses", amount: 900, date: "2026-06-15" }),
    // this month (today 10th): ₹3000 in 10 days = ₹300/day ≈ 10× the pace
    E({ bucket: "Extra expenses", amount: 3000, date: "2026-07-06" }),
    // Needs is normal
    E({ bucket: "Needs", amount: 11000, date: "2026-07-02" }),
    E({ bucket: "Needs", amount: 11000, date: "2026-06-02" }),
    E({ bucket: "Needs", amount: 11000, date: "2026-05-02" }),
    E({ bucket: "Needs", amount: 11000, date: "2026-04-02" }),
  ];
  const a = anomalyCallouts(entries, "2026-07-10");
  assert.equal(a.length, 1); // rent NOT flagged — same as a usual month
  assert.equal(a[0].bucket, "Extra expenses");
  assert.ok(a[0].ratio > 3); // 3000 vs usual 900/month
});

test("detectRecurring finds consecutive same-note similar-amount expenses", () => {
  const entries = [
    E({ bucket: "Needs", amount: 11000, date: "2026-05-01", note: "rent" }),
    E({ bucket: "Needs", amount: 11000, date: "2026-06-02", note: "rent" }),
    E({ bucket: "Needs", amount: 11000, date: "2026-07-01", note: "rent" }),
    E({ bucket: "Extra expenses", amount: 500, date: "2026-06-10", note: "random" }), // once
    E({ bucket: "Savings", amount: 27200, date: "2026-06-05", note: "ramesh chit" }),
    E({ bucket: "Savings", amount: 27200, date: "2026-07-05", note: "ramesh chit" }),
  ];
  const sugg = detectRecurring(entries, [], {});
  assert.equal(sugg.length, 2);
  assert.equal(sugg[0].note, "ramesh chit"); // sorted by amount
  assert.equal(sugg[1].note, "rent");
  assert.equal(sugg[1].amount, 11000);
  assert.equal(sugg[1].months, 3);
  // already templated / dismissed → suppressed
  assert.equal(detectRecurring(entries, [{ note: "rent" }], {}).length, 1);
  assert.equal(detectRecurring(entries, [], { "ramesh chit": true }).length, 1);
});

test("searchEntries matches text or exact amount; searchStats aggregates netted", () => {
  const entries = [
    E({ bucket: "Extra expenses", amount: 800, date: "2026-06-10", note: "KFC" }),
    E({ id: "p1", bucket: "Extra expenses", amount: 2000, date: "2026-07-04", note: "kfc party", split_state: "open" }),
    E({ id: "r1", type: "credit", credit_source: "split_return", parent_id: "p1", amount: 500, date: "2026-07-05" }),
    E({ bucket: "Needs", amount: 11000, date: "2026-07-02", note: "rent" }),
    E({ bucket: "Needs", amount: 999, date: "2026-07-03", note: "deleted kfc", status: "deleted" }),
  ];
  const hits = searchEntries(entries, "kfc");
  assert.equal(hits.length, 2); // deleted excluded
  const st = searchStats(entries, hits);
  assert.equal(st.expenseCount, 2);
  assert.equal(st.total, 800 + 1500); // split parent netted by its return
  assert.equal(st.byMonth.length, 2);
  assert.equal(st.byBucket[0][0], "Extra expenses");
  // amount search
  assert.equal(searchEntries(entries, "11000").length, 1);
  assert.equal(searchEntries(entries, "11,000").length, 1);
});
