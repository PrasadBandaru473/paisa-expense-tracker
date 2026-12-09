import { test } from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  monthSpend,
  bucketSpend,
  monthCredits,
  accountOutstanding,
  totalAccountDues,
  isAccountSpend,
  isAccountPayment,
} from "./logic.js";

const E = (over) => ({ id: Math.random().toString(36), status: "active", type: "expense", ...over });

const hdfc = { id: "acc1", name: "HDFC Credit Card", kind: "credit_card", credit_limit: 50000, closed_at: null };
const apl = { id: "acc2", name: "Amazon Pay Later", kind: "pay_later", closed_at: null };

const entries = [
  E({ type: "credit", credit_source: "salary", amount: 100000, date: "2026-07-01" }),
  // cash spend
  E({ bucket: "Needs", amount: 11000, date: "2026-07-02", note: "rent" }),
  // card spends — spending truth, not cash
  E({ bucket: "Extra expenses", amount: 800, date: "2026-07-05", note: "KFC", account_id: "acc1" }),
  E({ bucket: "Needs", amount: 3000, date: "2026-07-04", note: "groceries", account_id: "acc1" }),
  E({ bucket: "Extra expenses", amount: 1500, date: "2026-07-03", note: "amazon order", account_id: "acc2" }),
  // bill payment to HDFC — cash out, no spending stat
  E({ bucket: null, amount: 2000, date: "2026-07-06", account_id: "acc1", note: "HDFC bill payment" }),
];

test("classifiers distinguish spends from bill payments", () => {
  assert.equal(isAccountSpend(entries[2]), true);
  assert.equal(isAccountPayment(entries[5]), true);
  assert.equal(isAccountSpend(entries[5]), false);
  assert.equal(isAccountPayment(entries[1]), false); // cash spend, no account
});

test("cash balance ignores card swipes but includes bill payments", () => {
  // 100000 − 11000 (rent, cash) − 2000 (bill payment) = 87000
  assert.equal(balance(entries), 87000);
});

test("spending stats count swipes at swipe time, never bill payments", () => {
  // 11000 + 800 + 3000 + 1500 = 16300 (the ₹2000 payment NOT added)
  assert.equal(monthSpend(entries, "2026-07"), 16300);
  assert.equal(bucketSpend(entries, "2026-07")["Needs"], 14000);
  assert.equal(monthCredits(entries, "2026-07"), 100000);
});

test("account outstanding = spends − payments", () => {
  assert.equal(accountOutstanding(entries, hdfc), 800 + 3000 - 2000);
  assert.equal(accountOutstanding(entries, apl), 1500);
  assert.equal(totalAccountDues(entries, [hdfc, apl]), 1800 + 1500);
});

test("reverted/deleted account entries drop out everywhere", () => {
  const withDel = entries.map((e) => (e.note === "groceries" ? { ...e, status: "deleted" } : e));
  assert.equal(accountOutstanding(withDel, hdfc), 800 - 2000);
  assert.equal(monthSpend(withDel, "2026-07"), 13300);
  assert.equal(balance(withDel), 87000); // card spend never touched cash anyway
});

test("overpaying an account shows negative outstanding but dues total clamps", () => {
  const overpaid = [...entries, E({ bucket: null, amount: 5000, date: "2026-07-07", account_id: "acc1" })];
  assert.equal(accountOutstanding(overpaid, hdfc), -3200);
  assert.equal(totalAccountDues(overpaid, [hdfc, apl]), 1500); // negative clamped to 0
});

test("nextDueDate + accountAlerts", async () => {
  const { nextDueDate, accountAlerts } = await import("./logic.js");
  assert.equal(nextDueDate(8, "2026-07-05"), "2026-07-08");
  assert.equal(nextDueDate(3, "2026-07-05"), "2026-08-03"); // passed → next month
  assert.equal(nextDueDate(31, "2026-02-10"), "2026-02-28"); // clamped
  const due = { ...hdfc, bill_day: 8 };
  const alerts = accountAlerts(entries, [due, apl], "2026-07-05");
  assert.equal(alerts.length, 1); // hdfc due in 3 days; apl no bill_day/limit
  assert.equal(alerts[0].due.daysLeft, 3);
  // near-limit alert
  const tight = { ...hdfc, bill_day: null, credit_limit: 2000 }; // outstanding 1800 → 90%
  const a2 = accountAlerts(entries, [tight], "2026-07-05");
  assert.equal(a2[0].nearLimit, true);
  assert.equal(a2[0].usagePct, 90);
});

test("spendByMethod groups by cash vs account", async () => {
  const { spendByMethod } = await import("./logic.js");
  const m = spendByMethod(entries, [hdfc, apl], "2026-07");
  assert.equal(m["Cash / UPI"], 11000);
  assert.equal(m["HDFC Credit Card"], 3800);
  assert.equal(m["Amazon Pay Later"], 1500);
});

test("filterMethod keeps expenses by payment method", async () => {
  const { filterMethod } = await import("./logic.js");
  // entries: rent 11000 cash, card spends 3800 acc1, 1500 acc2 (+ bill payment acc1)
  const cash = filterMethod(entries, ["cash"]);
  assert.ok(cash.every((e) => e.type === "expense" && !e.account_id));
  const acc1 = filterMethod(entries, ["acc1"]);
  assert.ok(acc1.every((e) => e.account_id === "acc1"));
  const both = filterMethod(entries, ["cash", "acc1"]);
  assert.ok(both.length === cash.length + acc1.length);
  assert.equal(filterMethod(entries, []).length, entries.length); // empty = everything
});
