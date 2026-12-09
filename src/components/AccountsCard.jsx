import { useEffect, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, todayStr } from "../lib/format.js";
import { accountOutstanding, cardStatement } from "../lib/logic.js";
import { IconTile } from "./Icons.jsx";
import KebabMenu from "./KebabMenu.jsx";
import Select from "./Select.jsx";
import { CreditCard, Clock, Plus, Pencil, Trash2, Banknote, ShoppingCart, List } from "lucide-react";
import SectionHead from "./SectionHead.jsx";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

const KIND_LABEL = { credit_card: "Credit card", pay_later: "Pay later" };
const fmtD = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// short bill line for a card with a bill generation day
export const billLine = (st) => {
  const unbilled = st.unbilled > 0 ? ` · ${fmt(st.unbilled)} unbilled` : "";
  if (st.status === "overdue") return `Overdue ${fmt(st.remaining)} since ${fmtD(st.dueDate)}`;
  if (st.remaining > 0) return `Bill ${fmt(st.remaining)}${st.dueDate ? ` due ${fmtD(st.dueDate)}` : ""}${unbilled}`;
  return (st.status === "paid" ? "Bill paid" : "No bill") + unbilled;
};

// bill payment panel: cash goes out, dues go down
export function PayBillPanel({ account, out, amount, onClose }) {
  const { payAccountBill } = useApp();
  const [payAmt, setPayAmt] = useState(String(amount));
  const [payDate, setPayDate] = useState(todayStr());
  const doPay = async () => {
    const amt = parseFloat(payAmt);
    if (!(amt > 0)) return alertDlg("Enter the payment amount");
    if (amt > out && !await confirmDlg(`That's more than the ${fmt(out)} due. Record anyway?`)) return;
    if (await payAccountBill(account.id, amt, payDate || todayStr())) onClose();
  };
  return (
    <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
      <span className="mini-lbl">Bill payment: cash goes out, dues go down, not counted as spending</span>
      <div className="mt-1 flex items-center gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500">₹</span>
          <input
            className="inp w-full !py-2 !pl-7 !text-sm font-bold"
            type="number" min="0"
            value={payAmt}
            onChange={(e) => setPayAmt(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && doPay()}
            autoFocus
          />
        </div>
        <input
          className="inp w-[8.5rem] flex-none !py-2 !text-xs"
          type="date"
          max={todayStr()}
          value={payDate}
          onChange={(e) => setPayDate(e.target.value)}
        />
      </div>
      <div className="mt-2 flex gap-2">
        <button className="chip chip-primary !px-4 !py-2" onClick={doPay}>Record</button>
        <button className="chip !px-3 !py-2" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

// Credit cards & pay-later accounts: swipes count as spending immediately,
// cash only moves when you pay the bill.
export default function AccountsCard({ go, onAddSpend, onOpenInfo, onOpenCards, editId }) {
  const app = useApp();
  const { entries, accounts, addAccount, updateAccount, removeAccount } = app;
  const list = accounts || [];
  const [form, setForm] = useState(null); // null | {} (new) | {id} (edit)
  const [fName, setFName] = useState("");
  const [fKind, setFKind] = useState("credit_card");
  const [fLimit, setFLimit] = useState("");
  const [fDay, setFDay] = useState("");
  const [fStmt, setFStmt] = useState("");
  const [payFor, setPayFor] = useState(null); // account id with pay panel open

  const openForm = (a) => {
    setForm(a ? { id: a.id } : {});
    setFName(a ? a.name : "");
    setFKind(a ? a.kind : "credit_card");
    setFLimit(a && a.credit_limit ? String(a.credit_limit) : "");
    setFDay(a && a.bill_day ? String(a.bill_day) : "");
    setFStmt(a && a.statement_day ? String(a.statement_day) : "");
  };

  // opened from the Cards page to set the bill and due days
  useEffect(() => {
    const a = editId && list.find((x) => x.id === editId);
    if (a) openForm(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const saveForm = async () => {
    if (!fName.trim()) return alertDlg("Give the account a name");
    const fields = {
      name: fName.trim(),
      kind: fKind,
      credit_limit: parseFloat(fLimit) || null,
      bill_day: Math.min(31, Math.max(1, parseInt(fDay))) || null,
      statement_day: Math.min(31, Math.max(1, parseInt(fStmt))) || null,
    };
    const ok = form?.id
      ? await updateAccount({ ...list.find((x) => x.id === form.id), ...fields }, "Account updated ✓")
      : await addAccount(fields);
    if (ok) setForm(null);
  };

  const onDelete = async (a, out) => {
    const warn = out !== 0 ? ` It still shows ${fmt(out)} outstanding. Its transactions stay in History.` : "";
    if (!await confirmDlg(`Delete "${a.name}"?${warn}`)) return;
    removeAccount(a.id);
  };

  if (!list.length && form === null) {
    return (
      <div className="card">
        <div className="card-title">Cards &amp; Pay Later</div>
        <p className="mb-2 text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
          Add your credit cards and pay-later accounts. Their spends count in your insights immediately.
          Cash only moves when you pay the bill.
        </p>
        <button className="btn-secondary btn-small inline-flex items-center gap-1.5" onClick={() => openForm(null)}>
          <Plus size={14} /> Add card / pay later
        </button>
      </div>
    );
  }

  return (
    <>
    <SectionHead action="See all" onAction={() => onOpenCards(null)}>Cards &amp; Pay Later</SectionHead>
    <div className="card">
      {list.map((a) => {
        const out = accountOutstanding(entries, a);
        const st = cardStatement(entries, a, todayStr());
        const overLimit = a.credit_limit && out > a.credit_limit;
        const pct = a.credit_limit ? Math.round(Math.min(100, (Math.max(0, out) / a.credit_limit) * 100)) : null;
        return (
          <div key={a.id} className="mb-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 last:mb-0 dark:border-slate-700/50 dark:bg-slate-800/30">
            <div className="flex items-center gap-3">
              {/* tap the account itself → its bills on the Cards page */}
              <button
                type="button"
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                onClick={() => onOpenCards(a.id)}
                title="View this card's bills"
              >
                <IconTile Icon={a.kind === "pay_later" ? Clock : CreditCard} size={40} iconSize={18} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{a.name}</span>
                  <span className="mt-0.5 block text-[11.5px] text-slate-500 dark:text-slate-400">
                    {KIND_LABEL[a.kind] || a.kind}
                    {st ? ` · ${billLine(st)}` : a.bill_day ? ` · bill due ~${a.bill_day}${["st", "nd", "rd"][a.bill_day - 1] || "th"} of month` : ""}
                  </span>
                </span>
              </button>
              <KebabMenu
                title="Account actions"
                items={[
                  { Icon: ShoppingCart, label: "Add spend", onClick: () => onAddSpend(a.id) },
                  { Icon: List, label: "Transactions", onClick: () => onOpenInfo(a.id) },
                  { Icon: Pencil, label: "Edit", onClick: () => openForm(a) },
                  { Icon: Trash2, label: "Delete", danger: true, onClick: () => onDelete(a, out) },
                ]}
              />
            </div>

            <div className="mt-3.5 flex items-end justify-between gap-3">
              <div>
                <div className="mini-lbl !mb-0.5">Outstanding</div>
                <div className={"tnum text-[22px] font-bold leading-tight " + (out < 0 ? "text-emerald-600 dark:text-emerald-400" : "text-[#e5e2e1]")}>
                  {out < 0 ? `+${fmt(out)}` : fmt(out)}
                </div>
              </div>
              {out > 0 && payFor !== a.id && (
                <button
                  className="chip chip-primary !px-4 !py-2"
                  onClick={() => setPayFor(a.id)}
                >
                  <Banknote size={13} /> Record bill
                </button>
              )}
            </div>

            {payFor === a.id && (
              <PayBillPanel account={a} out={out} amount={st?.remaining > 0 ? st.remaining : out} onClose={() => setPayFor(null)} />
            )}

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
          </div>
        );
      })}

      {form === null ? (
        <button className="btn-secondary btn-small inline-flex items-center gap-1.5" onClick={() => openForm(null)}>
          <Plus size={14} /> Add card / pay later
        </button>
      ) : (
        <div className="mt-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-700/50 dark:bg-slate-800/30">
          <div className="mini-lbl !mb-2">{form.id ? "Edit account" : "New card / pay later"}</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mini-lbl">Name</span>
              <input className="inp w-full !py-2 !text-xs" placeholder="e.g. HDFC Credit Card" value={fName} onChange={(e) => setFName(e.target.value)} autoFocus />
            </div>
            <div>
              <span className="mini-lbl">Type</span>
              <Select
                className="inp w-full !py-2 !text-xs"
                value={fKind}
                onChange={setFKind}
                options={[
                  { value: "credit_card", label: "Credit card" },
                  { value: "pay_later", label: "Pay later" },
                ]}
              />
            </div>
            <div>
              <span className="mini-lbl">Limit (₹, optional)</span>
              <input className="inp w-full !py-2 !text-xs" type="number" min="0" placeholder="0" value={fLimit} onChange={(e) => setFLimit(e.target.value)} />
            </div>
            <div>
              <span className="mini-lbl">Bill generated on (day)</span>
              <input className="inp w-full !py-2 !text-xs" type="number" min="1" max="31" placeholder="28" value={fStmt} onChange={(e) => setFStmt(e.target.value)} />
            </div>
            <div>
              <span className="mini-lbl">Payment due on (day)</span>
              <input className="inp w-full !py-2 !text-xs" type="number" min="1" max="31" placeholder="15" value={fDay} onChange={(e) => setFDay(e.target.value)} />
            </div>
          </div>
          <div className="mt-2.5 flex gap-2">
            <button className="btn !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={saveForm}>Save</button>
            <button className="btn-secondary !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
