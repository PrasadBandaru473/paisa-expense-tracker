import { test } from "node:test";
import assert from "node:assert/strict";
import { tagsSummary, tagStats, tagsStats, labelChips } from "./logic.js";

const es = [
  { id: "a1", status: "active", type: "expense", bucket: "Wants", amount: 1000, date: "2026-07-01", sub_tag: "goa" },
  { id: "a2", status: "active", type: "expense", bucket: "Needs", amount: 500, date: "2026-07-02", sub_tag: "goa", split_state: "open" },
  { id: "r1", status: "active", type: "credit", credit_source: "split_return", parent_id: "a2", amount: 200, date: "2026-07-03" },
  { id: "b1", status: "active", type: "expense", bucket: "Wants", amount: 3000, date: "2026-07-02", sub_tag: "wedding" },
  { id: "b2", status: "active", type: "expense", bucket: "Wants", amount: 700, date: "2026-08-05", sub_tag: "wedding", split_state: "open" },
  { id: "c1", status: "active", type: "expense", bucket: "Needs", amount: 50, date: "2026-09-01", sub_tag: "office" },
  { id: "x1", status: "deleted", type: "expense", bucket: "Needs", amount: 999, date: "2026-07-01", sub_tag: "goa" },
];

test("tagsStats with one label matches tagStats", () => {
  const one = tagsStats(es, ["goa"]);
  const st = tagStats(es, "goa");
  for (const k of ["spent", "days", "from", "to", "toCollect"]) assert.equal(one[k], st[k]);
  assert.deepEqual(one.byBucket, st.byBucket);
  assert.deepEqual(one.perDay, st.perDay);
  assert.deepEqual(one.breakdown, [{ tag: "goa", spent: 1300, share: 1 }]);
});

test("tagsStats covers the union of several labels", () => {
  const st = tagsStats(es, ["goa", "wedding"]);
  assert.equal(st.spent, 1000 + 300 + 3000 + 700); // goa split netted by the 200 return
  assert.equal(st.days, 3); // 07-01, 07-02 (shared), 08-05
  assert.equal(st.from, "2026-07-01");
  assert.equal(st.to, "2026-08-05");
  assert.deepEqual(st.perDay, [
    { date: "2026-07-01", spent: 1000 },
    { date: "2026-07-02", spent: 3300 },
    { date: "2026-08-05", spent: 700 },
  ]);
  assert.deepEqual(st.byBucket, { Wants: 4700, Needs: 300 });
  assert.deepEqual(st.splits.map((s) => s.entry.id), ["b2", "a2"]);
  assert.equal(st.toCollect, 300 + 700);
  assert.deepEqual(st.breakdown.map((b) => [b.tag, b.spent]), [["goa", 1300], ["wedding", 3700]]);
  assert.equal(st.breakdown[0].share + st.breakdown[1].share, 1);
});

test("tagsStats with no labels is empty", () => {
  const st = tagsStats(es, []);
  assert.equal(st.spent, 0);
  assert.equal(st.days, 0);
  assert.equal(st.from, null);
  assert.deepEqual(st.breakdown, []);
});

test("labelChips puts pinned first, then most recent, up to n", () => {
  const sum = tagsSummary(es); // office, wedding, goa by latest date
  assert.deepEqual(labelChips(sum, []), ["office", "wedding", "goa"]);
  assert.deepEqual(labelChips(sum, ["goa"]), ["goa", "office", "wedding"]);
  assert.deepEqual(labelChips(sum, ["goa", "gone"], 2), ["goa", "office"]); // unknown pin dropped
  assert.deepEqual(labelChips(sum, ["goa", "wedding"], 1), ["goa", "wedding"]); // pins always shown
});
