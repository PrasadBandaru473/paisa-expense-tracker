import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { parseNote } from "../lib/parse.js";
import { thisMonth, todayStr, monthLabel, uid } from "../lib/format.js";
import { inMonth } from "../lib/logic.js";
import RowsEditor, { emptyRow, rowsToEntries } from "./RowsEditor.jsx";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

const PLACEHOLDER = `Paste your note, e.g.

Month July
Total credit - 1,00,000
Needs - 11,000 (rent)
Savings - 27,200 (ramesh chit)
Debt clear - 4,000 (vikram) + 6500 (amazon pay)
Sent out - 10,000 (Meera) + 1,000 (Ravi)`;

export default function PasteImport({ go }) {
  const app = useApp();
  const { entries, settings, importEntries } = app;
  const [text, setText] = useState("");
  const [rows, setRows] = useState(null);
  const [meta, setMeta] = useState(null); // {month, skipped}

  const isDuplicate = (item, month) =>
    entries.some(
      (e) =>
        e.status === "active" &&
        inMonth(e, month) &&
        e.type === item.type &&
        Number(e.amount) === item.amount &&
        (e.note || "").toLowerCase() === (item.note || "").toLowerCase() &&
        (item.type === "credit" || e.bucket === item.bucket)
    );

  const doParse = () => {
    const { month, items, skipped } = parseNote(text, settings.buckets, thisMonth());
    const date = month === thisMonth() ? todayStr() : month + "-01";
    setRows(
      items.map((item) => {
        const dup = isDuplicate(item, month);
        return {
          key: uid(),
          include: !dup,
          type: item.type,
          amount: String(item.amount),
          bucket: item.bucket || settings.buckets[0]?.name || "",
          credit_source: item.credit_source || "salary",
          note: item.note || "",
          date,
          dup,
          isNewBucket: item.isNewBucket,
        };
      })
    );
    setMeta({ month, skipped });
  };

  const doImport = async () => {
    const list = rowsToEntries(rows);
    if (!list.length) return alertDlg("Nothing selected to import");
    const newBuckets = [
      ...new Set(
        rows
          .filter((r) => r.include && r.type === "expense" && parseFloat(r.amount) > 0)
          .map((r) => r.bucket)
          .filter((b) => b && !settings.buckets.some((x) => x.name === b))
      ),
    ];
    const ok = await importEntries(list, newBuckets);
    if (ok) {
      setText("");
      setRows(null);
      setMeta(null);
      go("home");
    }
  };

  return (
    <div className="card">
      <div className="card-title">Paste your monthly note</div>
      <textarea
        className="inp min-h-[170px] font-mono text-[13px] leading-relaxed"
        placeholder={PLACEHOLDER}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button className="btn btn-small mt-2" onClick={doParse} disabled={!text.trim()}>
        Preview
      </button>

      {rows && (
        <div className="mt-4">
          <div className="card-title">
            {rows.length} transactions for {monthLabel(meta.month)}. Check and edit before adding
          </div>
          <RowsEditor rows={rows} setRows={setRows} buckets={settings.buckets} />
          <button
            className="btn-secondary btn-small"
            onClick={() =>
              setRows((rs) => [...rs, emptyRow(settings.buckets, meta.month === thisMonth() ? todayStr() : meta.month + "-01")])
            }
          >
            + Add another transaction
          </button>

          {meta.skipped.length > 0 && (
            <div className="mt-3 rounded-xl bg-slate-100 p-3 text-xs leading-relaxed text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <b>Skipped lines:</b>
              {meta.skipped.map((s, i) => (
                <div key={i} className="mt-1">
                  "{s.line}": {s.reason}
                </div>
              ))}
            </div>
          )}

          <button className="btn mt-4" onClick={doImport}>
            {((n) => `Add ${n} transaction${n === 1 ? "" : "s"}`)(rows.filter((r) => r.include && parseFloat(r.amount) > 0).length)}
          </button>
        </div>
      )}
    </div>
  );
}
