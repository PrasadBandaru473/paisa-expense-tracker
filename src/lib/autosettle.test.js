import { test } from "node:test";
import assert from "node:assert/strict";
import { autoSettle } from "./autosettle.js";

const parent = (o = {}) => ({ id: "p", status: "active", type: "expense", amount: 1000, date: "2026-07-01", split_state: "open", ...o });
const ret = (amount, o = {}) => ({ id: "r" + amount, status: "active", type: "credit", credit_source: "split_return", parent_id: "p", amount, date: "2026-07-02", ...o });

test("partial repayment stays open", () => {
  const es = [parent(), ret(400)];
  const r = autoSettle(es);
  assert.equal(r.settled.length, 0);
  assert.equal(r.entries[0], es[0]);
});

test("exact repayment settles", () => {
  const es = [parent(), ret(600), ret(400, { id: "r2" })];
  const r = autoSettle(es);
  assert.equal(r.entries[0].split_state, "settled");
  assert.deepEqual(r.settled.map((x) => x.id), ["p"]);
  assert.equal(es[0].split_state, "open");
  assert.equal(r.entries[1], es[1]);
});

test("overpayment settles", () => {
  assert.equal(autoSettle([parent(), ret(1200)]).entries[0].split_state, "settled");
});

test("already settled and untracked items are untouched", () => {
  const es = [parent({ split_state: "settled" }), parent({ id: "q", split_state: undefined }), ret(1000), ret(1000, { id: "r3", parent_id: "q" })];
  const r = autoSettle(es);
  assert.equal(r.settled.length, 0);
  assert.equal(r.entries[0], es[0]);
  assert.equal(r.entries[1], es[1]);
});

test("deleted returns do not count", () => {
  const r = autoSettle([parent(), ret(1000, { status: "deleted" })]);
  assert.equal(r.settled.length, 0);
});
