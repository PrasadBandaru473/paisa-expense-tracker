import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNote, parseAmountTerms, parseQuickLine, guessBucket, matchBucket } from "./parse.js";
import { DEFAULT_BUCKETS } from "./logic.js";

const NOTE = `Month July
Total credit - 1,00,000
Current - 32,400
Needs - 11,000
Savings - 27,200 +
Unnecessary expenses -
Debt clear - 4,000 (vikram) + 6500 (amazon pay) +
Sent out - 10,000 (Meera) + 1,000 (Ravi)`;

test("parses Prasad's full July note", () => {
  const { month, items, skipped } = parseNote(NOTE, DEFAULT_BUCKETS, "2026-06");
  assert.equal(month, "2026-07");

  const credits = items.filter((i) => i.type === "credit");
  assert.equal(credits.length, 1);
  assert.equal(credits[0].amount, 100000);

  const expenses = items.filter((i) => i.type === "expense");
  assert.equal(expenses.length, 6);
  assert.deepEqual(
    expenses.map((e) => e.amount),
    [11000, 27200, 4000, 6500, 10000, 1000]
  );
  assert.equal(expenses[2].note, "vikram");
  assert.equal(expenses[4].note, "Meera");
  assert.equal(expenses[0].bucket, "Needs");
  assert.equal(expenses[1].bucket, "Savings");

  // "Current" line and empty "Unnecessary expenses" line are skipped with reasons
  assert.equal(skipped.length, 2);
  assert.ok(skipped.some((s) => /auto-calculated/.test(s.reason)));
  assert.ok(skipped.some((s) => /no amounts/.test(s.reason)));
});

test("arrow-style lines (→) also work", () => {
  const { items } = parseNote("Extra expenses → 800 (KFC) + 520 (rajanna hotel)", DEFAULT_BUCKETS, "2026-07");
  assert.equal(items.length, 2);
  assert.equal(items[0].bucket, "Expenses"); // "Extra expenses" in old notes maps to the renamed bucket
  assert.equal(items[1].note, "rajanna hotel");
});

test("unknown bucket is kept and flagged new", () => {
  const { items } = parseNote("Gadgets - 500 (chai)", DEFAULT_BUCKETS, "2026-07");
  assert.equal(items[0].isNewBucket, true);
  assert.equal(items[0].bucket, "Gadgets");
});

test("settle lines are skipped with debt hint", () => {
  const { skipped } = parseNote("Need to settle - sunita chit 9500", DEFAULT_BUCKETS, "2026-07");
  assert.ok(/debt/i.test(skipped[0].reason));
});

test("amount terms with and without parens", () => {
  assert.deepEqual(parseAmountTerms("11,000 rent + 2,800 (sitara)"), [
    { amount: 11000, note: "rent" },
    { amount: 2800, note: "sitara" },
  ]);
});

test("matchBucket is forgiving about case and partials", () => {
  assert.equal(matchBucket("expen", DEFAULT_BUCKETS), "Expenses");
  assert.equal(matchBucket("extra expenses", DEFAULT_BUCKETS), "Expenses");
  assert.equal(matchBucket("NEEDS", DEFAULT_BUCKETS), "Needs");
  assert.equal(matchBucket("mystery", DEFAULT_BUCKETS), null);
});

test("quick line parsing", () => {
  assert.deepEqual(parseQuickLine("800 kfc"), { amount: 800, note: "kfc", sub_tag: null, account: null });
  assert.deepEqual(parseQuickLine("1,700 lulu mall"), { amount: 1700, note: "lulu mall", sub_tag: null, account: null });
  assert.deepEqual(parseQuickLine("500"), { amount: 500, note: null, sub_tag: null, account: null });
  assert.deepEqual(parseQuickLine("800 kfc @hdfc"), { amount: 800, note: "kfc", sub_tag: null, account: "hdfc" });
  assert.deepEqual(parseQuickLine("800 kfc @hdfc #trip"), { amount: 800, note: "kfc", sub_tag: "trip", account: "hdfc" });
  assert.deepEqual(parseQuickLine("800 kfc #trip @hdfc"), { amount: 800, note: "kfc", sub_tag: "trip", account: "hdfc" });
  assert.equal(parseQuickLine("kfc 800"), null);
});

test("guessBucket learns from history, falls back to extra-ish bucket", () => {
  const history = [
    { status: "active", type: "expense", bucket: "Sent out", note: "Meera", created_at: "2026-06-01" },
  ];
  assert.equal(guessBucket(history, "meera", DEFAULT_BUCKETS), "Sent out");
  assert.equal(guessBucket(history, "new thing", DEFAULT_BUCKETS), "Expenses");
});

test("prettyNote cleans casing and whitespace without rewording", async () => {
  const { prettyNote } = await import("./format.js");
  assert.equal(prettyNote("kfc"), "KFC"); // vowel-less short word reads as acronym
  assert.equal(prettyNote("lulu  mall"), "Lulu Mall"); // title case + collapsed spaces
  assert.equal(prettyNote("iphone emi"), "Iphone EMI"); // known finance acronyms upper
  assert.equal(prettyNote("iPhone case"), "iPhone Case"); // typed casing respected
  assert.equal(prettyNote("  meera gpay "), "Meera GPAY");
  assert.equal(prettyNote(null), null); // empty passes through
});
