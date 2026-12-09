import { useApp } from "../context/AppContext.jsx";
import QuickAdd from "../components/QuickAdd.jsx";
import EntryRow, { Empty } from "../components/EntryRow.jsx";
import { fmt, todayStr } from "../lib/format.js";
import { bucketSpend, sentOutItems, sentOutOpenTotal, accountAlerts, detectRecurring, emiAlerts, emiMonths, emiPaidCount, emiFinished, emiPaidInMonth, statementDates, cardStatement, accountOutstanding, WHATS_NEW } from "../lib/logic.js";
import { exportBackup, backupOverdue } from "../lib/backup.js";
import { uid } from "../lib/format.js";
import { IconTile, bucketIcon, bucketColor } from "../components/Icons.jsx";
import { CalendarClock, Send, ChevronRight, CreditCard, AlertTriangle, DownloadCloud, Repeat, BookOpen, Sparkles } from "lucide-react";
import DonutChart from "../components/DonutChartLazy.jsx";
import SectionHead from "../components/SectionHead.jsx";
import SplitsCard from "../components/SplitsCard.jsx";
import AccountsCard from "../components/AccountsCard.jsx";
import LimitsCard from "../components/LimitsCard.jsx";
import { collectGroups } from "../lib/collect.js";
import { confirmDlg } from "../lib/dialog.js";

const fmtD = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export default function Home({ month, setMonth, openEdit, go, addAccountSpend, openAccountHistory, openCards, accountEditId }) {
  const app = useApp();
  const { entries, debts, settings, accounts, payAccountBill, emis, payEmi } = app;
  const alerts = accountAlerts(entries, accounts, todayStr());
  const emiDue = emiAlerts(entries, emis, todayStr());
  const backupDue = backupOverdue(settings, entries.length, todayStr());
  const recurringSuggestion = detectRecurring(entries, settings.templates, settings.recurringDismissed || {})[0];
  const pendingDefaults =
    (settings.templates || []).length > 0 && !(settings.defaultsApplied || {})[month];
  const spend = bucketSpend(entries, month);
  const recent = entries
    .filter((e) => e.status !== "deleted")
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, 5);

  return (
    <>
      <QuickAdd />

      {!settings.guideHintDismissed && (
        <div className="card">
          <div className="flex items-center gap-3">
            <IconTile Icon={BookOpen} size={38} iconSize={17} />
            <div className="min-w-0 flex-1 text-sm">
              <span className="mini-lbl !mb-0.5">New here?</span>
              See how quick add, splits, cards and everything else works
            </div>
            <button className="chip chip-primary !px-3.5 !py-1.5" onClick={() => go("guide")}>
              Open guide
            </button>
            <button
              className="chip !px-3 !py-1.5"
              onClick={() => app.saveSettings({ ...settings, guideHintDismissed: true })}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {settings.guideHintDismissed && settings.whatsNewSeen !== WHATS_NEW && (
        <div className="card">
          <div className="flex items-center gap-3">
            <IconTile Icon={Sparkles} size={38} iconSize={17} />
            <div className="min-w-0 flex-1 text-sm">
              <span className="mini-lbl !mb-0.5">New in Paisa</span>
              Card bills, favourites and voice in quick add, new graphs and more
            </div>
            <button className="chip chip-primary !px-3.5 !py-1.5" onClick={() => go("guide")}>
              See what's new
            </button>
            <button
              className="chip !px-3 !py-1.5"
              onClick={() => app.saveSettings({ ...settings, whatsNewSeen: WHATS_NEW })}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {pendingDefaults && (
        <div className="card">
          <div className="flex items-center justify-between gap-3">
            <IconTile Icon={CalendarClock} size={38} iconSize={18} />
            <div className="min-w-0 flex-1">
              <div className="mini-lbl !mb-0.5">Recurring</div>
              <div className="text-sm">
                <b>{(settings.templates || []).length} recurring transactions</b> pending for this month
              </div>
            </div>
            <button className="btn !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={() => go("defaults")}>
              Review &amp; add
            </button>
          </div>
        </div>
      )}

      {(alerts.length > 0 || emiDue.length > 0) && (
        <div className="card">
          <div className="mini-lbl !mb-2 !text-amber-400">Urgent alert</div>
          {emiDue.map((al) => (
            <div key={"emi" + al.emi.id} className="flex items-center gap-3 border-b border-slate-100 py-2 first:pt-0 last:border-b-0 last:pb-0 dark:border-slate-800">
              <IconTile Icon={CalendarClock} size={36} iconSize={16} />
              <div className="min-w-0 flex-1 text-sm">
                <b>{al.emi.name}</b> installment {fmt(al.emi.monthly)}{" "}
                <span className={al.daysLeft <= 1 ? "font-bold text-red-500" : ""}>
                  {al.overdue ? "overdue!" : al.daysLeft === 0 ? "due today" : al.daysLeft === 1 ? "due tomorrow" : `due in ${al.daysLeft} days`}
                </span>
              </div>
              <button
                className="chip chip-primary !px-3.5 !py-1.5"
                onClick={async () => {
                  if (await confirmDlg(`Pay ${fmt(al.emi.monthly)} installment for ${al.emi.name}?`))
                    payEmi(al.emi, emiPaidCount(entries, al.emi), emiMonths(al.emi), todayStr());
                }}
              >
                Pay
              </button>
            </div>
          ))}
          {alerts.map((al) => {
            // statement cards: only the unpaid bill is due
            const amt = al.remaining ?? al.outstanding;
            const bill = al.due || al.generated;
            const dueDate = al.generated && statementDates(al.account, todayStr()).dueDate;
            return (
              <div key={al.account.id + (bill ? "d" : "l")} className="flex items-center gap-3 border-b border-slate-100 py-2 first:pt-0 last:border-b-0 last:pb-0 dark:border-slate-800">
                <IconTile Icon={bill ? CreditCard : AlertTriangle} size={36} iconSize={16} />
                <div className="min-w-0 flex-1 text-sm">
                  {al.generated ? (
                    <>
                      <b>{al.account.name}</b> bill generated: {fmt(al.generated.amount)}{dueDate ? `, due ${fmtD(dueDate)}` : ""}
                    </>
                  ) : al.due ? (
                    <>
                      <b>{al.account.name}</b> bill {fmt(amt)}{" "}
                      <span className={al.due.daysLeft <= 1 ? "font-bold text-red-500" : ""}>
                        {al.due.daysLeft < 0 ? "overdue!" : al.due.daysLeft === 0 ? "due today" : al.due.daysLeft === 1 ? "due tomorrow" : `due in ${al.due.daysLeft} days`}
                      </span>
                    </>
                  ) : (
                    <>
                      <b>{al.account.name}</b> at <span className="font-bold text-red-500">{al.usagePct}% of limit</span>
                    </>
                  )}
                </div>
                {bill && amt > 0 && (
                  <button
                    className="chip chip-primary !px-3.5 !py-1.5"
                    onClick={async () => {
                      if (await confirmDlg(`Record ${fmt(amt)} bill payment for ${al.account.name}? (cash goes out, dues clear)`))
                        payAccountBill(al.account.id, amt, todayStr());
                    }}
                  >
                    Record bill
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {recurringSuggestion && (
        <div className="card">
          <div className="flex items-center gap-3">
            <IconTile Icon={Repeat} size={38} iconSize={17} />
            <div className="min-w-0 flex-1 text-sm">
              <span className="mini-lbl !mb-0.5">Suggestion</span>
              <b>{recurringSuggestion.note}</b> {fmt(recurringSuggestion.amount)} has repeated for{" "}
              {recurringSuggestion.months} months. Make it recurring?
            </div>
            <button
              className="chip chip-primary !px-3.5 !py-1.5"
              onClick={() =>
                app.saveSettings(
                  {
                    ...settings,
                    templates: [
                      ...(settings.templates || []),
                      {
                        id: uid(),
                        type: "expense",
                        amount: recurringSuggestion.amount,
                        bucket: recurringSuggestion.bucket,
                        note: recurringSuggestion.note,
                        day: recurringSuggestion.day,
                      },
                    ],
                  },
                  "Added to recurring ✓"
                )
              }
            >
              Add
            </button>
            <button
              className="chip !px-3 !py-1.5"
              onClick={() =>
                app.saveSettings(
                  {
                    ...settings,
                    recurringDismissed: { ...(settings.recurringDismissed || {}), [recurringSuggestion.key]: true },
                  },
                  "Won't suggest that again"
                )
              }
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {backupDue && (
        <div className="card">
          <div className="flex items-center gap-3">
            <IconTile Icon={DownloadCloud} size={38} iconSize={17} />
            <div className="min-w-0 flex-1 text-sm">
              <span className="mini-lbl !mb-0.5">Backup</span>
              {settings.lastBackupAt ? <>It's been over a month since your last <b>backup</b>.</> : <>You haven't taken a <b>backup</b> yet.</>}
            </div>
            <button
              className="chip chip-primary !px-3.5 !py-1.5"
              onClick={() => {
                exportBackup({ entries, debts, accounts, settings });
                app.saveSettings({ ...settings, lastBackupAt: new Date().toISOString() }, "Backup downloaded ✓");
              }}
            >
              Export now
            </button>
          </div>
        </div>
      )}

      <SectionHead action="See all" onAction={() => go("reports")}>Categories</SectionHead>
      <div className="card">
        {Object.keys(spend).length > 0 && (
          <div className="mb-3">
            <DonutChart
              data={Object.entries(spend)
                .map(([name, value]) => ({ name, value }))
                .sort((a, b) => b.value - a.value)}
              colorFor={(n) => bucketColor(settings.buckets, n)}
              side
            />
          </div>
        )}
        {[...settings.buckets].sort((a, b) => (spend[b.name] || 0) - (spend[a.name] || 0)).map((b) => {
          const s = spend[b.name] || 0;
          const hasBudget = b.budget > 0;
          const pct = hasBudget ? Math.min(100, (s / b.budget) * 100) : 0;
          const over = hasBudget && s > b.budget;
          return (
            <div key={b.name} className="border-b border-slate-100 py-3.5 last:border-b-0 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <IconTile Icon={bucketIcon(b.name)} color={bucketColor(settings.buckets, b.name)} size={34} iconSize={16} />
                <span className="flex-1 text-sm font-semibold">{b.name}</span>
                <span className="text-sm font-bold">{fmt(s)}</span>
              </div>
              {hasBudget && (
                <>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={"bar-anim h-full rounded-full " + (over ? "bg-red-400" : "bg-[#e2e8f0]")}
                      style={{ width: pct + "%" }}
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {over ? `Over budget by ${fmt(s - b.budget)}` : `${fmt(b.budget - s)} left of ${fmt(b.budget)}`}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      <LimitsCard month={month} go={go} />

      <AccountsCard go={go} onAddSpend={addAccountSpend} onOpenInfo={openAccountHistory} onOpenCards={openCards} editId={accountEditId} />

      {(() => {
        const activeEmis = (emis || []).filter((x) => !x.closed_at && !emiFinished(entries, x));
        const dueNow = (accounts || []).filter((a) => !a.closed_at).reduce((s, a) => s + (cardStatement(entries, a, todayStr())?.remaining ?? Math.max(0, accountOutstanding(entries, a))), 0) +
          activeEmis.filter((x) => !emiPaidInMonth(entries, x, todayStr().slice(0, 7))).reduce((s, x) => s + Number(x.monthly), 0);
        if (!activeEmis.length && !(accounts || []).length) return null;
        return (
          <button className="card w-full cursor-pointer text-left transition hover:!border-[#e2e8f0]/25" onClick={() => go("dues")}>
            <div className="flex items-center gap-3">
              <IconTile Icon={CalendarClock} size={40} iconSize={18} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">Monthly dues</div>
                <div className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                  cards, pay-later & EMIs{activeEmis.length ? ` · ${activeEmis.length} EMI${activeEmis.length === 1 ? "" : "s"} running` : ""}
                </div>
              </div>
              {dueNow > 0 && <span className="tnum text-sm font-extrabold text-[#e5e2e1]">{fmt(dueNow)}</span>}
              <ChevronRight size={16} className="flex-none text-slate-400" />
            </div>
          </button>
        );
      })()}

      <SplitsCard />

      {(() => {
        const groups = collectGroups(entries);
        if (!groups.length) return null;
        const openTotal = groups.reduce((s, g) => s + g.total, 0);
        const named = groups.filter((g) => g.name);
        return (
          <button className="card w-full cursor-pointer text-left transition hover:!border-[#e2e8f0]/25" onClick={() => go("sentout")}>
            <div className="flex items-center gap-3">
              <IconTile Icon={Send} size={40} iconSize={18} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">Money to collect</div>
                <div className="mt-0.5 truncate text-[11.5px] text-slate-500 dark:text-slate-400">
                  {named.length > 0
                    ? named
                        .slice(0, 3)
                        .map((g) => `${g.name} ${fmt(g.total)}`)
                        .join(" · ") + (named.length > 3 ? ` · +${named.length - 3} more` : "")
                    : `${groups[0].items.length} item${groups[0].items.length === 1 ? "" : "s"}, no names set yet`}
                </div>
              </div>
              {openTotal > 0 && <span className="tnum text-sm font-extrabold text-amber-600 dark:text-amber-400">{fmt(openTotal)}</span>}
              <ChevronRight size={16} className="flex-none text-slate-400" />
            </div>
          </button>
        );
      })()}

      <SectionHead action="View all" onAction={() => go("history")}>Recent transactions</SectionHead>
      <div className="card">
        {recent.length === 0 ? (
          <Empty>
            Nothing yet. Start by adding your <b>opening balance</b> and <b>salary</b> from the Add tab.
          </Empty>
        ) : (
          recent.map((e) => <EntryRow key={e.id} entry={e} />)
        )}
      </div>
    </>
  );
}
