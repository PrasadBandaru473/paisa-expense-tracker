import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, monthLabel, shortMonth } from "../lib/format.js";
import { searchEntries, searchStats } from "../lib/logic.js";
import EntryRow, { Empty } from "../components/EntryRow.jsx";
import { Search, ArrowLeft, X } from "lucide-react";

// Search every month at once — the results header IS the analytics.
export default function SearchAll({ go }) {
  const { entries, navGo } = useApp();
  const [q, setQ] = useState("");
  const hits = useMemo(() => searchEntries(entries, q), [entries, q]);
  const stats = useMemo(() => searchStats(entries, hits), [entries, hits]);
  const maxMonth = Math.max(1, ...stats.byMonth.map(([, v]) => v));

  // group hits by month for scannable results
  const groups = [];
  for (const e of hits) {
    const m = e.date.slice(0, 7);
    const g = groups[groups.length - 1];
    if (g && g.month === m) g.rows.push(e);
    else groups.push({ month: m, rows: [e] });
  }

  return (
    <>
      <div className="mb-4 mt-1 flex items-center gap-2.5">
        <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={() => go("history")} title="Back">
          <ArrowLeft size={16} />
        </button>
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            className="inp rounded-full !border-transparent bg-white !pl-10 pr-10 shadow-sm dark:bg-slate-900"
            placeholder="Search notes, labels, categories or amounts…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
          {q && (
            <button
              className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
              onClick={() => setQ("")}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {!q.trim() ? (
        <div className="card">
          <Empty>
            Type anything: <b>kfc</b>, <b>meera</b>, <b>kerala trip</b>, or an amount like <b>11000</b>.
            Results come with their own analytics.
          </Empty>
        </div>
      ) : hits.length === 0 ? (
        <div className="card">
          <Empty>No matches for "{q.trim()}" in any month.</Empty>
        </div>
      ) : (
        <>
          {/* analytics over the matches */}
          <div className="card">
            <div className="card-title">"{q.trim()}" and what it costs you</div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
                <div className="mini-lbl !mb-1">Total spent</div>
                <div className="text-[17px] font-extrabold leading-tight">{fmt(stats.total)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
                <div className="mini-lbl !mb-1">Times</div>
                <div className="text-[17px] font-extrabold leading-tight">{stats.count}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
                <div className="mini-lbl !mb-1">Avg / expense</div>
                <div className="text-[17px] font-extrabold leading-tight">{fmt(stats.avg)}</div>
              </div>
            </div>

            {stats.byMonth.length > 1 && (
              <>
                <div className="mini-lbl !mb-1.5 mt-4">Month by month</div>
                {stats.byMonth.map(([m, v]) => (
                  <div key={m} className="mb-1.5 flex items-center gap-2.5">
                    <span className="w-16 flex-none text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {shortMonth(m)} {m.slice(2, 4)}
                    </span>
                    <div className="h-4 flex-1 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
                      <div className="bar-anim h-full rounded-md bg-sky-500/80" style={{ width: (v / maxMonth) * 100 + "%" }} />
                    </div>
                    <span className="w-20 flex-none text-right text-[11.5px] font-bold">{fmt(v)}</span>
                  </div>
                ))}
              </>
            )}

            {stats.byBucket.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {stats.byBucket.map(([b, v]) => (
                  <span key={b} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {b} · {fmt(v)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* results, grouped by month; tap a row to open it in History */}
          {groups.map((g) => (
            <div key={g.month} className="card">
              <div className="border-b border-slate-100 pb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {monthLabel(g.month)}
              </div>
              {g.rows.map((e) => (
                <div key={e.id} className="cursor-pointer" onClick={() => navGo("openParent", e.id)} title="Open in History">
                  <EntryRow entry={e} />
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </>
  );
}
