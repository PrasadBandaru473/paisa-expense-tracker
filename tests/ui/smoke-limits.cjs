// UI: spend limits — Home card/banner, and the confirm dialog when a new
// expense would cross a limit (no __autoDialog: the real dialog must appear).
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-limits.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

const M = new Date().toISOString().slice(0, 7);
const entries = [
  { id: "a", status: "active", type: "credit", credit_source: "salary", amount: 100000, date: `${M}-01`, created_at: `${M}-01T09:00:00Z` },
  { id: "b", status: "active", type: "expense", bucket: "Needs", amount: 9000, date: `${M}-02`, note: "rent", created_at: `${M}-02T09:00:00Z` },
  // savings must NOT count against the monthly cap
  { id: "c", status: "active", type: "expense", bucket: "Savings", amount: 20000, date: `${M}-03`, note: "rd", created_at: `${M}-03T09:00:00Z` },
];
const settings = {
  buckets: [
    { name: "Needs", budget: 10000 },
    { name: "Savings", budget: 0 },
    { name: "Debt clear", budget: 0 },
    { name: "Lent out", budget: 0 },
    { name: "Sent out", budget: 0 },
    { name: "Expenses", budget: 0 },
  ],
  monthlyLimit: 15000,
  guideHintDismissed: true,
};

const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="root"></div></body></html>`, {
  runScripts: "outside-only",
  url: "https://localhost/",
  pretendToBeVisual: true,
});
const w = dom.window;
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
w.confirm = () => { throw new Error("browser confirm must not be used"); };
w.localStorage.setItem("pt_entries", JSON.stringify(entries));
w.localStorage.setItem("pt_settings", JSON.stringify(settings));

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
  // 1. Home limits card: Needs at 90% (near), month at 9,000/15,000
  const t = text();
  check(t.includes("Spend limits"), "limits card renders on Home");
  check(t.includes("Getting close"), "near-limit banner shows at 90%");
  check(/9,000\s*\/\s*₹?10,000|9,000.*10,000/.test(t), "category row shows 9,000 of 10,000");
  check(t.includes("15,000"), "monthly limit row present");
  check(!/29,000\s*\/\s*₹15,000/.test(t), "savings excluded from the monthly limit row");

  // 2. quick add ₹7,000 → crosses the monthly limit → dialog
  const qa = $$("input").find((i) => i.placeholder && i.placeholder.includes("Quick add"));
  setInput(qa, "7000 shopping");
  setTimeout(() => {
    click($$("button").find((b) => b.textContent.trim() === "Add"));
    setTimeout(() => {
      const dlg = w.document.querySelector("[role=dialog]");
      check(!!dlg, "limit confirmation dialog appears");
      check(text().includes("Limit warning"), "dialog titled Limit warning");
      check(text().includes("16,000") && text().includes("15,000"), "dialog states the projected total vs limit");
      // cancel: nothing saved
      click([...dlg.querySelectorAll("button")].find((b) => b.textContent.trim() === "Cancel"));
      setTimeout(() => {
        check(JSON.parse(w.localStorage.getItem("pt_entries")).length === 3, "cancel does not save the expense");
        // do it again and confirm
        click($$("button").find((b) => b.textContent.trim() === "Add"));
        setTimeout(() => {
          const d2 = w.document.querySelector("[role=dialog]");
          check(!!d2, "dialog appears again");
          click([...d2.querySelectorAll("button")].find((b) => b.textContent.includes("Save anyway")));
          setTimeout(() => {
            const stored = JSON.parse(w.localStorage.getItem("pt_entries"));
            check(stored.length === 4, "save anyway records the expense");
            check(text().includes("Limit crossed"), "over-limit banner replaces the near banner");
            console.log(fail ? `${fail} FAILURES` : "LIMITS TESTS PASSED");
            process.exit(fail ? 1 : 0);
          }, 500);
        }, 350);
      }, 350);
    }, 400);
  }, 250);
}, 600);
