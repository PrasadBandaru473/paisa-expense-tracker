// UI: money to collect clubbed by who owes, plus a lump repayment split
// across one person's items.
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-collect-groups.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

const M = new Date().toISOString().slice(0, 7);
const entries = [
  { id: "a", status: "active", type: "credit", credit_source: "salary", amount: 100000, date: `${M}-01`, created_at: `${M}-01T09:00:00Z` },
  { id: "l1", status: "active", type: "expense", bucket: "Lent out", amount: 6000, date: `${M}-15`, note: "mobile emi", split_state: "open", owed_by: "Vikram", created_at: `${M}-15T09:00:00Z` },
  { id: "l2", status: "active", type: "expense", bucket: "Lent out", amount: 2000, date: `${M}-09`, note: "bus tickets", split_state: "open", owed_by: "Vikram", created_at: `${M}-09T09:00:00Z` },
  { id: "l3", status: "active", type: "expense", bucket: "Lent out", amount: 5000, date: `${M}-05`, note: "cash", split_state: "open", owed_by: "Rahul", created_at: `${M}-05T09:00:00Z` },
  { id: "u1", status: "active", type: "expense", bucket: "Lent out", amount: 300, date: `${M}-02`, note: "chai", split_state: "open", created_at: `${M}-02T09:00:00Z` },
];
const settings = { buckets: [{ name: "Needs", budget: 0 }, { name: "Lent out", budget: 0 }], guideHintDismissed: true };

const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="root"></div></body></html>`, {
  runScripts: "outside-only",
  url: "https://localhost/",
  pretendToBeVisual: true,
});
const w = dom.window;
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
w.__autoDialog = true;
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
  // Home card summarises per person
  check(text().includes("Money to collect"), "home card present");
  check(text().includes("Vikram") && text().includes("8,000"), "home card shows Vikram ₹8,000");

  click($$("button").find((b) => b.textContent.includes("Money to collect")));
  setTimeout(() => {
    const t = text();
    check(t.includes("Vikram"), "group header for Vikram");
    check(t.includes("Rahul"), "group header for Rahul");
    check(t.includes("Not assigned to anyone"), "unnamed items group together");
    check(t.includes("13,300"), "grand total ₹13,300 in the header");
    check(t.includes("2 items"), "Vikram group counts 2 items");

    // lump: Vikram pays ₹4,000 → split 3,000 / 1,000 by proportion
    click($$("button").find((b) => b.textContent.includes("Got a lump sum back")));
    setTimeout(() => {
      const lumpIn = $$("input[type=number]").find((i) => i.className.includes("!pl-8"));
      check(!!lumpIn, "lump amount input opens");
      setInput(lumpIn, "4000");
      setTimeout(() => {
        const allocs = $$("input[type=number]").filter((i) => i.className.includes("!w-24"));
        const vals = allocs.map((i) => i.value);
        check(vals.includes("3000") && vals.includes("1000"), `proportional split proposed (got ${vals.join("/")})`);
        click($$("button").find((b) => b.textContent.trim() === "Record returns"));
        setTimeout(() => {
          const stored = JSON.parse(w.localStorage.getItem("pt_entries"));
          const rets = stored.filter((e) => e.credit_source === "split_return");
          check(rets.length === 2, "two return entries recorded");
          check(rets.reduce((s, r) => s + Number(r.amount), 0) === 4000, "returns total ₹4,000");
          check(rets.every((r) => ["l1", "l2"].includes(r.parent_id)), "returns linked to Vikram's items only");
          check(text().includes("4,000") || text().includes("9,300"), "group total drops after collecting");
          console.log(fail ? `${fail} FAILURES` : "COLLECT-GROUPS TESTS PASSED");
          process.exit(fail ? 1 : 0);
        }, 500);
      }, 300);
    }, 350);
  }, 500);
}, 600);
