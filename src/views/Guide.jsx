import { useEffect } from "react";
import { useApp } from "../context/AppContext.jsx";
import { WHATS_NEW } from "../lib/logic.js";
import { ArrowLeft, Copy } from "lucide-react";

// The whole app, explained in one scroll. Opening this page clears the
// first-time hint on Home.
export default function Guide({ go }) {
  const { settings, saveSettings, notify } = useApp();
  const addUrl = window.location.origin + window.location.pathname + "#add";

  useEffect(() => {
    if (!settings.guideHintDismissed || settings.whatsNewSeen !== WHATS_NEW)
      saveSettings({ ...settings, guideHintDismissed: true, whatsNewSeen: WHATS_NEW });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const S = ({ title, children }) => (
    <div className="card">
      <div className="card-title">{title}</div>
      <div className="space-y-2 text-[13px] leading-relaxed text-[#c5c6cb]">{children}</div>
    </div>
  );
  const K = ({ children }) => (
    <code className="rounded bg-[#2a2a2a] px-1.5 py-0.5 font-mono text-[11.5px] text-[#e5e2e1]">{children}</code>
  );

  return (
    <>
      <div className="mb-4 mt-1 flex items-center gap-2.5">
        <button className="icon-btn" onClick={() => go("settings")} title="Back" aria-label="Back">
          <ArrowLeft size={16} />
        </button>
        <div className="flex-1">
          <div className="text-[15px] font-bold">How Paisa works</div>
          <div className="text-[11.5px] text-slate-500 dark:text-slate-400">Everything the app can do, in one scroll</div>
        </div>
      </div>

      <S title="What's new">
        <ul className="list-disc space-y-1.5 pl-4">
          <li><b>Card bills:</b> set the bill generated day and the payment due day on a card. Tap a card on Home for its Cards page: current bill, what's unbilled, past bills and Pay bill (with a date).</li>
          <li><b>Dues:</b> debts and chits moved here from Home. Cards count only their unpaid bill.</li>
          <li><b>Quick add:</b> save any expense as a favourite from its ⋮ menu, speak an entry with the mic, and on Android long-press the app icon for Add expense / Add income.</li>
          <li><b>Graphs:</b> an Expenses | Income switch with income sources, daily spending with a 7-day average, spending trend by week or month, this month vs last month, and category trends.</li>
          <li><b>Labels:</b> pin labels, search all labels, and select several at once.</li>
          <li><b>History:</b> filter All | Expenses | Income, and income by source.</li>
          <li><b>Money to collect:</b> items settle by themselves once fully repaid.</li>
          <li><b>Also:</b> Cashback income source, Add defaults to the Expenses category, and the app opens faster on slow networks.</li>
        </ul>
      </S>

      <S title="Getting started">
        <p>
          Start by adding your <b>opening balance</b> and <b>salary</b> as credits from the Add tab.
          Your balance begins at ₹0 and every transaction moves it. Everything can be undone, so
          experiment freely.
        </p>
      </S>

      <S title="Adding fast">
        <p>
          The quick add box on Home understands one line: <K>800 kfc</K> saves ₹800 with the note
          "kfc" in a guessed category. Add a label with <K>#</K> and a payment method with <K>@</K>:{" "}
          <K>800 lunch #kerala trip @hdfc</K>.
        </p>
        <p>
          The Add tab has three modes: <b>Single</b> (the full form), <b>Multiple</b> (a table of rows),
          and <b>Paste note</b>, which reads your monthly text note and turns it into transactions you
          can review before saving.
        </p>
      </S>

      <S title="Open Paisa after paying">
        <p>
          Your add link opens straight to the Add form:{" "}
          <K>{addUrl}</K>{" "}
          <button
            className="chip !px-2.5 !py-1 !text-[11px]"
            onClick={() => navigator.clipboard.writeText(addUrl).then(() => notify("Link copied ✓"))}
          >
            <Copy size={12} /> Copy
          </button>
        </p>
        <p>
          <b>iPhone</b>: Shortcuts app → Automation → New Automation → App → choose GPay, PhonePe or
          your bank apps → Is Closed → Run Immediately → add the action Open URLs with your add link.
        </p>
        <p>
          <b>Android</b>: install MacroDroid (free). Trigger: Application Launched/Closed with the same
          apps. Action: Floating Button (on launch) or Open Website / URL (on close) with your add link.
          Or long-press the Paisa home-screen icon for Add expense and Add income.
        </p>
      </S>

      <S title="Categories and budgets">
        <p>
          Every expense lands in a category. Create new ones on the fly from any category dropdown,
          and set optional monthly budgets in Settings. Renaming a category migrates all its past
          transactions automatically.
        </p>
      </S>

      <S title="Spend limits">
        <p>
          Set a <b>monthly limit</b> and per-<b>label</b> limits in Settings; a category's budget is its
          limit. The monthly cap counts day-to-day spending only, so savings, debt payments and money
          lent out never eat into it.
        </p>
        <p>
          Home shows a bar per limit, warns at 80%, and flags anything crossed. Saving an expense that
          would take you over asks first, showing exactly how far over you'd be. Nothing is ever
          blocked, the choice stays yours.
        </p>
      </S>

      <S title="Split bills">
        <p>
          Paid for the group? Turn on <b>Split bill</b> while adding, or use "Make split bill" on any
          transaction later. Record money as friends pay you back. Returns never count as income,
          they reduce what that bill really cost you. Settle when done and the remainder becomes your
          share.
        </p>
      </S>

      <S title="Money to collect">
        <p>
          Anything in a lent or loan category is tracked automatically until it comes back. The{" "}
          <b>Money to collect</b> page lists every loan and open split. Record repayments item by item,
          link an existing credit, or settle with a note.
        </p>
        <p>
          Add a <b>who owes this</b> name and everything that person owes clubs under one heading with a
          single total. When they hand over a lump sum, enter it once on the group and it splits across
          their items proportionally, editable before you confirm.
        </p>
      </S>

      <S title="Cards and pay later">
        <p>
          Add your credit cards and pay-later accounts, then pick them in "Paid with" when you spend.
          A swipe counts as spending immediately, but your cash stays untouched until you record the
          bill payment. Bill payments move cash without double counting as spending. Banners warn you
          near limits and before due dates.
        </p>
        <p>
          Give a card its <b>bill generated</b> day and <b>payment due</b> day. Spends up to the bill
          date make that bill, due on the next due day; later spends wait for the next bill. Tap a card
          to see its current bill, past bills and this cycle's spends.
        </p>
        <p>
          Lending on a card works too: category Lent out, paid with the card. It shows both as money
          to collect and as card dues, and the two cancel in your net position.
        </p>
      </S>

      <S title="EMIs and monthly dues">
        <p>
          Track installments under <b>Monthly dues</b>: name, total, monthly amount, due day, category,
          and which card it runs on. Each month a banner reminds you; paying records a normal expense
          and advances the progress. Someone else's EMI on your card? Set its category to Lent out and
          every installment becomes a tracked receivable.
        </p>
      </S>

      <S title="Your position">
        <p>
          Available balance is spendable cash right now. <b>Net position</b> is where you'd stand if
          everyone settled up today: cash, plus what you'll collect, minus card dues and debts. Tap
          the capsule under your balance for the full statement.
        </p>
      </S>

      <S title="Insights and filters">
        <p>
          Insights has Day, Week, Month, and Year views with trends, category rings, heatmaps, and a
          net worth line. Filter any view by several categories and payment methods at once, the same
          chips work in History and show the selection's total. Labels group spending across dates,
          perfect for trips.
        </p>
      </S>

      <S title="Liabilities you owe">
        <p>
          Add debts and chits with an optional <b>owed to</b> name, and everything you owe the same
          person or bank clubs under one heading with a combined total, on Home and on the position
          page. Record payments per debt; each shows how much is left and a progress bar.
        </p>
      </S>

      <S title="Fixing mistakes">
        <p>
          Everything is reversible. <b>Edit</b> changes a transaction in place and keeps its history.{" "}
          <b>Revert</b> excludes it from all totals but keeps it in an archive. <b>Move to bin</b> soft
          deletes it. Both archives live behind History, and anything can be restored.
        </p>
      </S>

      <S title="Recurring">
        <p>
          Save salary, rent, and chit as recurring templates in Settings. Each month, Home prompts you
          to review that month's copy before adding, so a one-off change never edits the template.
        </p>
      </S>

      <S title="Sync, offline and backup">
        <p>
          Sign in with your email and the same data lives on phone and laptop, updating live. Offline?
          Changes save on the device and sync when you reconnect, watch the sync icon in the header.
          Export a JSON backup from Settings now and then; Home reminds you if it's been a while.
        </p>
      </S>

      <S title="Install as an app">
        <p>
          Open the site in your phone browser, then Add to Home Screen (Chrome menu on Android, Share
          sheet on iPhone). It opens full screen, starts instantly, and works offline.
        </p>
      </S>
    </>
  );
}
