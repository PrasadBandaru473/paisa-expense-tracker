import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, todayStr, thisMonth, monthLabel, shiftMonthStr, uid } from "../lib/format.js";
import {
  accountOutstanding,
  cardStatement,
  emiMonths,
  emiPaidCount,
  emiPaidAmount,
  emiPaidInMonth,
  emiFinished,
} from "../lib/logic.js";
import { IconTile } from "../components/Icons.jsx";
import KebabMenu from "../components/KebabMenu.jsx";
import { Empty } from "../components/EntryRow.jsx";
import DebtsCard from "../components/DebtsCard.jsx";
import BucketSelect from "../components/BucketSelect.jsx";
import Select from "../components/Select.jsx";
import { ArrowLeft, ChevronLeft, ChevronRight, CreditCard, Clock, CalendarClock, Plus, Check, Pencil, Trash2, Banknote } from "lucide-react";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

const fmtD = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// Everything you owe in a month, in one place: card bills, pay-later, EMIs.
export default function Dues({ go, payDebt }) {
  const app = useApp();
  const { entries, accounts, emis, payAccountBill, payEmi, addEmi, updateEmi, removeEmi, settings } = app;
  const [month, setMonth] = useState(thisMonth());
  const isCurrent = month === thisMonth();
  const [form, setForm] = useState(null);
  const [fName, setFName] = useState("");
  const [fTotal, setFTotal] = useState("");
  const [fMonthly, setFMonthly] = useState("");
  const [fDay, setFDay] = useState("");
  const [fBucket, setFBucket] = useState(settings.buckets[0]?.name || "");
  const [fAccount, setFAccount] = useState("");

  const openAccounts = (accounts || []).filter((a) => !a.closed_at);
  const activeEmis = (emis || []).filter((x) => !x.closed_at && !emiFinished(entries, x));
  const finishedEmis = (emis || []).filter((x) => x.closed_at || emiFinished(entries, x));

  const emiDueThisMonth = activeEmis
    .filter((x) => !emiPaidInMonth(entries, x, month))
    .reduce((s, x) => s + Number(x.monthly), 0);
  const accountDues = isCurrent
    ? // cards with a bill generation day owe only their unpaid bill
      openAccounts.reduce((s, a) => s + (cardStatement(entries, a, todayStr())?.remaining ?? Math.max(0, accountOutstanding(entries, a))), 0)
    : 0;

  const openForm = (x) => {
    setForm(x ? { id: x.id } : {});
    setFName(x ? x.name : "");
    setFTotal(x ? String(x.total) : "");
    setFMonthly(x ? String(x.monthly) : "");
    setFDay(x && x.due_day ? String(x.due_day) : "");
    setFBucket(x?.bucket || settings.buckets[0]?.name || "");
    setFAccount(x?.account_id || "");
  };
  const saveForm = async () => {
    const total = parseFloat(fTotal);
    const monthly = parseFloat(fMonthly);
    if (!fName.trim()) return alertDlg("Name the EMI (e.g. iPhone EMI)");
    if (!(total > 0) || !(monthly > 0)) return alertDlg("Enter total and monthly amounts");
    if (monthly > total) return alertDlg("Monthly installment can't exceed the total");
    const fields = { name: fName.trim(), total, monthly, due_day: Math.min(31, Math.max(1, parseInt(fDay))) || null, bucket: fBucket, account_id: fAccount || null };
    const ok = form?.id ? await updateEmi({ ...(emis || []).find((e) => e.id === form.id), ...fields }, "EMI updated ✓") : await addEmi(fields);
    if (ok) setForm(null);
  };

  return (
    <>
      <div className="mb-4 mt-1 flex items-center gap-2.5">
        <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={() => go("home")} title="Back">
          <ArrowLeft size={16} />
        </button>
        <div className="flex-1">
          <div className="text-[15px] font-bold">Monthly dues</div>
          <div className="text-[11.5px] text-slate-500 dark:text-slate-400">cards, pay-later and EMIs in one list</div>
        </div>
        <span className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400">{fmt(accountDues + emiDueThisMonth)}</span>
      </div>

      <div className="mb-4 flex items-center justify-center gap-3.5">
        <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={() => setMonth(shiftMonthStr(month, -1))}>
          <ChevronLeft size={17} />
        </button>
        <span className="min-w-[140px] text-center text-[15px] font-bold">{monthLabel(month)}</span>
        <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={() => setMonth(shiftMonthStr(month, 1))}>
          <ChevronRight size={17} />
        </button>
      </div>

      {isCurrent && openAccounts.length > 0 && (
        <div className="card">
          <div className="card-title">Cards &amp; pay later right now</div>
          {openAccounts.map((a) => {
            const st = cardStatement(entries, a, todayStr());
            const out = st ? st.remaining : accountOutstanding(entries, a);
            return (
              <div key={a.id} className="flex items-center gap-3 border-b border-slate-100 py-3 last:border-b-0 dark:border-slate-800">
                <IconTile Icon={a.kind === "pay_later" ? Clock : CreditCard} color="#6366f1" size={38} iconSize={17} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{a.name}</div>
                  <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    {st
                      ? st.remaining > 0 ? `bill ${st.dueDate ? `due ${fmtD(st.dueDate)}` : "to pay"}${st.status === "overdue" ? ", overdue" : ""}` : st.status === "paid" ? "bill paid" : "no bill due"
                      : a.bill_day ? `bill due ~${a.bill_day}` : "no bill day set"}
                  </div>
                </div>
                <span className={"text-sm font-bold " + (out > 0 ? "text-indigo-600 dark:text-indigo-400" : "text-emerald-600 dark:text-emerald-400")}>
                  {out > 0 ? fmt(out) : "Clear ✓"}
                </span>
                {out > 0 && (
                  <button
                    className="chip chip-primary !px-3 !py-1.5"
                    onClick={async () => {
                      if (await confirmDlg(`Record ${fmt(out)} bill payment for ${a.name}?`)) payAccountBill(a.id, out, todayStr());
                    }}
                  >
                    <Banknote size={12} /> Record
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="card">
        <div className="card-title">EMIs, {monthLabel(month)}</div>
        {activeEmis.length === 0 && <Empty>No running EMIs. Add one below: phone, bike, fridge…</Empty>}
        {activeEmis.map((x) => {
          const months = emiMonths(x);
          const paidCount = emiPaidCount(entries, x);
          const paidThis = emiPaidInMonth(entries, x, month);
          const remaining = Math.max(0, Number(x.total) - emiPaidAmount(entries, x));
          const pct = Math.round(Math.min(100, (paidCount / months) * 100));
          return (
            <div key={x.id} className="mb-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 last:mb-0 dark:border-slate-700/50 dark:bg-slate-800/30">
              <div className="flex items-center gap-3">
                <IconTile Icon={CalendarClock} color={paidThis ? "#059669" : "#dc2626"} size={40} iconSize={18} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{x.name}</div>
                  <div className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                    {fmt(x.monthly)}/month{x.due_day ? ` · due ~${x.due_day}` : ""} · {fmt(remaining)} left of {fmt(x.total)}
                  </div>
                </div>
                {paidThis ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10.5px] font-bold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                    Paid ✓
                  </span>
                ) : (
                  <button
                    className="chip chip-primary !px-3.5 !py-1.5"
                    onClick={async () => {
                      if (await confirmDlg(`Pay ${fmt(x.monthly)} installment for ${x.name}? (recorded as an expense)`))
                        payEmi(x, paidCount, months, isCurrent ? todayStr() : month + "-" + String(Math.min(x.due_day || 1, 28)).padStart(2, "0"));
                    }}
                  >
                    Pay {fmt(x.monthly)}
                  </button>
                )}
                <KebabMenu
                  title="EMI actions"
                  items={[
                    { Icon: Pencil, label: "Edit", onClick: () => openForm(x) },
                    { Icon: Check, label: "Mark finished", onClick: () => updateEmi({ ...x, closed_at: new Date().toISOString() }, "EMI closed ✓") },
                    { Icon: Trash2, label: "Delete", danger: true, onClick: async () => { if (await confirmDlg(`Delete "${x.name}"? Paid installments stay in History.`)) removeEmi(x.id); } },
                  ]}
                />
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className="bar-anim h-full rounded-full bg-indigo-500" style={{ width: pct + "%" }} />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>{paidCount} of {months} installments</span>
                <span>{pct}%</span>
              </div>
            </div>
          );
        })}

        {form === null ? (
          <button className="btn-secondary btn-small inline-flex items-center gap-1.5" onClick={() => openForm(null)}>
            <Plus size={14} /> Add EMI
          </button>
        ) : (
          <div className="mt-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-700/50 dark:bg-slate-800/30">
            <div className="mini-lbl !mb-2">{form.id ? "Edit EMI" : "New EMI"}</div>
            <div className="grid grid-cols-2 gap-2">
              <div className="col-span-2">
                <span className="mini-lbl">Name</span>
                <input className="inp w-full !py-2 !text-xs" placeholder="Like iPhone EMI" value={fName} onChange={(e) => setFName(e.target.value)} autoFocus />
              </div>
              <div>
                <span className="mini-lbl">Total amount (₹)</span>
                <input className="inp w-full !py-2 !text-xs font-bold" type="number" min="0" placeholder="24000" value={fTotal} onChange={(e) => setFTotal(e.target.value)} />
              </div>
              <div>
                <span className="mini-lbl">Monthly installment (₹)</span>
                <input className="inp w-full !py-2 !text-xs font-bold" type="number" min="0" placeholder="2000" value={fMonthly} onChange={(e) => setFMonthly(e.target.value)} />
              </div>
              <div>
                <span className="mini-lbl">Due day (1–31)</span>
                <input className="inp w-full !py-2 !text-xs" type="number" min="1" max="31" placeholder="15" value={fDay} onChange={(e) => setFDay(e.target.value)} />
              </div>
              <div>
                <span className="mini-lbl">Category for payments</span>
                <BucketSelect className="inp w-full !py-2 !text-xs" value={fBucket} onChange={setFBucket} />
              </div>
              <div>
                <span className="mini-lbl">Paid with</span>
                <Select
                  className="inp w-full !py-2 !text-xs"
                  value={fAccount}
                  onChange={setFAccount}
                  options={[
                    { value: "", label: "Cash / UPI" },
                    ...(accounts || []).filter((a) => !a.closed_at).map((a) => ({ value: a.id, label: a.name })),
                  ]}
                />
              </div>
            </div>
            <div className="mt-2.5 flex gap-2">
              <button className="btn !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={saveForm}>Save</button>
              <button className="btn-secondary !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={() => setForm(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>

      {finishedEmis.length > 0 && (
        <div className="card">
          <div className="card-title">Finished EMIs</div>
          {finishedEmis.map((x) => (
            <div key={x.id} className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800">
              <IconTile Icon={Check} color="#059669" size={34} iconSize={15} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{x.name}</span>
              <span className="text-[11.5px] text-slate-500 dark:text-slate-400">{fmt(x.total)} done</span>
            </div>
          ))}
        </div>
      )}

      <DebtsCard payDebt={payDebt} />
    </>
  );
}
