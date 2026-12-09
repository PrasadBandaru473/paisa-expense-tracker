import { X } from "lucide-react";
import { CREDIT_SOURCES, uid, todayStr } from "../lib/format.js";
import BucketSelect from "./BucketSelect.jsx";
import Select from "./Select.jsx";

// Shared editable transaction-rows editor.
// Used by: paste-note preview, multiple-transactions add.
// row: {key, include, type, amount, bucket, credit_source, note, date, dup?, isNewBucket?}

export const emptyRow = (buckets, date) => ({
  key: uid(),
  include: true,
  type: "expense",
  amount: "",
  bucket: buckets[0]?.name || "",
  credit_source: "salary",
  note: "",
  date: date || todayStr(),
});

export const rowsToEntries = (rows) =>
  rows
    .filter((r) => r.include && parseFloat(r.amount) > 0)
    .map((r) => ({
      date: r.date || todayStr(),
      amount: parseFloat(r.amount),
      type: r.type,
      credit_source: r.type === "credit" ? r.credit_source || "salary" : undefined,
      bucket: r.type === "expense" ? r.bucket : undefined,
      note: (r.note || "").trim() || null,
    }));

export function TypeToggle({ value, onChange }) {
  return (
    <div className="flex gap-0.5 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
      <button
        onClick={() => onChange("expense")}
        className={
          "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition " +
          (value === "expense"
            ? "bg-white text-red-500 shadow-sm dark:bg-slate-900 dark:text-red-400"
            : "text-slate-500 dark:text-slate-400")
        }
      >
        − Expense
      </button>
      <button
        onClick={() => onChange("credit")}
        className={
          "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition " +
          (value === "credit"
            ? "bg-white text-emerald-600 shadow-sm dark:bg-slate-900 dark:text-emerald-400"
            : "text-slate-500 dark:text-slate-400")
        }
      >
        + Income
      </button>
    </div>
  );
}

export default function RowsEditor({ rows, setRows, buckets }) {
  const patch = (key, p) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const remove = (key) => setRows((rs) => rs.filter((r) => r.key !== key));

  return (
    <>
      {rows.map((r) => (
        <div
          key={r.key}
          className={
            "mb-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 transition dark:border-slate-700/50 dark:bg-slate-800/30 " +
            (!r.include ? "opacity-50" : "")
          }
        >
          {/* header: include + type + remove */}
          <div className="mb-2.5 flex items-center gap-2.5">
            <input
              type="checkbox"
              title="Include this transaction"
              className="h-4 w-4 flex-none cursor-pointer accent-sky-500"
              checked={r.include}
              onChange={(e) => patch(r.key, { include: e.target.checked })}
            />
            <TypeToggle value={r.type} onChange={(t) => patch(r.key, { type: t })} />
            <div className="flex-1" />
            <button className="icon-btn !h-7 !w-7" title="Remove" onClick={() => remove(r.key)}>
              <X size={13} />
            </button>
          </div>

          {/* amount */}
          <div className="relative mb-2.5">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-bold text-slate-400 dark:text-slate-500">
              ₹
            </span>
            <input
              className="inp !pl-8 text-[17px] font-extrabold"
              type="number"
              min="0"
              step="any"
              placeholder="0"
              value={r.amount}
              onChange={(e) => patch(r.key, { amount: e.target.value })}
            />
          </div>

          {/* labeled fields */}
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
              <span className="mini-lbl">Date</span>
              <input
                className="inp w-full !py-2 !text-xs"
                type="date"
                value={r.date || ""}
                onChange={(e) => patch(r.key, { date: e.target.value })}
              />
            </div>
            <div className="col-span-2">
              <span className="mini-lbl">Note</span>
              <input
                className="inp w-full !py-2 !text-xs"
                placeholder="e.g. rent, KFC, Meera"
                value={r.note || ""}
                onChange={(e) => patch(r.key, { note: e.target.value })}
              />
            </div>
          </div>

          {(r.dup || (r.isNewBucket && r.type === "expense" && !buckets.some((b) => b.name === r.bucket))) && (
            <div className="mt-2">
              {r.isNewBucket && r.type === "expense" && !buckets.some((b) => b.name === r.bucket) && (
                <span className="mr-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                  new category will be created
                </span>
              )}
              {r.dup && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-600 dark:bg-red-950 dark:text-red-400">
                  possible duplicate
                </span>
              )}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
