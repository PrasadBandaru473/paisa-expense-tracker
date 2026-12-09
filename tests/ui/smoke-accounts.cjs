// UI smoke test: payment accounts (credit cards / pay-later).
// Run: NODE_PATH=/tmp/t/node_modules node tests/ui/smoke-accounts.js
// (expects the app bundled to /tmp/smoke.js via esbuild --jsx=automatic)
const fs = require("fs");
const { JSDOM, VirtualConsole } = require("jsdom");
const virtualConsole = new VirtualConsole();
virtualConsole.on("jsdomError", (e) => console.log("JSDOM ERR:", e.message, e.detail && e.detail.message));
virtualConsole.on("error", (...a) => console.log("CONSOLE ERR:", ...a.map(String).slice(0,2)));
const bundle = fs.readFileSync("/tmp/smoke.js", "utf8");

const entries = [
  { id: "a", status: "active", type: "credit", credit_source: "salary", amount: 100000, date: "2026-07-01", created_at: "2026-07-01T09:00:00Z" },
  { id: "b", status: "active", type: "expense", bucket: "Needs", amount: 11000, date: "2026-07-02", note: "rent", created_at: "2026-07-02T09:00:00Z" },
];

const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="root"></div></body></html>`, {
  runScripts: "outside-only",
  url: "https://localhost/",
  pretendToBeVisual: true,
  virtualConsole,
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
function setInput(el, value) {
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, "value").set.call(el, value);
  el.dispatchEvent(new w.Event("input", { bubbles: true }));
}
function setSelect(el, value) {
  Object.getOwnPropertyDescriptor(w.HTMLSelectElement.prototype, "value").set.call(el, value);
  el.dispatchEvent(new w.Event("change", { bubbles: true }));
}

setTimeout(() => {
  check(text().includes("Cards & Pay Later"), "accounts card renders");
  check(text().includes("89,000"), "starting cash ₹89,000");

  // 1. create the HDFC card with a limit
  click($$("button").find((b) => b.textContent.includes("Add card / pay later")));
  setTimeout(() => {
    setInput($$("input").find((i) => i.placeholder.includes("HDFC")), "HDFC Card");
    setInput($$("input").find((i) => i.placeholder === "0" && i.type === "number"), "50000");
    click($$("button").find((b) => b.textContent.trim() === "Save" && b.className.includes("btn")));
    setTimeout(() => {
      check(text().includes("HDFC Card"), "account created");
      check(text().includes("Credit card"), "kind label shown");

      // 2. spend ₹800 on the card via Add form
      click($$("nav button").find((b) => b.title.includes("Add")));
      setTimeout(() => {
        setInput($$("input[type=number]").find((i) => i.placeholder === "0"), "800");
        const payTrigger = $$("button").find((b) => b.getAttribute("aria-haspopup") === "listbox" && b.textContent.includes("Cash / UPI"));
        check(!!payTrigger, "Paid-with selector present");
        click(payTrigger);
        setTimeout(() => {
        click($$("[role=option]").find((o) => o.textContent.includes("HDFC")));
        setTimeout(() => {
          check(text().includes("cash stays untouched"), "card-payment hint shows");
          click($$("button").find((b) => b.textContent.trim() === "Save transaction"));
          setTimeout(() => {
            // cash unchanged, dues up, spend counted
            check(text().includes("89,000"), "cash balance UNCHANGED after card swipe");
            check(text().includes("Net position") && text().includes("88,200"), "hero net position = cash − dues = ₹88,200");
            check(text().includes("11,800"), "month expenses include the card spend");
            const outCard = $$("div").find((d) => d.className.includes("rounded-xl") && d.textContent.includes("HDFC Card") && d.textContent.includes("Outstanding"));
            check(outCard && outCard.textContent.includes("₹800"), "account outstanding ₹800");
            check(outCard.textContent.includes("% of limit"), "limit bar visible");

            // 3. pay the bill
            click([...outCard.querySelectorAll("button")].find((b) => b.textContent.includes("Record bill")));
            setTimeout(() => {
              click($$("button").find((b) => b.textContent.trim() === "Record" && b.className.includes("chip-primary")));
              setTimeout(() => {
                console.log("DEBUG hero:", text().slice(0, 400).replace(/\s+/g," "));
                console.log("DEBUG entries:", JSON.stringify(JSON.parse(w.localStorage.getItem("pt_entries")).map(e=>({n:e.note,a:e.amount,b:e.bucket,acc:e.account_id,t:e.type})), null, 0));
                check(text().includes("88,200"), "cash drops by bill amount → ₹88,200");
                check(!text().includes("card & pay-later dues"), "dues line gone after payment");
                check(text().includes("11,800"), "month spend UNCHANGED by bill payment (no double count)");

                // 4. history shows the pills
                click($$("nav button").find((b) => b.title.includes("History")));
                setTimeout(() => {
                  const t = text();
                  check(t.includes("bill payment"), "bill payment row with pill");
                  check(t.includes("via HDFC Card") || t.includes("HDFC Card"), "card spend shows account pill");
                  console.log(fail ? `${fail} FAILURES` : "ACCOUNTS TESTS PASSED");
                  process.exit(fail ? 1 : 0);
                }, 350);
              }, 450);
            }, 250);
          }, 450);
        }, 250);
      }, 350);
    }, 450);
  }, 250);
}, 500);
}, 250);
