import { X } from "lucide-react";
import { useRef, useState } from "react";
import BucketSelect from "../components/BucketSelect.jsx";
import Select from "../components/Select.jsx";
import { TypeToggle } from "../components/RowsEditor.jsx";
import { useApp } from "../context/AppContext.jsx";
import { todayStr, uid, CREDIT_SOURCES } from "../lib/format.js";
import { SQL_SCHEMA } from "../lib/schema.js";
import { tagsSummary } from "../lib/logic.js";
import { exportBackup } from "../lib/backup.js";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

// Master list of monthly defaults (salary, rent, chit…).
// Each month you review a COPY of this list — editing that copy never changes this.
function TemplatesEditor() {
  const app = useApp();
  const { settings } = app;
  const [rows, setRows] = useState(() =>
    (settings.templates || []).map((t) => ({ ...t }))
  );

  const patch = (id, p) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const addRow = () =>
    setRows((rs) => [
      ...rs,
      { id: uid(), type: "expense", amount: "", bucket: settings.buckets[0]?.name || "", credit_source: "salary", note: "", day: 1 },
    ]);

  const save = () => {
    const clean = rows
      .map((r) => ({ ...r, amount: parseFloat(r.amount) || 0, day: Math.min(Math.max(1, Number(r.day) || 1), 31), note: (r.note || "").trim() }))
      .filter((r) => r.amount > 0);
    app.saveSettings({ ...settings, templates: clean });
    setRows(clean.map((t) => ({ ...t })));
  };

  return (
    <div className="card">
      <div className="card-title">Recurring transactions</div>
      <p className="mb-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Entries that repeat every month (salary, rent, chit…). Each month, Home will prompt you to
        review and add them. You can adjust that month's copy without changing this list.
      </p>
      {rows.length === 0 && (
        <p className="mb-2 rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500 dark:bg-slate-800/40 dark:text-slate-400">
          No recurring transactions yet. Add salary and rent to start.
        </p>
      )}
      {rows.map((r) => (
        <div
          key={r.id}
          className="mb-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700/50 dark:bg-slate-800/30"
        >
          <div className="mb-2.5 flex items-center gap-2.5">
            <TypeToggle value={r.type} onChange={(t) => patch(r.id, { type: t })} />
            <div className="flex-1" />
            <button className="icon-btn !h-7 !w-7" title="Remove" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>
              <X size={13} />
            </button>
          </div>

          <div className="relative mb-2.5">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-bold text-slate-400 dark:text-slate-500">₹</span>
            <input
              className="inp !pl-8 text-[17px] font-extrabold"
              type="number" min="0" placeholder="0"
              value={r.amount}
              onChange={(e) => patch(r.id, { amount: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mini-lbl">{r.type === "expense" ? "Category" : "Source"}</span>
              {r.type === "expense" ? (
                <BucketSelect className="inp w-full !py-2 !text-xs" value={r.bucket} onChange={(v) => patch(r.id, { bucket: v })} />
              ) : (
                <Select className="inp w-full !py-2 !text-xs" value={r.credit_source || "salary"} onChange={(v) => patch(r.id, { credit_source: v })} options={Object.entries(CREDIT_SOURCES).map(([k, v]) => ({ value: k, label: v }))} />
              )}
            </div>
            <div>
              <span className="mini-lbl">Day of month</span>
              <input
                className="inp w-full !py-2 !text-xs"
                type="number" min="1" max="31"
                value={r.day}
                onChange={(e) => patch(r.id, { day: e.target.value })}
              />
            </div>
            <div className="col-span-2">
              <span className="mini-lbl">Note</span>
              <input
                className="inp w-full !py-2 !text-xs"
                placeholder="Like rent or ramesh chit"
                value={r.note || ""}
                onChange={(e) => patch(r.id, { note: e.target.value })}
              />
            </div>
          </div>
        </div>
      ))}
      <div className="flex gap-2">
        <button className="btn-secondary btn-small" onClick={addRow}>+ Add recurring</button>
        <button className="btn btn-small" onClick={save}>Save recurring list</button>
      </div>
    </div>
  );
}

// Spend limits: one monthly cap plus per-label caps. Category caps live in the
// categories editor below (a category's budget IS its limit).
function LimitsEditor() {
  const app = useApp();
  const { settings, entries } = app;
  const [monthly, setMonthly] = useState(settings.monthlyLimit ? String(settings.monthlyLimit) : "");
  const [rows, setRows] = useState(() =>
    Object.entries(settings.labelLimits || {}).map(([label, amount]) => ({ label, amount: String(amount) }))
  );
  const known = tagsSummary(entries).map((t) => t.tag);

  const save = () => {
    const labelLimits = {};
    for (const r of rows) {
      const name = r.label.trim();
      const amt = parseFloat(r.amount) || 0;
      if (name && amt > 0) labelLimits[name] = amt;
    }
    app.saveSettings({ ...settings, monthlyLimit: parseFloat(monthly) || 0, labelLimits }, "Limits saved ✓");
  };

  return (
    <div className="card">
      <div className="card-title">Spend limits</div>
      <p className="mb-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        You'll get a warning at 80% and again when a limit is crossed, plus a confirmation before
        saving anything that would take you over. Nothing is ever blocked.
      </p>

      <span className="mini-lbl">Monthly limit (₹, 0 = none)</span>
      <input
        className="inp !py-2 !text-sm font-bold"
        type="number"
        min="0"
        placeholder="0"
        value={monthly}
        onChange={(e) => setMonthly(e.target.value)}
      />
      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        Counts day-to-day spending only, so savings, debt payments and money lent out never eat your limit.
      </p>

      <div className="mt-4">
        <span className="mini-lbl">Label limits</span>
        {rows.length === 0 && (
          <p className="mb-2 text-[11.5px] text-slate-500 dark:text-slate-400">
            No label limits yet. Useful for a trip or a habit, like food or kerala trip.
          </p>
        )}
        {rows.map((r, i) => (
          <div key={i} className="mb-2 flex items-center gap-2">
            <input
              className="inp flex-[2] !py-2 !text-xs"
              placeholder="Label, like food"
              list="limit-label-list"
              value={r.label}
              onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
            />
            <input
              className="inp flex-1 !py-2 !text-xs font-bold"
              type="number"
              min="0"
              placeholder="0"
              value={r.amount}
              onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))}
            />
            <button className="icon-btn !h-8 !w-8" title="Remove" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
              <X size={13} />
            </button>
          </div>
        ))}
        <datalist id="limit-label-list">
          {known.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </div>

      <div className="flex gap-2">
        <button className="btn-secondary btn-small" onClick={() => setRows((rs) => [...rs, { label: "", amount: "" }])}>
          + Add label limit
        </button>
        <button className="btn btn-small" onClick={save}>
          Save limits
        </button>
      </div>
    </div>
  );
}

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function Settings({ go }) {
  const app = useApp();
  const { entries, debts, settings, cloud, cloudConfigured, baked, sessionEmail } = app;
  const [buckets, setBuckets] = useState(settings.buckets.map((b) => ({ ...b, origName: b.name })));
  const [sbUrl, setSbUrl] = useState("");
  const [sbKey, setSbKey] = useState("");
  const fileRef = useRef(null);

  const setBucket = (i, patch) =>
    setBuckets((bs) => bs.map((b, j) => (j === i ? { ...b, ...patch } : b)));

  const saveBuckets = async () => {
    const clean = buckets
      .map((b) => ({ name: b.name.trim(), budget: parseFloat(b.budget) || 0 }))
      .filter((b) => b.name)
      .filter((b, i, arr) => arr.findIndex((x) => x.name === b.name) === i);
    if (!clean.length) return alertDlg("Keep at least one category");
    // renames migrate every existing transaction + recurring template
    const renames = buckets
      .filter((b) => b.origName && b.name.trim() && b.name.trim() !== b.origName)
      .map((b) => ({ from: b.origName, to: b.name.trim() }));
    if (
      renames.length &&
      !await confirmDlg(
        renames.map((r) => `"${r.from}" → "${r.to}"`).join(", ") +
          ". All existing transactions in these categories will be updated too. Continue?"
      )
    )
      return;
    if (await app.saveBucketsAndMigrate(clean, renames)) {
      setBuckets(clean.map((b) => ({ ...b, origName: b.name })));
    }
  };

  const exportCSV = () => {
    const head = "id,date,type,credit_source,bucket,sub_tag,note,amount,status,debt";
    const q = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const rows = entries.map((e) => {
      const debt = e.debt_id ? (debts.find((d) => d.id === e.debt_id) || {}).name : "";
      return [e.id, e.date, e.type, e.credit_source, e.bucket, e.sub_tag, e.note, e.amount, e.status, debt].map(q).join(",");
    });
    download(`paisa-entries-${todayStr()}.csv`, [head, ...rows].join("\n"), "text/csv");
  };

  const exportJSON = () => {
    exportBackup({ entries, debts, accounts: app.accounts || [], settings });
    app.saveSettings({ ...settings, lastBackupAt: new Date().toISOString() }, "Backup downloaded ✓");
  };

  const importJSON = (input) => {
    const f = input.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        const data = JSON.parse(r.result);
        if (!Array.isArray(data.entries)) throw new Error("Not a valid Paisa backup");
        if (!await confirmDlg(`Import ${data.entries.length} entries and ${(data.debts || []).length} debts? This REPLACES current data.`)) return;
        await app.importAll(data);
      } catch (err) {
        alertDlg("Import failed: " + err.message);
      }
      input.value = "";
    };
    r.readAsText(f);
  };

  const connect = async () => {
    const url = sbUrl.trim().replace(/\/$/, "");
    if (!/^https:\/\/.+supabase\.co$/.test(url)) return alertDlg("URL should look like https://xxxx.supabase.co");
    if (!sbKey.trim()) return alertDlg("Paste the anon public key");
    await app.connectCloud(url, sbKey.trim());
  };

  return (
    <>
      <div className="card">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="card-title !mb-0.5">Guide</div>
            <p className="text-xs text-slate-500 dark:text-slate-400">How every feature works, in one scroll</p>
          </div>
          <button className="chip chip-primary flex-none !px-4 !py-2" onClick={() => go("guide")}>
            Open guide
          </button>
        </div>
      </div>

      <LimitsEditor />

      <div className="card">
        <div className="card-title">Categories &amp; monthly budgets</div>
        <div className="mb-1 flex items-center gap-2">
          <span className="mini-lbl !mb-0 flex-[2]">Category name</span>
          <span className="mini-lbl !mb-0 flex-1">Limit (₹, 0 = none)</span>
          <span className="w-8 flex-none" />
        </div>
        {buckets.map((b, i) => (
          <div key={i} className="mb-2 flex items-center gap-2">
            <input
              className="inp flex-[2] py-2"
              placeholder="Like Groceries"
              value={b.name}
              onChange={(e) => setBucket(i, { name: e.target.value })}
            />
            <input
              className="inp flex-1 py-2"
              type="number"
              min="0"
              placeholder="0"
              title="Monthly budget (0 = none)"
              value={b.budget}
              onChange={(e) => setBucket(i, { budget: e.target.value })}
            />
            <button className="icon-btn" title="Remove category" onClick={() => setBuckets((bs) => bs.filter((_, j) => j !== i))}>
              <X size={14} />
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <button className="btn-secondary btn-small" onClick={() => setBuckets((bs) => [...bs, { name: "", budget: 0 }])}>
            + Add category
          </button>
          <button className="btn btn-small" onClick={saveBuckets}>
            Save categories
          </button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Leave budget as 0 for no limit. Budgets show warning bars on Home. Renaming a category safely
          updates all its existing transactions. Tip: use <b>"Lent out"</b> for loans you'll get back
          (tracked on the Money lent out page) and <b>"Sent out"</b> for gifts/support that won't return.
        </p>
      </div>

      <TemplatesEditor />

      <div className="card">
        <div className="card-title">Backup</div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary btn-small" onClick={exportCSV}>Export CSV</button>
          <button className="btn-secondary btn-small" onClick={exportJSON}>Export full backup (JSON)</button>
          <button className="btn-secondary btn-small" onClick={() => fileRef.current.click()}>Import backup (JSON)</button>
        </div>
        <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={(e) => importJSON(e.target)} />
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          JSON backup contains everything (entries, debts, buckets) and can restore the app fully. Export monthly and keep it in Google Drive.
        </p>
      </div>

      <div className="card">
        <div className="card-title">Sync (phone + laptop)</div>
        <p className="mb-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {cloud ? (
            <>✅ Synced to cloud as <b>{sessionEmail}</b>. Open this same page on your other device and sign in with the same email.</>
          ) : baked ? (
            "This app is pre-configured for sync. Just sign in with your email."
          ) : cloudConfigured ? (
            "Connected to Supabase but signed out."
          ) : (
            "Local mode: data lives only in this browser. Connect Supabase to sync phone + laptop."
          )}
        </p>
        {!cloud && baked ? (
          <button className="btn btn-small" onClick={app.requestAuth}>
            Sign in
          </button>
        ) : !cloud ? (
          <>
            <label className="lbl">Supabase project URL</label>
            <input className="inp" placeholder="https://xxxx.supabase.co" value={sbUrl} onChange={(e) => setSbUrl(e.target.value)} />
            <label className="lbl">Supabase anon public key</label>
            <input className="inp" placeholder="eyJ…" value={sbKey} onChange={(e) => setSbKey(e.target.value)} />
            <button className="btn btn-small" onClick={connect}>Connect</button>
            <details className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
              <summary className="cursor-pointer text-xs font-bold text-slate-600 dark:text-slate-300">
                One-time database setup (SQL), tap to view
              </summary>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Run this once in Supabase → SQL Editor (see SETUP.md):
              </p>
              <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-100 p-2.5 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap break-all dark:bg-slate-900">
                {SQL_SCHEMA}
              </pre>
              <button
                className="btn-secondary btn-small"
                onClick={() => navigator.clipboard.writeText(SQL_SCHEMA).then(() => app.notify("SQL copied ✓"))}
              >
                Copy SQL
              </button>
            </details>
          </>
        ) : (
          <>
          <div className="mb-3 space-y-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-semibold">
              <input
                type="checkbox"
                className="h-4 w-4 accent-sky-500"
                checked={settings.liveSync !== false}
                onChange={(e) => app.saveSettings({ ...settings, liveSync: e.target.checked }, e.target.checked ? "Live sync on ✓" : "Live sync off")}
              />
              Live sync across devices
              <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(updates appear without refreshing)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-semibold">
              <input
                type="checkbox"
                className="h-4 w-4 accent-sky-500"
                checked={settings.offlineQueue !== false}
                onChange={(e) => app.saveSettings({ ...settings, offlineQueue: e.target.checked }, e.target.checked ? "Offline mode on ✓" : "Offline mode off")}
              />
              Offline mode
              <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(keep changes without internet, sync later)</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary btn-small" onClick={app.signOut}>Sign out</button>
            {!baked && (
              <button
                className="btn-secondary btn-small"
                onClick={async () => {
                  if (await confirmDlg("Disconnect from cloud? This device switches to local mode (cloud data stays safe).")) app.disconnectCloud();
                }}
              >
                Disconnect &amp; use local mode
              </button>
            )}
          </div>
          </>
        )}
      </div>

      <div className="card !border-red-400/20">
        <div className="card-title !text-red-400">Danger zone</div>
        <button
          className="btn-secondary btn-small text-red-600 dark:text-red-400"
          onClick={async () => {
            if (await confirmDlg("Erase ALL local data on this device? (Cloud data is untouched.) Export a backup first!")) app.eraseLocal();
          }}
        >
          Erase local data on this device
        </button>
      </div>
    </>
  );
}
