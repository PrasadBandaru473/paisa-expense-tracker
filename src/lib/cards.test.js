import { test } from "node:test";
import assert from "node:assert/strict";
import { statementDates, cardStatement, cardStatementHistory, cycleEntries, accountAlerts } from "./logic.js";

const E = (over) => ({ id: Math.random().toString(36), status: "active", type: "expense", ...over });

// statement on the 28th, payment due on the 15th of the next month
const card = { id: "c1", name: "HDFC", kind: "credit_card", statement_day: 28, bill_day: 15, closed_at: null };

const entries = [
  E({ bucket: "Needs", amount: 2000, date: "2026-10-15", account_id: "c1" }),
  E({ bucket: null, amount: 2000, date: "2026-11-10", account_id: "c1" }), // pays Oct statement
  E({ bucket: "Needs", amount: 1000, date: "2026-11-20", account_id: "c1" }),
  E({ bucket: "Needs", amount: 500, date: "2026-11-28", account_id: "c1" }), // statement day = billed
  E({ bucket: "Needs", amount: 300, date: "2026-12-02", account_id: "c1" }), // unbilled
  E({ bucket: "Needs", amount: 9999, date: "2026-11-21", account_id: "c1", status: "reverted" }),
  E({ bucket: "Needs", amount: 700, date: "2026-11-22" }), // cash, not this card
];
const pay = (amount, date) => E({ bucket: null, amount, date, account_id: "c1" });

test("statementDates across month ends", () => {
  assert.equal(statementDates({ bill_day: 15 }, "2026-12-10"), null);
  assert.deepEqual(statementDates(card, "2026-12-10"), {
    statementDate: "2026-11-28",
    prevStatement: "2026-10-28",
    nextStatement: "2026-12-28",
    cycle: { from: "2026-10-29", to: "2026-11-28" },
    dueDate: "2026-12-15",
  });
  // statement today -> due next month
  const d = statementDates(card, "2026-12-28");
  assert.equal(d.statementDate, "2026-12-28");
  assert.equal(d.dueDate, "2027-01-15");
  // statement 31 clamps in February
  const c31 = { statement_day: 31, bill_day: 20 };
  const f = statementDates(c31, "2027-03-05");
  assert.equal(f.statementDate, "2027-02-28");
  assert.equal(f.prevStatement, "2027-01-31");
  assert.equal(f.nextStatement, "2027-03-31");
  assert.deepEqual(f.cycle, { from: "2027-02-01", to: "2027-02-28" });
  assert.equal(f.dueDate, "2027-03-20");
  assert.equal(statementDates(c31, "2028-02-29").statementDate, "2028-02-29");
  // due day after statement day -> same month
  const s5 = statementDates({ statement_day: 5, bill_day: 25 }, "2026-12-10");
  assert.equal(s5.statementDate, "2026-12-05");
  assert.equal(s5.dueDate, "2026-12-25");
  // no bill_day -> no due date
  assert.equal(statementDates({ statement_day: 5 }, "2026-12-10").dueDate, null);
});

test("cardStatement: billed / unbilled split, unpaid", () => {
  const s = cardStatement(entries, card, "2026-12-10");
  assert.equal(s.billed, 1500);
  assert.equal(s.unbilled, 300);
  assert.equal(s.paidSince, 0);
  assert.equal(s.remaining, 1500);
  assert.equal(s.status, "unpaid");
  assert.equal(s.dueDate, "2026-12-15");
  assert.equal(s.daysLeft, 5);
  assert.deepEqual(s.cycle, { from: "2026-10-29", to: "2026-11-28" });
  assert.equal(s.nextStatement, "2026-12-28");
  assert.equal(cardStatement(entries, { bill_day: 15, id: "c1" }, "2026-12-10"), null);
});

test("cardStatement: partial, paid, overdue, none", () => {
  const partial = cardStatement([...entries, pay(600, "2026-12-05")], card, "2026-12-10");
  assert.equal(partial.status, "partial");
  assert.equal(partial.paidSince, 600);
  assert.equal(partial.remaining, 900);

  const paid = cardStatement([...entries, pay(1500, "2026-12-05")], card, "2026-12-10");
  assert.equal(paid.status, "paid");
  assert.equal(paid.remaining, 0);

  const overdue = cardStatement([...entries, pay(600, "2026-12-05")], card, "2026-12-16");
  assert.equal(overdue.status, "overdue");
  assert.equal(overdue.daysLeft, -1);

  assert.equal(cardStatement([], card, "2026-12-10").status, "none");
});

test("cardStatementHistory: newest first, onTime", () => {
  const h = cardStatementHistory([...entries, pay(600, "2026-12-05")], card, "2026-12-16", 3);
  assert.deepEqual(h, [
    { statementDate: "2026-11-28", dueDate: "2026-12-15", billed: 1500, paid: 600, onTime: false },
    { statementDate: "2026-10-28", dueDate: "2026-11-15", billed: 2000, paid: 2000, onTime: true },
    { statementDate: "2026-09-28", dueDate: "2026-10-15", billed: 0, paid: 0, onTime: true },
  ]);
  assert.equal(cardStatementHistory(entries, card, "2026-12-16").length, 6);
});

test("cycleEntries: account entries in range, newest first", () => {
  const list = cycleEntries(entries, card, "2026-10-29", "2026-11-28");
  assert.deepEqual(list.map((e) => e.amount), [500, 1000, 2000]);
});

test("accountAlerts with statement_day", () => {
  const [a] = accountAlerts(entries, [card], "2026-12-10");
  assert.deepEqual(a.due, { dueDate: "2026-12-15", daysLeft: 5, amount: 1500 });
  assert.equal(a.outstanding, 1800);
  assert.equal(a.billed, 1500);
  assert.equal(a.remaining, 1500);
  assert.equal(a.generated, null);

  // statement generated yesterday
  const [g] = accountAlerts(entries, [card], "2026-11-29");
  assert.equal(g.due, null);
  assert.deepEqual(g.generated, { statementDate: "2026-11-28", amount: 1500 });

  // paid in full -> no alert, though unbilled spends remain
  assert.deepEqual(accountAlerts([...entries, pay(1500, "2026-12-05")], [card], "2026-12-10"), []);

  // overdue still alerts
  const [o] = accountAlerts([...entries, pay(600, "2026-12-05")], [card], "2026-12-20");
  assert.deepEqual(o.due, { dueDate: "2026-12-15", daysLeft: -5, amount: 900 });
});

test("accountAlerts without statement_day keeps old behaviour", () => {
  const old = { id: "c1", name: "HDFC", kind: "credit_card", bill_day: 15, closed_at: null };
  const [a] = accountAlerts(entries, [old], "2026-12-10");
  assert.deepEqual(a, { account: old, outstanding: 1800, due: { dueDate: "2026-12-15", daysLeft: 5 }, nearLimit: false, usagePct: null });
});
