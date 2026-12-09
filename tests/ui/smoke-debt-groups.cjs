// UI: liabilities clubbed by who you owe (Home + Position page).
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-debt-groups.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

const M = new Date().toISOString().slice(0, 7);
const entries = [
  { id: "a", status: "active", type: "credit", credit_source: "salary", amount: 100000, date: `${M}-01`, created_at: `${M}-01T09:00:00Z` },
  { id: "p1", status: "active", type: "expense", bucket: "Debt clear", amount: 2000, date: `${M}-02`, debt_id: "d1", created_at: `${M}-02T09:00:00Z` },
];
const debts = [
  { id: "d1", name: "chit one", total_owed: 9500, owed_to: "Sunita", created_at: `${M}-01T00:00:00Z`, closed_at: null },
  { id: "d2", name: "chit two", total_owed: 5000, owed_to: "sunita", created_at: `${M}-01T00:00:00Z`, closed_at: null },
  { id: "d3", name: "bike loan", total_owed: 20000, owed_to: "HDFC Bank", created_at: `${M}-01T00:00:00Z`, closed_at: null },
  { id: "d4", name: "misc", total_owed: 1000, created_at: `${M}-01T00:00:00Z`, closed_at: null },
];
const settings = { buckets: [{ name: "Needs", budget: 0 }, { name: "Debt clear", budget: 0 }], guideHintDismissed: true };

const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="root"></div></body></html>`, {
  runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true,
});
const w = dom.window;
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
w.__autoDialog = true;
w.localStorage.setItem("pt_entries", JSON.stringify(entries));
w.localStorage.setItem("pt_debts", JSON.stringify(debts));
w.localStorage.setItem("pt_settings", JSON.stringify(settings));

let fail = 0;
const check = (c, l) => { console.log((c ? "  ok: " : "  FAIL: ") + l); if (!c) fail++; };
w.eval(bundle);
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const $$ = (sel) => [...w.document.querySelectorAll(sel)];
const text = () => w.document.body.textContent;

setTimeout(() => {
  const t = text();
  check(t.includes("Liabilities"), "liabilities section renders");
  check(t.includes("Sunita"), "group header for Sunita");
  check(t.includes("HDFC Bank"), "group header for HDFC Bank");
  check(t.includes("12,500"), "Sunita total ₹12,500 (7,500 + 5,000)");
  check(t.includes("2 items"), "Sunita group counts 2 items");
  // Position page groups them too
  click($$("button").find((b) => b.textContent.includes("Net position")));
  setTimeout(() => {
    const p = text();
    check(p.includes("Pending debts"), "position page lists debts");
    check(p.includes("Sunita") && p.includes("12,500"), "position page groups by who you owe");
    check(p.includes("33,500"), "total pending debts ₹33,500");
    check(p.includes("Not assigned"), "unnamed debts grouped under Not assigned");
    console.log(fail ? `${fail} FAILURES` : "DEBT-GROUPS TESTS PASSED");
    process.exit(fail ? 1 : 0);
  }, 600);
}, 600);
