import { useState } from "react";
import BucketSelect from "../components/BucketSelect.jsx";
import Select from "../components/Select.jsx";
import { TypeToggle } from "../components/RowsEditor.jsx";
import { useApp } from "../context/AppContext.jsx";
import { monthLabel, uid } from "../lib/format.js";
import { CREDIT_SOURCES } from "../lib/format.js";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

const dayToDate = (month, day) => {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  const d = Math.min(Math.max(1, Number(day) || 1), last);
  return month + "-" + String(d).padStart(2, "0");
};

// Review screen: this month's copy of the default list.
// Edits here affect ONLY this month — the master list in Settings is untouched.
export default function DefaultsReview({ month, go }) {
  const app = useApp();
  const { settings, applyDefaults } = app;
  const [rows, setRows] = useState(() =>
    (settings.templates || []).map((t) => ({ ...t, key: uid(), include: true }))
  );

  const patch = (key, p) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const addRow = () =>
    setRows((rs) => [
      ...rs,
      {
        key: uid(),
        include: true,
        type: "expense",
        amount: "",
        bucket: settings.buckets[0]?.name || "",
        credit_source: "salary",
        note: "",
        day: 1,
      },
    ]);

  const confirm = async () => {
    const chosen = rows.filter((r) => r.include && parseFloat(r.amount) > 0);
    if (!chosen.length) return alertDlg("Nothing selected. Use Skip if you don't want defaults this month.");
    const list = chosen.map((r) => ({
      date: dayToDate(month, r.day),
      amount: parseFloat(r.amount),
      type: r.type,
      credit_source: r.type === "credit" ? r.credit_source || "salary" : undefined,
      bucket: r.type === "expense" ? r.bucket : undefined,
      note: (r.note || "").trim() || null,
    }));
    if (await applyDefaults(month, list)) go("home");
  };

  const skip = async () => {
    if (await applyDefaults(month, [])) go("home");
  };

  return (
    <div className="card">
      <div className="card-title">Recurring, {monthLabel(month)}</div>
      <p className="mb-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Check what applies this month. Changes here affect <b>only {monthLabel(month)}</b>. Your saved
        default list stays as-is (edit that in Settings).
      </p>

      {rows.map((r) => (
        <div
          key={r.key}
          className={
            "mb-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 transition dark:border-slate-700/50 dark:bg-slate-800/30 " +
            (!r.include ? "opacity-50" : "")
          }
        >
          <div className="mb-2.5 flex items-center gap-2.5">
            <input
              type="checkbox"
              title="Include this transaction"
              className="h-4 w-4 flex-none cursor-pointer accent-sky-500"
              checked={r.include}
              onChange={(e) => patch(r.key, { include: e.target.checked })}
            />
            <TypeToggle value={r.type} onChange={(t) => patch(r.key, { type: t })} />
          </div>

          <div className="relative mb-2.5">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-bold text-slate-400 dark:text-slate-500">
              ₹
            </span>
            <input
              className="inp !pl-8 text-[17px] font-extrabold"
              type="number"
              min="0"
              placeholder="0"
              value={r.amount}
              onChange={(e) => patch(r.key, { amount: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mini-lbl">{r.type === "expense" ? "Category" : "Source"}</span>
              {r.type === "expense" ? (
                <BucketSelect
                  className="inp w-full !py-2 !text-xs"
                  value={r.bucket}
                  onChange={(v) => patch(r.key, { bucket: v })}
                />
              ) : (
                <Select
                  className="inp w-full !py-2 !text-xs"
                  value={r.credit_source || "salary"}
                  onChange={(v) => patch(r.key, { credit_source: v })}
                  options={Object.entries(CREDIT_SOURCES).map(([k, v]) => ({ value: k, label: v }))}
                />
              )}
            </div>
            <div>
              <span className="mini-lbl">Day of month</span>
              <input
                className="inp w-full !py-2 !text-xs"
                type="number"
                min="1"
                max="31"
                value={r.day}
                onChange={(e) => patch(r.key, { day: e.target.value })}
              />
            </div>
            <div className="col-span-2">
              <span className="mini-lbl">Note</span>
              <input
                className="inp w-full !py-2 !text-xs"
                placeholder="e.g. rent, ramesh chit"
                value={r.note || ""}
                onChange={(e) => patch(r.key, { note: e.target.value })}
              />
            </div>
          </div>
        </div>
      ))}

      <button className="btn-secondary btn-small" onClick={addRow}>
        + Add extra transaction for this month
      </button>

      <button className="btn mt-4" onClick={confirm}>
        {((n) => `Add ${n} transaction${n === 1 ? "" : "s"} to `)(rows.filter((r) => r.include && parseFloat(r.amount) > 0).length)}
        {monthLabel(month)}
      </button>
      <button className="btn-secondary mt-2.5" onClick={skip}>
        Skip, none for this month
      </button>
    </div>
  );
}
