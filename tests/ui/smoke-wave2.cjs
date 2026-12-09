// UI smoke: Wave 2 — savings goals, EMIs + dues page + banner, net worth chart.
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-wave2.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

const t = new Date();
const M0 = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0");
const DUE_DAY = t.getDate() <= 25 ? t.getDate() + 2 : 2;
const DUE_SOON = t.getDate() <= 25;
let n = 0;
const E = (over) => ({ id: "e" + n++, status: "active", type: "expense", created_at: "2026-01-01T09:00:00Z", ...over });
const entries = [
  E({ type: "credit", credit_source: "salary", amount: 100000, date: M0 + "-01" }),
  E({ bucket: "Savings", amount: 27200, date: M0 + "-05", note: "ramesh chit" }),
];
const emis = [
  { id: "emi1", name: "iPhone EMI", total: 24000, monthly: 2000, due_day: DUE_DAY, bucket: "Needs", created_at: "2026-01-01T00:00:00Z", closed_at: null },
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
w.localStorage.setItem("pt_emis", JSON.stringify(emis));
w.localStorage.setItem("pt_settings", JSON.stringify({
  buckets: [{ name: "Needs", budget: 0 }, { name: "Savings", budget: 0 }, { name: "Extra expenses", budget: 0 }],
  lastBackupAt: new Date().toISOString(),
}));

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
function setSelect(el, value) {
  Object.getOwnPropertyDescriptor(w.HTMLSelectElement.prototype, "value").set.call(el, value);
  el.dispatchEvent(new w.Event("change", { bubbles: true }));
}

setTimeout(() => {
  // 1. EMI banner (due in 2 days, unpaid)
  if (DUE_SOON) check(text().includes("iPhone EMI") && text().includes("due in 2 days"), "EMI due banner");
  check(text().includes("Monthly dues"), "dues summary card on Home");
  // 2. create a savings goal
  click($$("button").find((b) => b.textContent.includes("Add goal")));
  setTimeout(() => {
    setInput($$("input").find((i) => i.placeholder.includes("Goa fund")), "Nest egg");
    setInput($$("input").find((i) => i.placeholder === "50000"), "100000");
    click($$("button").find((b) => b.getAttribute("aria-haspopup") === "listbox"));
    setTimeout(() => {
    click($$("[role=option]").find((o) => o.textContent.includes("Savings (category)")));
    setTimeout(() => {
    click($$("button").find((b) => b.textContent.trim() === "Save" && b.className.includes("btn")));
    setTimeout(() => {
      check(text().includes("Nest egg"), "goal created");
      check(text().includes("27,200") && text().includes("of ₹1,00,000"), "goal progress from Savings entries");
      // 3. dues page: pay the EMI installment
      click($$("button").find((b) => b.textContent.includes("Monthly dues")));
      setTimeout(() => {
        check(text().includes("EMIs,"), "dues page opens");
        check(text().includes("0 of 12 installments"), "installment progress 0/12");
        click($$("button").find((b) => b.textContent.includes("Pay ₹2,000")));
        setTimeout(() => {
          check(text().includes("Paid ✓"), "installment marked paid this month");
          check(text().includes("1 of 12 installments"), "progress 1/12");
          const stored = JSON.parse(w.localStorage.getItem("pt_entries"));
          const inst = stored.find((e) => e.emi_id === "emi1");
          check(inst && inst.amount === 2000 && inst.bucket === "Needs" && inst.note.includes("1/12"), "installment saved as normal expense");
          // 4. net worth chart on Year tab
          click($$("nav button").find((b) => b.title.includes("Insights")));
          setTimeout(() => {
            click($$("button").find((b) => b.textContent.trim() === "Year"));
            setTimeout(() => {
              check(text().includes("Net position"), "net worth card renders");
              check(text().includes("cash + to collect"), "net worth formula label");
              console.log(fail ? `${fail} FAILURES` : "WAVE2 TESTS PASSED");
              process.exit(fail ? 1 : 0);
            }, 400);
          }, 350);
        }, 450);
      }, 400);
    }, 450);
  }, 300);
}, 500);
}, 250);
}, 250);
