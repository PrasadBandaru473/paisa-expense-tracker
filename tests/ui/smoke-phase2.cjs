// UI smoke test: accounts Phase 2 — due banner, limit alert, @token, method donut.
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-phase2.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

// bill due 3 days from "today", whatever today is (clamped away from month-end)
const _t = new Date();
const BILL_DAY = _t.getDate() <= 25 ? _t.getDate() + 3 : 2; // >25 → next month's 2nd (still soon-ish but skip)
const DUE_SOON = _t.getDate() <= 25; // only assert the banner when the +3 trick works
const accounts = [
  { id: "acc1", name: "HDFC Card", kind: "credit_card", credit_limit: 5000, bill_day: BILL_DAY, created_at: "2026-07-01T00:00:00Z", closed_at: null },
  { id: "acc2", name: "Amazon Pay Later", kind: "pay_later", credit_limit: null, bill_day: null, created_at: "2026-07-01T00:00:00Z", closed_at: null },
];
const entries = [
  { id: "a", status: "active", type: "credit", credit_source: "salary", amount: 100000, date: "2026-07-01", created_at: "2026-07-01T09:00:00Z" },
  { id: "b", status: "active", type: "expense", bucket: "Needs", amount: 11000, date: "2026-07-02", note: "rent", created_at: "2026-07-02T09:00:00Z" },
  // 4500 on HDFC = 90% of limit AND bill due soon
  { id: "c", status: "active", type: "expense", bucket: "Extra expenses", amount: 4500, date: "2026-07-03", note: "shopping", account_id: "acc1", created_at: "2026-07-03T09:00:00Z" },
];

const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="root"></div></body></html>`, {
  runScripts: "outside-only",
  url: "https://localhost/",
  pretendToBeVisual: true,
});
const w = dom.window;
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
w.confirm = () => true;
w.__autoDialog = true; // in-app dialogs resolve as confirmed
w.alert = (m) => console.log("ALERT:", m);
w.localStorage.setItem("pt_entries", JSON.stringify(entries));
w.localStorage.setItem("pt_accounts", JSON.stringify(accounts));

let fail = 0;
const check = (c, l) => { console.log((c ? "  ok: " : "  FAIL: ") + l); if (!c) fail++; };
w.eval(bundle);
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const $$ = (sel) => [...w.document.querySelectorAll(sel)];
const text = () => w.document.body.textContent;
function setInput(el, value) {
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, "value").set.call(el, value);
  el.dispatchEvent(new w.Event("input", { bubbles: true }));
}

setTimeout(() => {
  // 1. banner: due bill + limit warning
  if (DUE_SOON) check(text().includes("due in 3 days"), "due banner shows 'due in 3 days'");
  check(text().includes("90% of limit"), "limit warning shows 90%");
  // 2. quick add with @token
  const qa = $$("input").find((i) => i.placeholder.includes("Quick add"));
  setInput(qa, "300 chai @hd");
  setTimeout(() => {
    const chip = $$("button").find((b) => b.textContent === "@HDFC Card");
    check(!!chip, "@ chip suggests HDFC Card");
    click(chip);
    setTimeout(() => {
      check(qa.value === "300 chai @HDFC Card", "chip completes the token");
      check(text().includes("via HDFC Card"), "preview shows via account");
      click($$("button").find((b) => b.textContent.trim() === "Add"));
      setTimeout(() => {
        const stored = JSON.parse(w.localStorage.getItem("pt_entries"));
        const chai = stored.find((e) => e.note === "chai");
        check(chai && chai.account_id === "acc1", "quick-add saved with account_id");
        check(text().includes("89,000"), "cash unchanged by @account quick add");
        // 3. banner Record bill clears dues
        click($$("button").find((b) => b.textContent.trim() === "Record bill" && b.className.includes("chip-primary")));
        setTimeout(() => {
          check(!text().includes("due in 3 days"), "due banner gone after paying");
          if (DUE_SOON) check(text().includes("84,200"), "cash −₹4,800 after banner payment");
          // 4. spend by payment method insight
          click($$("nav button").find((b) => b.title.includes("Insights")));
          setTimeout(() => {
            check(text().includes("Spend by payment method"), "method donut card renders");
            check(text().includes("Cash / UPI") && text().includes("HDFC Card"), "methods listed in legend");
            // 5. method filter chips: HDFC only → 4,500 shopping + 300 chai = ₹4,800
            const hdfcChip = $$("button").find((b) => b.className.includes("chip-filter") && b.textContent.trim() === "HDFC Card");
            check(!!hdfcChip, "method chip for HDFC renders");
            click(hdfcChip);
            setTimeout(() => {
              check($$("button").find((b) => b.className.includes("chip-filter") && b.textContent.trim() === "HDFC Card").className.includes("chip-filter-on"), "method chip activates");
              check(text().includes("4,800"), "method-filtered spend ₹4,800");
              console.log(fail ? `${fail} FAILURES` : "PHASE2 TESTS PASSED");
              process.exit(fail ? 1 : 0);
            }, 400);
          }, 400);
        }, 450);
      }, 450);
    }, 200);
  }, 250);
}, 500);
