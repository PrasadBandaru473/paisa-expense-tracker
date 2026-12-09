import { useApp } from "../context/AppContext.jsx";
import { fmt, fmtSigned, monthLabel, todayStr, dayLabel, prettyNote } from "../lib/format.js";
import {
  monthCredits,
  monthSpend,
  bucketSpend,
  monthStats,
  weekendSplit,
  topExpenses,
  consumptionEntries,
} from "../lib/logic.js";
import { bucketColor } from "../components/Icons.jsx";
import { ArrowLeft, NotebookPen } from "lucide-react";

// One screen that tells the whole month's story.
export default function MonthReport({ month, go }) {
  const { entries, settings } = useApp();
  const income = monthCredits(entries, month);
  const spent = monthSpend(entries, month);
  const net = income - spent;
  const stats = monthStats(entries, month, todayStr());
  const consumption = monthStats(consumptionEntries(entries), month, todayStr());
  const we = weekendSplit(entries, month, todayStr());
  const spend = Object.entries(bucketSpend(entries, month)).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...spend.map(([, v]) => v));
  const top = topExpenses(entries, month, 3);
  const notes = Object.entries(settings.dayNotes || {})
    .filter(([d]) => d.slice(0, 7) === month)
    .sort((a, b) => a[0].localeCompare(b[0]));

  return (
    <>
      <div className="mb-4 mt-1 flex items-center gap-2.5">
        <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={() => go("reports")} title="Back">
          <ArrowLeft size={16} />
        </button>
        <div>
          <div className="text-[15px] font-bold">Report card, {monthLabel(month)}</div>
          <div className="text-[11.5px] text-slate-500 dark:text-slate-400">the month, in one place</div>
        </div>
      </div>

      <div className="card text-center">
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <div className="mini-lbl !mb-1">Income</div>
            <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">{fmt(income)}</div>
          </div>
          <div>
            <div className="mini-lbl !mb-1">Spent</div>
            <div className="text-lg font-extrabold text-red-600 dark:text-red-400">{fmt(spent)}</div>
          </div>
          <div>
            <div className="mini-lbl !mb-1">Kept</div>
            <div className={"text-lg font-extrabold " + (net < 0 ? "text-red-600" : "")}>{fmtSigned(net)}</div>
          </div>
        </div>
        {stats.projected != null && (
          <p className="mt-3 text-[11.5px] text-slate-500 dark:text-slate-400">
            On this pace, day-to-day spending ends the month at <b>{fmt(consumption.projected)}</b>
          </p>
        )}
      </div>

      <div className="card">
        <div className="card-title">Where it went</div>
        {spend.length === 0 ? (
          <p className="py-3 text-center text-[13px] text-slate-500 dark:text-slate-400">No expenses this month</p>
        ) : (
          spend.map(([b, v]) => (
            <div key={b} className="mb-2 flex items-center gap-2.5">
              <span className="w-28 flex-none truncate text-[11.5px] font-bold text-slate-600 dark:text-slate-300">{b}</span>
              <div className="h-4 flex-1 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
                <div className="bar-anim h-full rounded-md" style={{ width: (v / maxCat) * 100 + "%", background: bucketColor(settings.buckets, b) }} />
              </div>
              <span className="w-20 flex-none text-right text-[11.5px] font-bold">{fmt(v)}</span>
              <span className="w-9 flex-none text-right text-[10.5px] text-slate-400">{spent ? Math.round((v / spent) * 100) : 0}%</span>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <div className="card-title">The days</div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
            <div className="mini-lbl !mb-1">Heaviest day</div>
            <div className="text-[15px] font-extrabold">{stats.highestDay ? fmt(stats.highestDay.amount) : fmt(0)}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{stats.highestDay ? dayLabel(stats.highestDay.date) : ""}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
            <div className="mini-lbl !mb-1">No-spend days</div>
            <div className="text-[15px] font-extrabold">{stats.noSpendDays}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">of {stats.elapsed} so far</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
            <div className="mini-lbl !mb-1">Daily average</div>
            <div className="text-[15px] font-extrabold">{fmt(stats.dailyAvg)}</div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
            <div className="mini-lbl !mb-1">Weekend share</div>
            <div className="text-[15px] font-extrabold">{we.weekendPct}%</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">of all spending</div>
          </div>
        </div>
      </div>

      {top.length > 0 && (
        <div className="card">
          <div className="card-title">Biggest hits</div>
          {top.map((e) => (
            <div key={e.id} className="flex items-center justify-between border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800">
              <span className="min-w-0 truncate text-sm font-semibold">{prettyNote(e.note) || e.bucket}</span>
              <span className="ml-3 flex-none text-sm font-bold">{fmt(e.amount)}</span>
            </div>
          ))}
        </div>
      )}

      {notes.length > 0 && (
        <div className="card">
          <div className="card-title">Your notes this month</div>
          {notes.map(([d, n]) => (
            <div key={d} className="flex items-start gap-2 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800">
              <NotebookPen size={13} className="mt-0.5 flex-none text-amber-500" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{dayLabel(d)}</div>
                <div className="text-[12.5px] italic text-slate-600 dark:text-slate-300">{n}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
