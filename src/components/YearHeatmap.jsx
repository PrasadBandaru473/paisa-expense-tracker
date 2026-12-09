import { useMemo } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, monthLabel } from "../lib/format.js";
import { spendByDate, filterBucket, filterMethod } from "../lib/logic.js";

// GitHub-style spending heatmap: 12 mini month grids, darker = heavier day
export default function YearHeatmap({ year, bucketFilter, methodFilter = [] }) {
  const { entries } = useApp();
  const map = useMemo(
    () => spendByDate(filterMethod(filterBucket(entries, bucketFilter), methodFilter)),
    [entries, bucketFilter, methodFilter]
  );
  const yearVals = Object.entries(map)
    .filter(([d]) => d.slice(0, 4) === String(year))
    .map(([, v]) => v)
    .sort((a, b) => a - b);
  if (!yearVals.length) return null;
  const q = (p) => yearVals[Math.min(yearVals.length - 1, Math.floor(yearVals.length * p))];
  const t1 = q(0.25), t2 = q(0.5), t3 = q(0.75);
  const shade = (v) => {
    if (!v) return "bg-slate-100 dark:bg-slate-800/60";
    if (v <= t1) return "bg-sky-200 dark:bg-sky-900";
    if (v <= t2) return "bg-sky-400 dark:bg-sky-700";
    if (v <= t3) return "bg-sky-600 dark:bg-sky-500";
    return "bg-sky-800 dark:bg-sky-300";
  };

  return (
    <div className="card">
      <div className="card-title">Spending heatmap {year}</div>
      <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => {
          const mm = `${year}-${String(i + 1).padStart(2, "0")}`;
          const dim = new Date(year, i + 1, 0).getDate();
          const firstDow = (new Date(year, i, 1).getDay() + 6) % 7;
          return (
            <div key={mm}>
              <div className="mb-1 text-center text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                {monthLabel(mm).split(" ")[0].slice(0, 3)}
              </div>
              <div className="grid grid-cols-7 gap-[2px]">
                {Array.from({ length: firstDow }, (_, k) => (
                  <span key={"pad" + k} />
                ))}
                {Array.from({ length: dim }, (_, d) => {
                  const date = `${mm}-${String(d + 1).padStart(2, "0")}`;
                  const v = map[date] || 0;
                  return (
                    <span
                      key={date}
                      title={`${date}: ${v ? fmt(v) : "no spend"}`}
                      className={"aspect-square rounded-[2px] " + shade(v)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
        less
        <span className="h-2.5 w-2.5 rounded-[2px] bg-slate-100 dark:bg-slate-800/60" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-sky-200 dark:bg-sky-900" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-sky-400 dark:bg-sky-700" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-sky-600 dark:bg-sky-500" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-sky-800 dark:bg-sky-300" />
        more
      </div>
    </div>
  );
}
