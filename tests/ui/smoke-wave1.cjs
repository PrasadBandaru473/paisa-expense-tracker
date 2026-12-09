// UI smoke: Wave 1 — recurring suggest, backup nudge, anomalies, heatmap, global search, report card.
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-wave1.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

const t = new Date();
const ym = (off) => {
  const d = new Date(t.getFullYear(), t.getMonth() + off, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
};
const M0 = ym(0), M1 = ym(-1), M2 = ym(-2), M3 = ym(-3);
let n = 0;
const E = (over) => ({ id: "e" + n++, status: "active", type: "expense", created_at: "2026-01-01T09:00:0" + (n % 10) + "Z", ...over });
const entries = [
  E({ type: "credit", credit_source: "salary", amount: 100000, date: M0 + "-01" }),
  // rent repeats 3 months → recurring suggestion
  E({ bucket: "Needs", amount: 11000, date: M2 + "-02", note: "rent" }),
  E({ bucket: "Needs", amount: 11000, date: M1 + "-02", note: "rent" }),
  E({ bucket: "Needs", amount: 11000, date: M0 + "-02", note: "rent" }),
  // food hot this month vs prior (anomaly): prior ~600/mo, now 2400
  E({ bucket: "Extra expenses", amount: 600, date: M3 + "-10", note: "kfc" }),
  E({ bucket: "Extra expenses", amount: 600, date: M2 + "-10", note: "kfc" }),
  E({ bucket: "Extra expenses", amount: 600, date: M1 + "-10", note: "kfc" }),
  E({ bucket: "Extra expenses", amount: 2400, date: M0 + "-03", note: "kfc feast" }),
  // filler to cross the 10-entry backup threshold
  E({ bucket: "Needs", amount: 100, date: M1 + "-05", note: "milk" }),
  E({ bucket: "Needs", amount: 100, date: M1 + "-06", note: "milk" }),
  E({ bucket: "Needs", amount: 100, date: M1 + "-07", note: "milk" }),
  E({ bucket: "Needs", amount: 100, date: M1 + "-08", note: "milk" }),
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
w.URL.createObjectURL = () => "blob:test";
w.URL.revokeObjectURL = () => {};
w.localStorage.setItem("pt_entries", JSON.stringify(entries));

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
  // 1. banners on Home
  check(text().includes("has repeated for") && text().includes("rent"), "recurring suggestion banner");
  check(text().includes("backup"), "backup nudge banner");
  // accept recurring
  click($$("button").find((b) => b.textContent.trim() === "Add" && b.className.includes("chip-primary")));
  setTimeout(() => {
    const st = JSON.parse(w.localStorage.getItem("pt_settings"));
    check(st.templates?.some((tp) => tp.note === "rent" && tp.amount === 11000), "rent added to recurring templates");
    // backup export stamps lastBackupAt
    click($$("button").find((b) => b.textContent.includes("Export now")));
    setTimeout(() => {
      const st2 = JSON.parse(w.localStorage.getItem("pt_settings"));
      check(!!st2.lastBackupAt, "backup stamped lastBackupAt");
      check(!text().includes("Export now"), "backup banner gone after export");
      // 2. anomalies + report link on Month insights
      click($$("nav button").find((b) => b.title.includes("Insights")));
      setTimeout(() => {
        check(text().includes("Watch-outs"), "anomaly card renders");
        check(text().includes("Extra expenses") && text().includes("usual month"), "anomaly names the hot category");
        // 3. month report card
        click($$("button").find((b) => b.textContent.includes("month report card")));
        setTimeout(() => {
          check(text().includes("Report card,"), "report card view opens");
          check(text().includes("Where it went") && text().includes("Biggest hits"), "report sections render");
          // 4. heatmap on Year tab
          click($$("nav button").find((b) => b.title.includes("Insights")));
          setTimeout(() => {
            click($$("button").find((b) => b.textContent.trim() === "Year"));
            setTimeout(() => {
              check(text().includes("Spending heatmap"), "year heatmap renders");
              // 5. global search with analytics
              click($$("nav button").find((b) => b.title.includes("History")));
              setTimeout(() => {
                click($$("button").find((b) => b.textContent.trim() === "All months"));
                setTimeout(() => {
                  setInput($$("input").find((i) => i.placeholder.includes("Search notes")), "kfc");
                  setTimeout(() => {
                    check(text().includes("what it costs you"), "search analytics header");
                    check(text().includes("4,200"), "search total = ₹4,200 across months");
                    check(text().includes("Month by month"), "per-month breakdown renders");
                    console.log(fail ? `${fail} FAILURES` : "WAVE1 TESTS PASSED");
                    process.exit(fail ? 1 : 0);
                  }, 300);
                }, 400);
              }, 300);
            }, 350);
          }, 300);
        }, 400);
      }, 400);
    }, 400);
  }, 400);
}, 500);
