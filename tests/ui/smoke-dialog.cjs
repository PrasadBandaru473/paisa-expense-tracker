// UI smoke test: in-app dialog replaces window.confirm — render, cancel, confirm.
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-dialog.cjs
const fs = require("fs");
const { JSDOM } = require("jsdom");
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

const M = new Date().toISOString().slice(0, 7);
const entries = [
  { id: "a", status: "active", type: "credit", credit_source: "salary", amount: 100000, date: `${M}-01`, created_at: `${M}-01T09:00:00Z` },
  { id: "b", status: "active", type: "expense", bucket: "Needs", amount: 11000, date: `${M}-02`, note: "rent", created_at: `${M}-02T09:00:00Z` },
];

const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="root"></div></body></html>`, {
  runScripts: "outside-only",
  url: "https://localhost/",
  pretendToBeVisual: true,
});
const w = dom.window;
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
// NO __autoDialog and NO confirm stub: the app's own dialog must handle it
w.confirm = () => { throw new Error("window.confirm must not be called"); };
w.localStorage.setItem("pt_entries", JSON.stringify(entries));

let fail = 0;
const check = (c, l) => { console.log((c ? "  ok: " : "  FAIL: ") + l); if (!c) fail++; };
w.eval(bundle);
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const $$ = (sel) => [...w.document.querySelectorAll(sel)];
const text = () => w.document.body.textContent;

setTimeout(() => {
  // open History, open the row's kebab, choose "Move to bin"
  click($$("nav button").find((b) => b.title.includes("History")));
  setTimeout(() => {
    click($$("button").find((b) => b.title === "Actions" || b.getAttribute("aria-label") === "Actions") || $$("button").find((b) => b.textContent.trim() === "⋮"));
    // kebab may use an icon; fall back to any button that opens a menu with "Move to bin"
    setTimeout(() => {
      let binBtn = $$("button").find((b) => b.textContent.includes("Move to bin"));
      if (!binBtn) {
        // open the kebab menu (last icon button in the row)
        const kebabs = $$("button").filter((b) => b.querySelector("svg.lucide-ellipsis-vertical, svg.lucide-more-vertical"));
        click(kebabs[kebabs.length - 1]);
      }
      setTimeout(() => {
        binBtn = $$("button").find((b) => b.textContent.includes("Move to bin"));
        check(!!binBtn, "kebab menu shows Move to bin");
        click(binBtn);
        setTimeout(() => {
          const dlg = w.document.querySelector("[role=dialog]");
          check(!!dlg, "in-app dialog renders (no browser confirm)");
          check(text().includes("Move this transaction to the bin?"), "dialog carries the message");
          // cancel first: row must stay
          click([...dlg.querySelectorAll("button")].find((b) => b.textContent.trim() === "Cancel"));
          setTimeout(() => {
            check(!w.document.querySelector("[role=dialog]"), "cancel closes the dialog");
            check(JSON.parse(w.localStorage.getItem("pt_entries")).find((e) => e.id === "b").status === "active", "cancel keeps the transaction");
            // again, and confirm this time: reopen the row kebab first
            click($$("button").find((b) => b.title === "Actions"));
            setTimeout(() => {
              const bin2 = $$("button").find((b) => b.textContent.includes("Move to bin"));
              check(!!bin2, "kebab reopens with Move to bin");
              click(bin2);
              setTimeout(() => {
                const d2 = w.document.querySelector("[role=dialog]");
                check(!!d2, "dialog opens again");
                click([...d2.querySelectorAll("button")].find((b) => b.textContent.trim() === "Confirm"));
                setTimeout(() => {
                  check(JSON.parse(w.localStorage.getItem("pt_entries")).find((e) => e.id === "b").status === "deleted", "confirm moves it to the bin");
                  console.log(fail ? `${fail} FAILURES` : "DIALOG TESTS PASSED");
                  process.exit(fail ? 1 : 0);
                }, 400);
              }, 300);
            }, 300);
          }, 300);
        }, 300);
      }, 300);
    }, 250);
  }, 400);
}, 500);
