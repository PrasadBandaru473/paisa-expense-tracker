// UI: recording a split return must net BOTH the transaction row and analytics.
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-split-net.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");
const M = new Date().toISOString().slice(0, 7);
const D = `${M}-05`;
const entries = [
  { id: "a", status: "active", type: "credit", credit_source: "salary", amount: 100000, date: `${M}-01`, created_at: `${M}-01T09:00:00Z` },
  { id: "p", status: "active", type: "expense", bucket: "Needs", amount: 2000, date: D, note: "group dinner", split_state: "open", created_at: `${D}T09:00:00Z` },
];
const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="root"></div></body></html>`, { runScripts: "outside-only", url: "https://localhost/", pretendToBeVisual: true });
const w = dom.window;
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
w.__autoDialog = true;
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
  // record ₹1,500 back from the splits card on Home
  const amtIn = $$("input[type=number]").find((i) => i.placeholder === "0");
  check(!!amtIn, "splits card offers a return input");
  setInput(amtIn, "1500");
  click($$("button").find((b) => /Return|Got back|Add/.test(b.textContent) && b.className.includes("chip-primary")));
  setTimeout(() => {
    const ret = JSON.parse(w.localStorage.getItem("pt_entries")).find((e) => e.credit_source === "split_return");
    check(!!ret && ret.parent_id === "p" && ret.amount === 1500, "return is saved linked to its parent");
    // transaction row: net first, gross as context
    click($$("nav button").find((b) => b.title.includes("History")));
    setTimeout(() => {
      check(text().includes("−₹500"), "row leads with net cost −₹500");
      check(text().includes("of ₹2,000"), "row keeps the gross as context");
      // analytics: month spend is the net 500, never the gross 2000
      click($$("nav button").find((b) => b.title.includes("Insights")));
      setTimeout(() => {
        const ti = text();
        check(/Highestday₹500/.test(ti.replace(/\s/g, "")), "insights highest-day uses net ₹500");
        check(!ti.includes("₹2,000"), "insights never counts the gross ₹2,000");
        // category filter must stay netted too
        const needs = $$("button").find((b) => b.className.includes("chip-filter") && b.textContent.trim() === "Needs");
        click(needs);
        setTimeout(() => {
          check(!text().includes("₹2,000"), "category-filtered view stays netted");
          console.log(fail ? `${fail} FAILURES` : "SPLIT-NET TESTS PASSED");
          process.exit(fail ? 1 : 0);
        }, 400);
      }, 600);
    }, 450);
  }, 500);
}, 500);
