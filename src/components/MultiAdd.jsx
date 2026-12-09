import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import RowsEditor, { emptyRow, rowsToEntries } from "./RowsEditor.jsx";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

// Manual multi-entry form: several rows at once, confirm to add all.
export default function MultiAdd({ go }) {
  const app = useApp();
  const { settings, importEntries } = app;
  const [rows, setRows] = useState(() => [emptyRow(settings.buckets), emptyRow(settings.buckets), emptyRow(settings.buckets)]);

  const save = async () => {
    const list = rowsToEntries(rows);
    if (!list.length) return alertDlg("Fill in at least one row with an amount");
    const ok = await importEntries(list, []);
    if (ok) go("home");
  };

  const count = rows.filter((r) => r.include && parseFloat(r.amount) > 0).length;

  return (
    <div className="card">
      <div className="card-title">Add multiple transactions</div>
      <RowsEditor rows={rows} setRows={setRows} buckets={settings.buckets} />
      <button className="btn-secondary btn-small" onClick={() => setRows((rs) => [...rs, emptyRow(settings.buckets)])}>
        + Add row
      </button>
      <button className="btn mt-4" onClick={save}>
        Add {count} transaction{count === 1 ? "" : "s"}
      </button>
    </div>
  );
}
