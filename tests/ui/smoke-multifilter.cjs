// UI smoke test: multi-select category filters in Insights + year cumulative line.
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-multifilter.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

const M = new Date().toISOString().slice(0, 7); // current month so Insights sees the data
const entries = [
  { id: "a", status: "active", type: "credit", credit_source: "salary", amount: 100000, date: `${M}-01`, created_at: `${M}-01T09:00:00Z` },
  { id: "b", status: "active", type: "expense", bucket: "Needs", amount: 11000, date: `${M}-02`, note: "rent", created_at: `${M}-02T09:00:00Z` },
  { id: "c", status: "active", type: "expense", bucket: "Savings", amount: 9000, date: `${M}-03`, note: "rd", created_at: `${M}-03T09:00:00Z` },
  { id: "d", status: "active", type: "expense", bucket: "Extra expenses", amount: 700, date: `${M}-04`, note: "kfc", created_at: `${M}-04T09:00:00Z` },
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

let fail = 0;
const check = (c, l) => { console.log((c ? "  ok: " : "  FAIL: ") + l); if (!c) fail++; };
w.eval(bundle);
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const $$ = (sel) => [...w.document.querySelectorAll(sel)];
const text = () => w.document.body.textContent;
const chipByText = (t) => $$("button").find((b) => b.className.includes("chip-filter") && b.textContent.trim() === t);

setTimeout(() => {
  click($$("nav button").find((b) => b.title.includes("Insights")));
  setTimeout(() => {
    // pick Needs, then ALSO Savings — both must stay active
    click(chipByText("Needs"));
    setTimeout(() => {
      click(chipByText("Savings"));
      setTimeout(() => {
        check(chipByText("Needs").className.includes("chip-filter-on"), "Needs stays active");
        check(chipByText("Savings").className.includes("chip-filter-on"), "Savings also active");
        check(text().includes("Needs + Savings"), "combined label shows Needs + Savings");
        check(text().includes("20,000"), "filtered total is 11k + 9k = ₹20,000");
        check(!text().includes("20,700"), "Extra expenses excluded from filtered total");
        // combined donut visible when 2+ selected
        check(text().includes("Spending by category"), "category split shown for multi-selection");
        // All clears the multi-selection
        click(chipByText("All"));
        setTimeout(() => {
          check(!chipByText("Needs").className.includes("chip-filter-on"), "All clears the selection");
          // Year tab: cumulative line card present
          click($$("button").find((b) => b.textContent.trim() === "Year"));
          setTimeout(() => {
            check(/Cumulative through \d{4}/.test(text()), "year cumulative line card renders");
            // History: multi-select + selection totals
            click($$("nav button").find((b) => b.title.includes("History")));
            setTimeout(() => {
              click(chipByText("Needs"));
              setTimeout(() => {
                click(chipByText("Savings"));
                setTimeout(() => {
                  check(chipByText("Needs").className.includes("chip-filter-on") && chipByText("Savings").className.includes("chip-filter-on"), "history: both chips active");
                  check(text().includes("2 transactions"), "history: selection count shown");
                  check(text().includes("Needs + Savings"), "history: selection label shown");
                  check(text().includes("20,000"), "history: selection total ₹20,000");
                  console.log(fail ? `${fail} FAILURES` : "MULTIFILTER TESTS PASSED");
                  process.exit(fail ? 1 : 0);
                }, 300);
              }, 300);
            }, 400);
          }, 500);
        }, 300);
      }, 300);
    }, 300);
  }, 600);
}, 500);
