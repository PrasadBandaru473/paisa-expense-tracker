import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import QuickAdd from "../components/QuickAdd.jsx";
import EntryRow, { Empty } from "../components/EntryRow.jsx";
import { fmt, todayStr, prettyNote } from "../lib/format.js";
import { bucketSpend, debtPaid, debtOutstanding, sentOutItems, sentOutOpenTotal, accountAlerts, detectRecurring, emiAlerts, emiMonths, emiPaidCount, emiFinished, emiPaidInMonth, totalAccountDues } from "../lib/logic.js";
import { exportBackup, backupOverdue } from "../lib/backup.js";
import { uid } from "../lib/format.js";
import { IconTile, bucketIcon, bucketColor } from "../components/Icons.jsx";
import { HandCoins, Plus, CalendarClock, Pencil, Check, RotateCcw, Trash2, Send, ChevronRight, CreditCard, AlertTriangle, DownloadCloud, Repeat, BookOpen } from "lucide-react";
import DonutChart from "../components/DonutChartLazy.jsx";
import KebabMenu from "../components/KebabMenu.jsx";
import SectionHead from "../components/SectionHead.jsx";
import SplitsCard from "../components/SplitsCard.jsx";
import AccountsCard from "../components/AccountsCard.jsx";
import GoalsCard from "../components/GoalsCard.jsx";
import LimitsCard from "../components/LimitsCard.jsx";
import { collectGroups, debtGroups, owedToNames } from "../lib/collect.js";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

export default function Home({ month, setMonth, openEdit, payDebt, go, addAccountSpend, openAccountHistory }) {
  const app = useApp();
  const { entries, debts, settings, addDebt, updateDebt, accounts, payAccountBill, emis, payEmi } = app;
  const alerts = accountAlerts(entries, accounts, todayStr());
  const emiDue = emiAlerts(entries, emis, todayStr());
  const backupDue = backupOverdue(settings, entries.length, todayStr());
  const recurringSuggestion = detectRecurring(entries, settings.templates, settings.recurringDismissed || {})[0];
  const [debtForm, setDebtForm] = useState(null); // null | {} (new) | {id} (edit)
  const [debtName, setDebtName] = useState("");
  const [debtAmt, setDebtAmt] = useState("");
  const [debtWho, setDebtWho] = useState("");
  const pendingDefaults =
    (settings.templates || []).length > 0 && !(settings.defaultsApplied || {})[month];
  const spend = bucketSpend(entries, month);
  const dGroups = debtGroups(entries, debts, debtOutstanding, debtPaid);

  // one debt/chit card, used inside each owed-to group and in the settled list
  const renderDebt = (d) => {
    const out = debtOutstanding(entries, d);
    const paid = debtPaid(entries, d);
    const done = out <= 0 || d.closed_at;
    const pct = Math.round(Math.min(100, (paid / Number(d.total_owed)) * 100 || 0));
    return (
      <div
        key={d.id}
        className="mb-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 last:mb-0 dark:border-slate-700/50 dark:bg-slate-800/30"
      >
        <div className="flex items-center gap-3">
          <IconTile Icon={HandCoins} size={40} iconSize={18} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{prettyNote(d.name)}</div>
            <div className="mt-0.5 truncate font-mono text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              {d.owed_to ? `${d.owed_to} · ` : ""}
              {d.closed_at ? "fully settled" : `paid ${fmt(paid)} of ${fmt(d.total_owed)}`}
            </div>
          </div>
          {done && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10.5px] font-bold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              {d.closed_at ? "Settled ✓" : "Cleared ✓"}
            </span>
          )}
          <KebabMenu
            title="Debt actions"
            items={
              d.closed_at
                ? [
                    { Icon: RotateCcw, label: "Reopen", onClick: () => onReopenDebt(d) },
                    { Icon: Trash2, label: "Delete", danger: true, onClick: () => onDeleteDebt(d) },
                  ]
                : [
                    { Icon: Pencil, label: d.owed_to ? "Edit / change who" : "Edit / set who you owe", onClick: () => openDebtForm(d) },
                    { Icon: Check, label: "Mark settled", onClick: () => onCloseDebt(d) },
                    { Icon: Trash2, label: "Delete", danger: true, onClick: () => onDeleteDebt(d) },
                  ]
            }
          />
        </div>

        {!d.closed_at && !done && (
          <>
            <div className="mt-4 flex items-end justify-between gap-3">
              <div>
                <div className="mini-lbl !mb-0.5">Remaining</div>
                <div className="tnum text-[22px] font-bold leading-tight">{fmt(out)}</div>
              </div>
              <button className="chip chip-primary !px-4 !py-2 !text-[13px]" onClick={() => payDebt(d.id)}>
                Record payment
              </button>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="bar-anim h-full rounded-full bg-amber-500" style={{ width: pct + "%" }} />
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
              <span>{pct}% paid</span>
              <span>{fmt(d.total_owed)} total</span>
            </div>
          </>
        )}
      </div>
    );
  };
  const recent = entries
    .filter((e) => e.status !== "deleted")
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, 5);

  const { removeDebt } = app;

  const openDebtForm = (d) => {
    setDebtForm(d ? { id: d.id } : {});
    setDebtName(d ? d.name : "");
    setDebtAmt(d ? String(d.total_owed) : "");
    setDebtWho(d?.owed_to || "");
  };
  const onSaveDebt = async () => {
    const amt = parseFloat(debtAmt);
    if (!debtName.trim()) return alertDlg("Give the debt a name");
    if (!(amt > 0)) return alertDlg("Enter the total amount owed");
    const ok = debtForm?.id
      ? await updateDebt({ ...debts.find((x) => x.id === debtForm.id), name: debtName.trim(), total_owed: amt, owed_to: debtWho.trim() || null }, "Updated ✓")
      : await addDebt(debtName.trim(), amt, debtWho.trim() || null);
    if (ok) {
      setDebtForm(null);
      setDebtName("");
      setDebtAmt("");
      setDebtWho("");
    }
  };
  const onCloseDebt = async (d) => {
    if (!await confirmDlg(`Mark "${d.name}" as fully settled/closed?`)) return;
    updateDebt({ ...d, closed_at: new Date().toISOString() }, "Closed ✓");
  };
  const onReopenDebt = async (d) => {
    if (!await confirmDlg(`Reopen "${d.name}"? Its remaining amount will count as pending again.`)) return;
    updateDebt({ ...d, closed_at: null }, "Reopened ✓");
  };
  const onDeleteDebt = async (d) => {
    const paid = debtPaid(entries, d);
    const warn = paid > 0 ? ` Payments already made (${fmt(paid)}) will stay in History as normal transactions.` : "";
    if (!await confirmDlg(`Delete "${d.name}" permanently? This cannot be undone.${warn}`)) return;
    removeDebt(d.id);
  };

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
          {alerts.map((al) => (
            <div key={al.account.id + (al.due ? "d" : "l")} className="flex items-center gap-3 border-b border-slate-100 py-2 first:pt-0 last:border-b-0 last:pb-0 dark:border-slate-800">
              <IconTile Icon={al.due ? CreditCard : AlertTriangle} size={36} iconSize={16} />
              <div className="min-w-0 flex-1 text-sm">
                {al.due ? (
                  <>
                    <b>{al.account.name}</b> bill {fmt(al.outstanding)}{" "}
                    <span className={al.due.daysLeft <= 1 ? "font-bold text-red-500" : ""}>
                      {al.due.daysLeft === 0 ? "due today" : al.due.daysLeft === 1 ? "due tomorrow" : `due in ${al.due.daysLeft} days`}
                    </span>
                  </>
                ) : (
                  <>
                    <b>{al.account.name}</b> at <span className="font-bold text-red-500">{al.usagePct}% of limit</span>
                  </>
                )}
              </div>
              {al.due && (
                <button
                  className="chip chip-primary !px-3.5 !py-1.5"
                  onClick={async () => {
                    if (await confirmDlg(`Record ${fmt(al.outstanding)} bill payment for ${al.account.name}? (cash goes out, dues clear)`))
                      payAccountBill(al.account.id, al.outstanding, todayStr());
                  }}
                >
                  Record bill
                </button>
              )}
            </div>
          ))}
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

      <AccountsCard go={go} onAddSpend={addAccountSpend} onOpenInfo={openAccountHistory} />

      {(() => {
        const activeEmis = (emis || []).filter((x) => !x.closed_at && !emiFinished(entries, x));
        const dueNow = totalAccountDues(entries, accounts) +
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

      <GoalsCard />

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

      <SectionHead>Liabilities &amp; settlements</SectionHead>
      <div className="card">
        {debts.length === 0 && <Empty>No debts or chits added</Empty>}
        {/* open debts, clubbed by who you owe (single-item groups skip the header) */}
        {dGroups.map((g) => (
          <div key={"g-" + (g.name || "__unnamed__")}>
            {(g.items.length > 1 || g.name) && (
              <div className="mb-2.5 flex items-baseline justify-between border-b border-[#e2e8f0]/8 px-0.5 pb-1.5">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#8e9195]">
                  {g.name || "Not assigned"}
                  {g.items.length > 1 ? ` · ${g.items.length} items` : ""}
                </span>
                <span className="tnum font-mono text-[11px] font-medium text-amber-600 dark:text-amber-400">{fmt(g.total)}</span>
              </div>
            )}
            {g.items.map(({ debt: d }) => renderDebt(d))}
          </div>
        ))}
        {/* settled or cleared debts keep their own quiet section */}
        {debts.filter((d) => d.closed_at || debtOutstanding(entries, d) <= 0).map((d) => renderDebt(d))}
        {!debtForm ? (
          <button className="btn-secondary btn-small inline-flex items-center gap-1.5" onClick={() => openDebtForm(null)}>
            <Plus size={14} /> Add debt / chit
          </button>
        ) : null}
        {debtForm && (
          <div className="mt-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700/50 dark:bg-slate-800/30">
            <div className="mini-lbl !mb-2">{debtForm.id ? "Edit debt / chit" : "New debt / chit"}</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="mini-lbl">Name</span>
                <input
                  className="inp w-full !py-2 !text-xs"
                  placeholder="Like sunita chit"
                  value={debtName}
                  onChange={(e) => setDebtName(e.target.value)}
                  autoFocus
                />
              </div>
              <div>
                <span className="mini-lbl">Total owed</span>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500">₹</span>
                  <input
                    className="inp w-full !py-2 !pl-7 !text-xs font-bold"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={debtAmt}
                    onChange={(e) => setDebtAmt(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="mt-2">
              <span className="mini-lbl">Owed to (optional, clubs their debts together)</span>
              <input
                className="inp w-full !py-2 !text-xs"
                placeholder="Like Sunita or HDFC Bank"
                list="owed-to-list"
                value={debtWho}
                onChange={(e) => setDebtWho(e.target.value)}
              />
              <datalist id="owed-to-list">
                {owedToNames(debts).map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
            <div className="mt-2.5 flex gap-2">
              <button className="btn !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={onSaveDebt}>Save</button>
              <button className="btn-secondary !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={() => setDebtForm(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>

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
