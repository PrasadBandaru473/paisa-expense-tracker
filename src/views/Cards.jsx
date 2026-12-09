import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, todayStr } from "../lib/format.js";
import {
  accountOutstanding,
  cardStatement,
  cardStatementHistory,
  cycleEntries,
  isAccountPayment,
  addDaysStr,
} from "../lib/logic.js";
import EntryRow, { Empty } from "../components/EntryRow.jsx";
import { PayBillPanel } from "../components/AccountsCard.jsx";
import { ArrowLeft, Banknote, Pencil } from "lucide-react";

const fmtD = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const PILL = {
  paid: ["Paid", "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"],
  partial: ["Part paid", "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"],
  unpaid: ["Unpaid", "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"],
  overdue: ["Overdue", "bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"],
  none: ["No bill", "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"],
};

// One card at a time: current bill, what's not billed yet, past bills, this cycle's swipes.
export default function Cards({ go, accountId, editAccount }) {
  const { entries, accounts } = useApp();
  const list = (accounts || []).filter((a) => !a.closed_at);
  const [selId, setSelId] = useState(accountId);
  const [paying, setPaying] = useState(false);
  const a = list.find((x) => x.id === selId) || list[0];
  const today = todayStr();

  const header = (
    <div className="mb-4 mt-1 flex items-center gap-2.5">
      <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={() => go("home")} title="Back">
        <ArrowLeft size={16} />
      </button>
      <div className="flex-1 text-[15px] font-bold">Cards</div>
    </div>
  );
  if (!a)
    return (
      <>
        {header}
        <div className="card">
          <Empty>No cards yet. Add one on Home under Cards &amp; Pay Later.</Empty>
        </div>
      </>
    );

  const out = accountOutstanding(entries, a);
  const pct = a.credit_limit ? Math.round(Math.min(100, (Math.max(0, out) / a.credit_limit) * 100)) : null;
  const overLimit = a.credit_limit && out > a.credit_limit;
  const st = cardStatement(entries, a, today);
  // payments after a bill date, up to today
  const paidAfter = (date) =>
    cycleEntries(entries, a, addDaysStr(date, 1), today)
      .filter(isAccountPayment)
      .reduce((s, e) => s + Number(e.amount), 0);
  const pastLabel = (h) =>
    h.billed === 0
      ? "No bill"
      : h.onTime
        ? "Paid on time"
        : h.dueDate && h.dueDate >= today
          ? "Not due yet"
          : paidAfter(h.statementDate) >= h.billed
            ? "Paid late"
            : "Unpaid";

  return (
    <>
      {header}

      {list.length > 1 && (
        <div className="mb-4 flex gap-2 overflow-x-auto">
          {list.map((x) => (
            <button
              key={x.id}
              className={"chip-filter flex-none " + (x.id === a.id ? "chip-filter-on" : "")}
              onClick={() => {
                setSelId(x.id);
                setPaying(false);
              }}
            >
              {x.name}
            </button>
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-title">{a.name}</div>
        <div className="mini-lbl !mb-0.5">Outstanding</div>
        <div className={"tnum text-[22px] font-bold leading-tight " + (out < 0 ? "text-emerald-600 dark:text-emerald-400" : "text-[#e5e2e1]")}>
          {out < 0 ? `+${fmt(out)}` : fmt(out)}
        </div>
        {a.credit_limit ? (
          <>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={"bar-anim h-full rounded-full " + (overLimit || pct >= 80 ? "bg-red-400" : "bg-[#e2e8f0]")}
                style={{ width: pct + "%" }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className={overLimit ? "text-red-500" : ""}>{overLimit ? "over limit!" : `${pct}% of limit used`}</span>
              <span>{fmt(a.credit_limit)} limit</span>
            </div>
          </>
        ) : null}
        {!st && (
          <>
            <p className="mb-2 mt-3 text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
              Set the day the bill is generated and the day payment is due to see each bill here.
            </p>
            <button className="btn-secondary btn-small inline-flex items-center gap-1.5" onClick={() => editAccount(a.id)}>
              <Pencil size={14} /> Set bill and due days
            </button>
          </>
        )}
      </div>

      {st && (
        <>
          <div className="card">
            <div className="mb-3 flex items-center justify-between">
              <div className="card-title !mb-0">Current bill</div>
              <span className={"rounded-full px-2.5 py-1 text-[10.5px] font-bold " + PILL[st.status][1]}>{PILL[st.status][0]}</span>
            </div>
            <div className="mb-3 text-[11.5px] text-slate-500 dark:text-slate-400">
              Bill period {fmtD(st.cycle.from)} – {fmtD(st.cycle.to)}
            </div>
            {[
              ["Billed", fmt(st.billed)],
              [
                "Due",
                st.dueDate
                  ? fmtD(st.dueDate) +
                    (st.remaining > 0
                      ? st.daysLeft < 0
                        ? ` · overdue by ${-st.daysLeft} day${st.daysLeft === -1 ? "" : "s"}`
                        : st.daysLeft === 0
                          ? " · today"
                          : ` · ${st.daysLeft} day${st.daysLeft === 1 ? "" : "s"} left`
                      : "")
                  : "no due day set",
              ],
              ["Paid so far", fmt(st.paidSince)],
              ["Remaining", fmt(st.remaining)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-slate-100 py-2 text-sm last:border-b-0 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">{k}</span>
                <span className={"tnum font-bold " + (k === "Due" && st.status === "overdue" ? "text-red-500" : "")}>{v}</span>
              </div>
            ))}
            {st.remaining > 0 && !paying && (
              <button className="chip chip-primary mt-3 !px-4 !py-2" onClick={() => setPaying(true)}>
                <Banknote size={13} /> Pay bill
              </button>
            )}
            {paying && <PayBillPanel account={a} out={out} amount={st.remaining} onClose={() => setPaying(false)} />}
          </div>

          <div className="card">
            <div className="card-title">Since the bill</div>
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="mini-lbl !mb-0.5">Not billed yet</div>
                <div className="tnum text-[22px] font-bold leading-tight text-[#e5e2e1]">{fmt(st.unbilled)}</div>
              </div>
              <span className="text-[11.5px] text-slate-500 dark:text-slate-400">next bill {fmtD(st.nextStatement)}</span>
            </div>
          </div>

          <div className="card">
            <div className="card-title">Past bills</div>
            {cardStatementHistory(entries, a, today).map((h) => {
              const label = pastLabel(h);
              return (
                <div key={h.statementDate} className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{fmtD(h.statementDate)}</div>
                    <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
                      {h.dueDate ? `due ${fmtD(h.dueDate)} · ` : ""}
                      <span className={label === "Unpaid" ? "text-red-500" : label === "Paid late" ? "text-amber-500" : ""}>{label}</span>
                    </div>
                  </div>
                  <span className="tnum text-sm font-bold">{fmt(h.billed)}</span>
                </div>
              );
            })}
          </div>

          <div className="card">
            <div className="card-title">This cycle</div>
            {(() => {
              const rows = cycleEntries(entries, a, addDaysStr(st.statementDate, 1), today);
              return rows.length ? rows.map((e) => <EntryRow key={e.id} entry={e} />) : <Empty>Nothing since the last bill.</Empty>;
            })()}
          </div>
        </>
      )}
    </>
  );
}
