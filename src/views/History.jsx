import { useEffect, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import MonthBar from "../components/MonthBar.jsx";
import EntryRow, { Empty } from "../components/EntryRow.jsx";
import { CREDIT_SOURCES, monthLabel, dayLabel, fmtSigned, fmt } from "../lib/format.js";
import { inMonth, returnsByParent, isSplitReturn } from "../lib/logic.js";
import CategoryChips from "../components/CategoryChips.jsx";
import MethodChips from "../components/MethodChips.jsx";
import SourceChips from "../components/SourceChips.jsx";
import { Search, X, Trash2, ArrowLeft, Undo2, NotebookPen } from "lucide-react";

const byDateDesc = (a, b) =>
  b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || "");

export default function History({ month, setMonth, openEdit, focusId, go, preset }) {
  const { entries, settings, accounts } = useApp();
  const [buckets, setBuckets] = useState([]); // multi-select category filter
  const [methods, setMethods] = useState([]); // multi-select payment-method filter
  const [type, setType] = useState("all"); // all | expense | credit
  const [sources, setSources] = useState([]); // multi-select income-source filter
  const [query, setQuery] = useState("");
  const [archive, setArchive] = useState(null); // null | "reverted" | "bin"

  // arriving from an account card: pre-select its payment-method filter
  useEffect(() => {
    if (preset?.methods) setMethods(preset.methods);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset?.nonce]);

  const binList = entries.filter((e) => e.status === "deleted").sort(byDateDesc);
  const revertedList = entries.filter((e) => e.status === "reverted").sort(byDateDesc);

  if (archive) {
    const isBin = archive === "bin";
    const archList = isBin ? binList : revertedList;
    return (
      <>
        <div className="mb-3 mt-1 flex items-center gap-2.5">
          <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={() => setArchive(null)} title="Back to history">
            <ArrowLeft size={16} />
          </button>
          <div className="flex gap-1 rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
            <button
              onClick={() => setArchive("reverted")}
              className={
                "cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-bold transition " +
                (!isBin ? "bg-white text-sky-600 shadow-sm dark:bg-slate-900 dark:text-sky-400" : "text-slate-500 dark:text-slate-400")
              }
            >
              Reverted ({revertedList.length})
            </button>
            <button
              onClick={() => setArchive("bin")}
              className={
                "cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-bold transition " +
                (isBin ? "bg-white text-sky-600 shadow-sm dark:bg-slate-900 dark:text-sky-400" : "text-slate-500 dark:text-slate-400")
              }
            >
              Bin ({binList.length})
            </button>
          </div>
        </div>
        <p className="mb-2.5 px-1 text-[11.5px] text-slate-500 dark:text-slate-400">
          {isBin
            ? "Deleted transactions are not counted anywhere. Restore anytime."
            : "Reverted transactions are excluded from all totals. Restore to count them again."}
        </p>
        <div className="card">
          {archList.length === 0 ? (
            <Empty>{isBin ? "Bin is empty" : "No reverted transactions"}</Empty>
          ) : (
            archList.map((e) => <EntryRow key={e.id} entry={e} bin />)
          )}
        </div>
      </>
    );
  }

  let list = entries.filter((e) => inMonth(e, month) && e.status === "active");
  if (type !== "all") list = list.filter((e) => e.type === type);
  if (sources.length) list = list.filter((e) => sources.includes(e.credit_source || "other"));
  if (buckets.length) list = list.filter((e) => buckets.includes(e.bucket));
  if (methods.length) list = list.filter((e) => e.type === "expense" && methods.includes(e.account_id || "cash"));
  if (query.trim()) {
    const q = query.trim().toLowerCase();
    list = list.filter((e) =>
      ((e.note || "") + " " + (e.sub_tag || "") + " " + (e.bucket || "")).toLowerCase().includes(q)
    );
  }
  list.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || "")
  );

  // totals for the current selection (filter chips and/or search) —
  // split parents count at their NET cost, matching Insights
  const filtering = type !== "all" || sources.length > 0 || buckets.length > 0 || methods.length > 0 || !!query.trim();
  const methodNames = methods.map((m) => (m === "cash" ? "Cash / UPI" : (accounts || []).find((a) => a.id === m)?.name || "Card"));
  const retBy = returnsByParent(entries);
  const totSpent = list.reduce(
    (s, e) =>
      s + (e.type === "expense" ? Math.max(0, Number(e.amount) - (e.split_state ? retBy[e.id] || 0 : 0)) : 0),
    0
  );
  const totIn = list.reduce((s, e) => s + (e.type === "credit" && !isSplitReturn(e) ? Number(e.amount) : 0), 0);

  // group by day, newest first; each day carries its net effect
  const groups = [];
  for (const e of list) {
    const g = groups[groups.length - 1];
    if (g && g.date === e.date) g.rows.push(e);
    else groups.push({ date: e.date, rows: [e] });
  }

  return (
    <>
      <MonthBar month={month} setMonth={setMonth} />

      {/* search */}
      <div className="mb-3 flex items-center gap-2">
      <div className="relative flex-1">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6f7276]" />
        {/* titanium-white search field — the one bright block on the ink, per mockup */}
        <input
          className="inp !rounded-xl !border-transparent !bg-[#e2e8f0] !pl-10 pr-10 !text-[#131313] placeholder:!text-[#5f6570] focus:!bg-white"
          placeholder="Search transactions…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#131313]/10 text-[#131313] hover:bg-[#131313]/20"
            onClick={() => setQuery("")}
          >
            <X size={13} />
          </button>
        )}
      </div>
      <button
        className="chip-filter flex-none !py-3"
        onClick={() => go("search")}
        title="Search all months with analytics"
      >
        All months
      </button>
      </div>

      {/* category + payment-method chips — tap several to combine */}
      <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1">
        {[["all", "All"], ["expense", "Expenses"], ["credit", "Income"]].map(([v, label]) => (
          <button
            key={v}
            onClick={() => {
              setType(v);
              setBuckets([]);
              setMethods([]);
              setSources([]);
            }}
            className={"chip-filter flex-none " + (type === v ? "chip-filter-on" : "")}
          >
            {label}
          </button>
        ))}
      </div>
      {type === "credit" ? (
        <SourceChips value={sources} onChange={setSources} />
      ) : (
        <>
          <CategoryChips multi value={buckets} onChange={setBuckets} />
          <MethodChips value={methods} onChange={setMethods} />
        </>
      )}

      {/* selection totals: what the visible transactions add up to */}
      {filtering && list.length > 0 && (
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-[#e2e8f0]/10 bg-[#1c1b1b] px-4 py-3">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-[#8e9195]">
            {list.length} transaction{list.length === 1 ? "" : "s"}
            {buckets.length || methods.length || sources.length ? ` · ${[...buckets, ...methodNames, ...sources.map((k) => CREDIT_SOURCES[k] || k)].join(" + ")}` : ""}
          </span>
          <span className="text-right">
            <span className="tnum block text-[15px] font-bold text-[#e5e2e1]">{fmt(totSpent)}</span>
            {totIn > 0 && (
              <span className="tnum block font-mono text-[10.5px] font-medium text-emerald-600 dark:text-emerald-400">
                +{fmt(totIn)} received
              </span>
            )}
          </span>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="card">
          <Empty>No transactions in {monthLabel(month)}</Empty>
        </div>
      ) : (
        groups.map((g) => {
          const net = g.rows.reduce((s, e) => s + (e.type === "credit" ? 1 : -1) * Number(e.amount), 0);
          const dayNote = (settings.dayNotes || {})[g.date];
          return (
            <div key={g.date}>
              {/* day header outside the card, mockup style */}
              <div className="mb-2 mt-1 flex items-center justify-between border-b border-[#e2e8f0]/8 px-1 pb-1.5">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#8e9195]">
                  {dayLabel(g.date)}
                </span>
                <span
                  className={
                    "tnum font-mono text-[11px] font-medium " +
                    (net >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-[#8e9195]")
                  }
                >
                  {fmtSigned(net)}
                </span>
              </div>
              <div className="card">
                {dayNote && (
                  <div className="flex items-start gap-1.5 border-b border-slate-100 pb-2 text-[11.5px] italic text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <NotebookPen size={12} className="mt-0.5 flex-none text-amber-500" />
                    {dayNote}
                  </div>
                )}
                {g.rows.map((e) => (
                  <EntryRow key={e.id} entry={e} actions onEdit={openEdit} hideDate focused={e.id === focusId} />
                ))}
              </div>
            </div>
          );
        })
      )}

      <div className="mb-2 flex justify-center gap-2">
        <button
          className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-500 shadow-sm hover:text-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          onClick={() => setArchive("reverted")}
        >
          <Undo2 size={13} /> Reverted{revertedList.length ? ` (${revertedList.length})` : ""}
        </button>
        <button
          className="flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-500 shadow-sm hover:text-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          onClick={() => setArchive("bin")}
        >
          <Trash2 size={13} /> Bin{binList.length ? ` (${binList.length})` : ""}
        </button>
      </div>
    </>
  );
}
