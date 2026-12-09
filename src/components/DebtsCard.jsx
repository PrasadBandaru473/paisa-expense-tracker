import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, prettyNote } from "../lib/format.js";
import { debtPaid, debtOutstanding } from "../lib/logic.js";
import { IconTile } from "./Icons.jsx";
import { HandCoins, Plus, Pencil, Check, RotateCcw, Trash2 } from "lucide-react";
import KebabMenu from "./KebabMenu.jsx";
import { Empty } from "./EntryRow.jsx";
import { debtGroups, owedToNames } from "../lib/collect.js";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

export default function DebtsCard({ payDebt }) {
  const { entries, debts, addDebt, updateDebt, removeDebt } = useApp();
  const [debtForm, setDebtForm] = useState(null); // null | {} (new) | {id} (edit)
  const [debtName, setDebtName] = useState("");
  const [debtAmt, setDebtAmt] = useState("");
  const [debtWho, setDebtWho] = useState("");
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
      <div className="card">
        <div className="card-title">Debts &amp; chits</div>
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
  );
}
