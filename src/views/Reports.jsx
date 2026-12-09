import { useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import MonthBar from "../components/MonthBar.jsx";
import EntryRow, { Empty } from "../components/EntryRow.jsx";
import { fmt, fmtSigned, shortMonth, todayStr, dayLabel, prettyNote } from "../lib/format.js";
import {
  bucketSpend, cumulativeDaily, monthlyTotals, topExpenses, yearTotals, bucketSpendYear, yearSummary, incomeBySource,
  addDaysStr, weekStart, rangeTotals, bucketSpendRange, topExpensesRange, entriesOnDay, weekDailySeries, weekdaySpend, monthStats,
  weekendSplit, spendByDate, tagsSummary, tagStats, proposeDistribution, lastNDaysSeries, filterBucket, filterMethod, consumptionEntries, spendByMethod, anomalyCallouts, netWorthSeries,
} from "../lib/logic.js";
import { useApp as useAppCtx } from "../context/AppContext.jsx";
import { CREDIT_SOURCES } from "../lib/format.js";
import { ChevronLeft, ChevronRight, ChevronDown, Plane } from "lucide-react";
import CalendarPicker from "../components/CalendarPicker.jsx";
import CategoryChips from "../components/CategoryChips.jsx";
import MethodChips from "../components/MethodChips.jsx";
import { bucketColor, PALETTE } from "../components/Icons.jsx";
import DonutChart from "../components/DonutChart.jsx";
import YearHeatmap from "../components/YearHeatmap.jsx";
import { confirmDlg, alertDlg } from "../lib/dialog.js";
import {
  ResponsiveContainer,
  Tooltip,
  Legend,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
} from "recharts";

const tooltipStyle = {
  contentStyle: {
    borderRadius: 12,
    border: "1px solid rgba(128,128,128,.25)",
    background: "var(--tt-bg, #fff)",
    color: "var(--tt-fg, #0f172a)",
    fontSize: 13,
  },
  itemStyle: { color: "var(--tt-fg, #0f172a)" },
  labelStyle: { color: "var(--tt-fg, #0f172a)" },
};
const axisTick = { fontSize: 11, fill: "#6f7276" };
const compact = (v) => (v >= 100000 ? (v / 100000).toFixed(1) + "L" : v >= 1000 ? Math.round(v / 1000) + "k" : v);

export default function Reports({ month, setMonth, reportTarget, go: goView }) {
  const [mode, setMode] = useState("month"); // "day" | "week" | "month" | "year"
  const [bucketFilter, setBucketFilter] = useState([]); // multi-select category filter shared across period tabs
  const [methodFilter, setMethodFilter] = useState([]); // multi-select payment-method filter (cash / account ids)

  // jump requests from split panels ("view this day/week/month")
  useEffect(() => {
    if (!reportTarget) return;
    setMode(reportTarget.mode);
    if (reportTarget.mode === "month" && reportTarget.date) setMonth(reportTarget.date.slice(0, 7));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportTarget?.nonce]);

  return (
    <>
      <div className="mb-4 mt-1 flex gap-1 rounded-full border border-[#e2e8f0]/10 bg-[#1c1b1b] p-1">
        {[
          ["day", "Day"],
          ["week", "Week"],
          ["month", "Month"],
          ["year", "Year"],
        ].map(([m, label]) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={
              "flex-1 cursor-pointer rounded-full py-2 font-mono text-[12px] font-medium uppercase tracking-[0.05em] transition " +
              (mode === m ? "bg-[#353534] text-[#e5e2e1]" : "text-[#8e9195] hover:text-[#c5c6cb]")
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* trips are groupings, not time periods — separate entry point */}
      <button
        onClick={() => setMode(mode === "tags" ? "month" : "tags")}
        className={
          "chip-filter mb-4 !flex w-full items-center justify-center gap-2 !py-2.5 " +
          (mode === "tags" ? "chip-filter-on" : "")
        }
      >
        <Plane size={14} /> Labels
      </button>
      {mode !== "tags" && <CategoryChips multi value={bucketFilter} onChange={setBucketFilter} />}
      {mode !== "tags" && <MethodChips value={methodFilter} onChange={setMethodFilter} />}

      {mode === "day" && (
        <DayInsights key={reportTarget?.nonce || "d"} initialDate={reportTarget?.mode === "day" ? reportTarget.date : undefined} bucketFilter={bucketFilter} methodFilter={methodFilter} />
      )}
      {mode === "week" && (
        <WeekInsights key={reportTarget?.nonce || "w"} initialDate={reportTarget?.mode === "week" ? reportTarget.date : undefined} bucketFilter={bucketFilter} methodFilter={methodFilter} />
      )}
      {mode === "month" && <MonthReports month={month} setMonth={setMonth} bucketFilter={bucketFilter} methodFilter={methodFilter} goView={goView} />}
      {mode === "year" && <YearReports month={month} bucketFilter={bucketFilter} methodFilter={methodFilter} />}
      {mode === "tags" && <TagInsights />}
    </>
  );
}

// shared ‹ label › navigator — tap the label to open a calendar
function RangeNav({ label, onPrev, onNext, onLabelClick, calOpen }) {
  return (
    <div className="mb-5 flex items-center justify-center gap-3.5">
      <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={onPrev}>
        <ChevronLeft size={17} />
      </button>
      <button
        className="flex min-w-[150px] cursor-pointer items-center justify-center gap-1 rounded-xl px-2 py-1 text-center text-[15px] font-bold hover:bg-white/60 dark:hover:bg-slate-800/60"
        onClick={onLabelClick}
        title="Open calendar"
      >
        {label}
        <ChevronDown size={14} className={"text-slate-400 transition-transform " + (calOpen ? "rotate-180" : "")} />
      </button>
      <button className="icon-btn bg-white shadow-sm dark:bg-slate-900" onClick={onNext}>
        <ChevronRight size={17} />
      </button>
    </div>
  );
}

function StatTile({ label, value, sub }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/40">
      <div className="mini-lbl !mb-1">{label}</div>
      <div className="text-[17px] font-extrabold leading-tight">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{sub}</div>}
    </div>
  );
}

const deltaText = (current, previous) => {
  if (!previous) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { text: "same as", pct };
  return { text: `${Math.abs(pct)}% ${pct > 0 ? "more than" : "less than"}`, pct };
};

function DayInsights({ initialDate, bucketFilter, methodFilter }) {
  const { entries, settings, accounts } = useApp();
  const [day, setDay] = useState(initialDate || todayStr());
  const [calOpen, setCalOpen] = useState(false);
  const fEntries = useMemo(
    () => filterMethod(filterBucket(entries, bucketFilter), methodFilter),
    [entries, bucketFilter, methodFilter]
  );
  const mNames = methodFilter.map((m) => (m === "cash" ? "Cash / UPI" : (accounts || []).find((a) => a.id === m)?.name || "Card"));
  const fLabel = [...bucketFilter, ...mNames].join(" + ");
  const t = rangeTotals(fEntries, day, day);
  const tAll = rangeTotals(entries, day, day);
  const stats = monthStats(fEntries, day.slice(0, 7), todayStr());
  const spend = bucketSpendRange(fEntries, day, day);
  const dayEntries = entriesOnDay(fEntries, day);
  const vsAvg = deltaText(t.spent, stats.dailyAvg);
  const markers = spendByDate(fEntries);
  const trend = lastNDaysSeries(fEntries, day, 14);

  return (
    <>
      <RangeNav
        label={dayLabel(day)}
        onPrev={() => setDay(addDaysStr(day, -1))}
        onNext={() => setDay(addDaysStr(day, 1))}
        onLabelClick={() => setCalOpen((o) => !o)}
        calOpen={calOpen}
      />
      {calOpen && (
        <div className="card">
          <CalendarPicker
            value={day}
            spendByDate={markers}
            onPick={(d) => {
              setDay(d);
              setCalOpen(false);
            }}
          />
        </div>
      )}

      <div className="card">
        <div className="grid grid-cols-2 gap-2.5">
          <StatTile
            label={fLabel ? `${fLabel} spent` : "Spent"}
            value={fmt(t.spent)}
            sub={vsAvg && t.spent > 0 ? `${vsAvg.text} the daily average` : "nothing spent"}
          />
          {fLabel ? (
            <StatTile
              label="Share of day"
              value={(tAll.spent ? Math.round((t.spent / tAll.spent) * 100) : 0) + "%"}
              sub={`of ${fmt(tAll.spent)} total spent`}
            />
          ) : (
            <StatTile label="Income" value={fmt(t.credited)} sub={t.credited > 0 ? "received this day" : "nothing received"} />
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Last 14 days trend{fLabel ? ` · ${fLabel}` : ""}</div>
        <ResponsiveContainer width="100%" height={190}>
          <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c1c7cf" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#c1c7cf" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval={1} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
            <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => [fmt(v), "spent"]} labelFormatter={(l, p) => (p && p[0] ? dayLabel(p[0].payload.date) : l)} />
            <Area type="monotone" dataKey="spent" stroke="#c1c7cf" strokeWidth={2.5} fill="url(#trendGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {(!fLabel || bucketFilter.length > 1 || methodFilter.length > 0) && Object.keys(spend).length > 0 && (
        <div className="card">
          <div className="card-title">Where it went</div>
          <DonutChart
            data={Object.entries(spend).map(([name, value]) => ({ name, value }))}
            colorFor={(n) => bucketColor(settings.buckets, n)}
            height={200}
            legend
          />
        </div>
      )}

      <DayNoteCard day={day} />

      <div className="card">
        <div className="card-title">Transactions, {dayLabel(day)}{fLabel ? ` · ${fLabel}` : ""}</div>
        {dayEntries.length === 0 ? <Empty>No transactions this day</Empty> : dayEntries.map((e) => <EntryRow key={e.id} entry={e} hideDate />)}
      </div>
    </>
  );
}

// journal note attached to a date — context for future you
function DayNoteCard({ day }) {
  const { settings, setDayNote } = useApp();
  const existing = (settings.dayNotes || {})[day] || "";
  const [val, setVal] = useState(existing);
  useEffect(() => setVal(existing), [day, existing]);
  const dirty = val.trim() !== existing;
  return (
    <div className="card">
      <div className="card-title">Note for {dayLabel(day)}</div>
      <textarea
        className="inp min-h-[64px] !text-[13px] leading-relaxed"
        placeholder="Like: friends visited, food spend high today"
        value={val}
        onChange={(e) => setVal(e.target.value)}
      />
      <div className="mt-2 flex gap-2">
        {dirty && (
          <button className="chip chip-primary !px-4 !py-2" onClick={() => setDayNote(day, val)}>
            Save note
          </button>
        )}
        {existing && (
          <button
            className="chip chip-danger !px-4 !py-2"
            onClick={async () => {
              if (await confirmDlg("Remove this day's note?")) setDayNote(day, "");
            }}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

function WeekInsights({ initialDate, bucketFilter, methodFilter }) {
  const { entries, settings, accounts } = useApp();
  const [start, setStart] = useState(weekStart(initialDate || todayStr()));
  const [calOpen, setCalOpen] = useState(false);
  const fEntries = useMemo(
    () => filterMethod(filterBucket(entries, bucketFilter), methodFilter),
    [entries, bucketFilter, methodFilter]
  );
  const mNames = methodFilter.map((m) => (m === "cash" ? "Cash / UPI" : (accounts || []).find((a) => a.id === m)?.name || "Card"));
  const fLabel = [...bucketFilter, ...mNames].join(" + ");
  const markers = spendByDate(fEntries);
  const end = addDaysStr(start, 6);
  const t = rangeTotals(fEntries, start, end);
  const tAll = rangeTotals(entries, start, end);
  const prev = rangeTotals(fEntries, addDaysStr(start, -7), addDaysStr(start, -1));
  const series = weekDailySeries(fEntries, start);
  let run = 0;
  const cumSeries = series.map((d) => ({ ...d, cum: (run += d.spent) }));
  const spend = bucketSpendRange(fEntries, start, end);
  const top = topExpensesRange(fEntries, start, end, 5);
  const vsPrev = deltaText(t.spent, prev.spent);
  const fmtD = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  return (
    <>
      <RangeNav
        label={`${fmtD(start)} – ${fmtD(end)}`}
        onPrev={() => setStart(addDaysStr(start, -7))}
        onNext={() => setStart(addDaysStr(start, 7))}
        onLabelClick={() => setCalOpen((o) => !o)}
        calOpen={calOpen}
      />
      {calOpen && (
        <div className="card">
          <CalendarPicker
            value={start}
            weekMode
            spendByDate={markers}
            onPick={(d) => {
              setStart(weekStart(d));
              setCalOpen(false);
            }}
          />
        </div>
      )}

      <div className="card">
        <div className="grid grid-cols-3 gap-2.5">
          <StatTile label={fLabel ? `${fLabel} spent` : "Spent"} value={fmt(t.spent)} sub={vsPrev ? `${vsPrev.text} last week` : "no last week data"} />
          {fLabel ? (
            <>
              <StatTile label="Share of week" value={(tAll.spent ? Math.round((t.spent / tAll.spent) * 100) : 0) + "%"} sub={`of ${fmt(tAll.spent)} total`} />
              <StatTile label="Avg / day" value={fmt(t.spent / 7)} />
            </>
          ) : (
            <>
              <StatTile label="Income" value={fmt(t.credited)} />
              <StatTile label="Net" value={fmtSigned(t.net)} />
            </>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Spending day by day</div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
            <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => [fmt(v), "spent"]} />
            <Bar activeBar={{ fillOpacity: 1 }} dataKey="spent" fill="#c1c7cf" radius={[6, 6, 0, 0]} fillOpacity={0.85} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="card">
        <div className="card-title">Cumulative through the week{fLabel ? ` · ${fLabel}` : ""}</div>
        <ResponsiveContainer width="100%" height={190}>
          <AreaChart data={cumSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="weekCumGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#b1a3cd" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#b1a3cd" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
            <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => [fmt(v), "spent so far"]} />
            <Area type="monotone" dataKey="cum" stroke="#b1a3cd" strokeWidth={2.5} fill="url(#weekCumGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {(!fLabel || bucketFilter.length > 1 || methodFilter.length > 0) && Object.keys(spend).length > 0 && (
        <div className="card">
          <div className="card-title">Where it went</div>
          <DonutChart
            data={Object.entries(spend).map(([name, value]) => ({ name, value }))}
            colorFor={(n) => bucketColor(settings.buckets, n)}
            height={200}
            legend
          />
        </div>
      )}

      <div className="card">
        <div className="card-title">Biggest expenses this week{fLabel ? ` · ${fLabel}` : ""}</div>
        {top.length === 0 ? <Empty>No expenses this week</Empty> : top.map((e) => <EntryRow key={e.id} entry={e} />)}
      </div>
    </>
  );
}

function YearReports({ month, bucketFilter, methodFilter }) {
  const { entries, settings, accounts } = useApp();
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const fEntries = useMemo(
    () => filterMethod(filterBucket(entries, bucketFilter), methodFilter),
    [entries, bucketFilter, methodFilter]
  );
  const mNames = methodFilter.map((m) => (m === "cash" ? "Cash / UPI" : (accounts || []).find((a) => a.id === m)?.name || "Card"));
  const fLabel = [...bucketFilter, ...mNames].join(" + ");
  const rows = yearTotals(fEntries, String(year)).map((r) => ({ ...r, label: shortMonth(r.month) }));
  const sum = yearSummary(fEntries, String(year));
  const byBucket = bucketSpendYear(fEntries, String(year));
  const bucketRows = Object.entries(byBucket).sort((a, b) => b[1] - a[1]);

  return (
    <>
      <div className="mb-3.5 flex items-center justify-center gap-3.5">
        <button className="icon-btn shadow-sm" onClick={() => setYear((y) => y - 1)}>‹</button>
        <span className="min-w-[80px] text-center text-[15px] font-bold">{year}</span>
        <button className="icon-btn shadow-sm" onClick={() => setYear((y) => y + 1)}>›</button>
      </div>

      <div className="flex gap-3">
        {!fLabel && (
          <div className="card flex-1 text-center !px-2">
            <div className="card-title">Income</div>
            <div className="text-[17px] font-extrabold text-emerald-600 dark:text-emerald-400">{fmt(sum.credited)}</div>
          </div>
        )}
        <div className="card flex-1 text-center !px-2">
          <div className="card-title">{fLabel ? `${fLabel}` : "Expenses"}</div>
          <div className="text-[17px] font-extrabold text-red-600 dark:text-red-400">{fmt(sum.spent)}</div>
        </div>
        {!fLabel ? (
          <div className="card flex-1 text-center !px-2">
            <div className="card-title">Net savings</div>
            <div className={"text-[17px] font-extrabold " + (sum.net < 0 ? "text-red-600" : "")}>{fmtSigned(sum.net)}</div>
          </div>
        ) : (
          <div className="card flex-1 text-center !px-2">
            <div className="card-title">Avg / month</div>
            <div className="text-[17px] font-extrabold">{fmt(sum.spent / 12)}</div>
          </div>
        )}
      </div>

      {!fLabel && <NetWorthCard />}

      <YearHeatmap year={year} bucketFilter={bucketFilter} methodFilter={methodFilter} />

      <div className="card">
        <div className="card-title">{year} month by month</div>
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval={0} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
            <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => fmt(v)} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            {!fLabel && <Bar activeBar={{ fillOpacity: 1 }} name="Income" dataKey="credited" fill="#8fbfa8" radius={[5, 5, 0, 0]} fillOpacity={0.75} />}
            <Bar activeBar={{ fillOpacity: 1 }} name={fLabel ? fLabel : "Expenses"} dataKey="spent" fill="#d09c9c" radius={[5, 5, 0, 0]} fillOpacity={0.75} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="card">
        <div className="card-title">Cumulative through {year}{fLabel ? ` · ${fLabel}` : ""}</div>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart
            data={rows.reduce((acc, r) => {
              const prev = acc.length ? acc[acc.length - 1].cum : 0;
              acc.push({ label: r.label, cum: prev + r.spent });
              return acc;
            }, [])}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="yearCumGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c1c7cf" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#c1c7cf" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval={0} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
            <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => fmt(v)} />
            <Area type="monotone" dataKey="cum" name="Spent so far" stroke="#c1c7cf" strokeWidth={2.5} fill="url(#yearCumGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {(!fLabel || bucketFilter.length > 1 || methodFilter.length > 0) && (
      <div className="card">
        <div className="card-title">Categories, full year</div>
        {bucketRows.length > 0 && (
          <div className="mb-2">
            <DonutChart
              data={bucketRows.map(([name, value]) => ({ name, value }))}
              colorFor={(n) => bucketColor(settings.buckets, n)}
              height={210}
            />
          </div>
        )}
        {bucketRows.length === 0 ? (
          <Empty>No expenses in {year}</Empty>
        ) : (
          bucketRows.map(([name, v]) => (
            <div key={name} className="flex items-center gap-2.5 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800">
              <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: bucketColor(settings.buckets, name) }} />
              <span className="flex-1 text-sm font-semibold">{name}</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {sum.spent ? Math.round((v / sum.spent) * 100) + "%" : ""}
              </span>
              <span className="text-sm font-bold">{fmt(v)}</span>
            </div>
          ))
        )}
      </div>
      )}
    </>
  );
}

// cash + to-collect − card dues − debts, month by month
function NetWorthCard() {
  const { entries, debts, accounts } = useApp();
  let series = netWorthSeries(entries, debts, accounts, todayStr(), 12).map((r) => ({ ...r, label: shortMonth(r.month) }));
  if (!series.some((r) => r.net !== 0)) return null;
  // trim the flat pre-history months (before the first transaction) so the
  // chart starts where the data does
  const firstIdx = series.findIndex((r) => r.net !== 0 || r.cash !== 0 || r.dues > 0 || r.collect > 0);
  if (firstIdx > 0) series = series.slice(Math.max(0, firstIdx - 1));
  const cur = series[series.length - 1];
  const first = series.find((r) => r.net !== 0) || series[0];
  const delta = cur.net - first.net;
  return (
    <div className="card">
      <div className="card-title">Net position</div>
      <div className="mb-2 flex items-end justify-between">
        <div>
          <div className="text-[22px] font-extrabold leading-tight">{fmtSigned(cur.net)}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">cash + to collect − dues − debts</div>
        </div>
        <span className={"text-xs font-bold " + (delta >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500")}>
          {delta >= 0 ? "▲" : "▼"} {fmtSigned(delta)} this year
        </span>
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8fbfa8" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#8fbfa8" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
          <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={48} />
          <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => [fmt(v), "net"]} />
          <Area type="monotone" dataKey="net" stroke="#8fbfa8" strokeWidth={2.5} fill="url(#nwGrad)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const SOURCE_COLORS = { salary: "#8fbfa8", opening_balance: "#c1c7cf", other: "#b1a3cd" };

function IncomePie({ month }) {
  const { entries } = useApp();
  const bySource = incomeBySource(entries, month);
  const data = Object.entries(bySource).map(([k, value]) => ({
    key: k,
    name: CREDIT_SOURCES[k] || k,
    value,
  }));
  if (!data.length) return null;
  const colorFor = (name) => {
    const d = data.find((x) => x.name === name);
    return SOURCE_COLORS[d?.key] || "#9b9b99";
  };
  return (
    <div className="card">
      <div className="card-title">Income by source</div>
      <DonutChart data={data} colorFor={colorFor} height={215} legend />
    </div>
  );
}

// Trips / tag view: everything with one tag (e.g. "kerala trip"), across all dates
function TagInsights() {
  const app = useAppCtx();
  const { entries, settings, addSplitReturns } = app;
  const tags = tagsSummary(entries);
  const [tag, setTag] = useState(tags[0]?.tag || "");
  const [distOpen, setDistOpen] = useState(false);
  const [distAmt, setDistAmt] = useState("");
  const [distNote, setDistNote] = useState("");
  const [alloc, setAlloc] = useState({});

  if (!tags.length)
    return (
      <div className="card">
        <div className="card-title">Labels</div>
        <Empty>
          Label transactions to group them across days. For example, add the label <b>"kerala trip"</b> to every
          expense of a trip (quick add understands <b>800 lunch #kerala trip</b>). Then this view shows the
          whole trip's cost, timeline and returns in one place.
        </Empty>
      </div>
    );

  const current = tags.find((t) => t.tag === tag) ? tag : tags[0].tag;
  const st = tagStats(entries, current);
  const tagEntries = entries
    .filter((e) => e.status === "active" && e.sub_tag === current)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || ""));
  const fmtD = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "");

  const onDistAmt = (v) => {
    setDistAmt(v);
    const props = proposeDistribution(st.splits, parseFloat(v) || 0);
    const m = {};
    st.splits.forEach((s, i) => (m[s.entry.id] = props[i] ? String(props[i]) : ""));
    setAlloc(m);
  };
  const allocated = st.splits.reduce((sum, s) => sum + (parseFloat(alloc[s.entry.id]) || 0), 0);
  const confirmDistribute = async () => {
    const list = st.splits
      .map((s) => ({ parentId: s.entry.id, amount: parseFloat(alloc[s.entry.id]) || 0, date: todayStr(), note: distNote.trim() || null }))
      .filter((x) => x.amount > 0);
    if (!list.length) return alertDlg("Nothing allocated yet");
    if (await addSplitReturns(list)) {
      setDistOpen(false);
      setDistAmt("");
      setDistNote("");
      setAlloc({});
    }
  };

  return (
    <>
      {/* tag picker */}
      <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1">
        {tags.map((t) => (
          <button
            key={t.tag}
            onClick={() => setTag(t.tag)}
            className={
              "flex-none rounded-full px-4 py-2 text-xs font-bold transition " +
              (current === t.tag
                ? "bg-sky-500 text-white shadow-sm shadow-sky-500/30"
                : "bg-white text-slate-600 shadow-sm dark:bg-slate-900 dark:text-slate-300")
            }
          >
            {t.tag}
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-title">{current} at a glance</div>
        <div className="grid grid-cols-3 gap-2.5">
          <StatTile label="Total cost" value={fmt(st.spent)} sub="your share, returns netted" />
          <StatTile label="Days" value={st.days} sub={st.from ? `${fmtD(st.from)} to ${fmtD(st.to)}` : ""} />
          <StatTile label="To collect" value={fmt(st.toCollect)} sub={st.splits.length ? `${st.splits.length} open split${st.splits.length === 1 ? "" : "s"}` : "no open splits"} />
        </div>
        {st.splits.length > 0 && (
          <button className="chip mt-3.5 inline-flex" onClick={() => { setDistOpen((o) => !o); setDistAmt(""); setAlloc({}); }}>
            Got a clubbed return? Distribute it across this trip's bills
          </button>
        )}
        {distOpen && (
          <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-700/50 dark:bg-slate-800/30">
            <span className="mini-lbl">Total amount received for {current}</span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-bold text-slate-400 dark:text-slate-500">₹</span>
              <input className="inp !pl-8 font-extrabold" type="number" min="0" placeholder="0" value={distAmt} onChange={(e) => onDistAmt(e.target.value)} autoFocus />
            </div>
            <p className="mb-2 mt-2 text-[11px] text-slate-500 dark:text-slate-400">Split proportionally across the trip's open bills. Adjust before confirming:</p>
            {st.splits.map((s) => (
              <div key={s.entry.id} className="mb-2 flex items-center gap-2.5">
                <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                  {prettyNote(s.entry.note) || s.entry.bucket}
                  <span className="ml-1.5 text-[10.5px] font-normal text-slate-400 dark:text-slate-500">{fmt(s.myCostSoFar)} out · {fmtD(s.entry.date)}</span>
                </span>
                <input
                  className="inp !w-24 !py-1.5 text-right !text-xs font-bold"
                  type="number" min="0" placeholder="0"
                  value={alloc[s.entry.id] || ""}
                  onChange={(e) => setAlloc((m) => ({ ...m, [s.entry.id]: e.target.value }))}
                />
              </div>
            ))}
            <div className="mb-2 text-right text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              allocated {fmt(allocated)}{distAmt ? ` of ${fmt(parseFloat(distAmt) || 0)}` : ""}
            </div>
            <input className="inp mb-2.5 !py-2 !text-xs" placeholder="note (e.g. trip settlement gpay)" value={distNote} onChange={(e) => setDistNote(e.target.value)} />
            <div className="flex gap-2">
              <button className="btn !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={confirmDistribute}>Record returns</button>
              <button className="btn-secondary !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={() => setDistOpen(false)}>Cancel</button>
            </div>
          </div>
        )}
      </div>

      {Object.keys(st.byBucket).length > 0 && (
        <div className="card">
          <div className="card-title">Where it went</div>
          <DonutChart
            data={Object.entries(st.byBucket).map(([name, value]) => ({ name, value }))}
            colorFor={(n) => bucketColor(settings.buckets, n)}
            height={200}
            legend
          />
        </div>
      )}

      {st.perDay.length > 1 && (
        <div className="card">
          <div className="card-title">Day by day</div>
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={st.perDay.map((d) => ({ ...d, label: fmtD(d.date) }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
              <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
              <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => [fmt(v), "spent"]} />
              <Bar activeBar={{ fillOpacity: 1 }} dataKey="spent" fill="#c1c7cf" radius={[6, 6, 0, 0]} fillOpacity={0.85} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {st.perDay.length > 1 && (
        <div className="card">
          <div className="card-title">Cumulative, {current}</div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart
              data={st.perDay.reduce((acc, d) => {
                const prev = acc.length ? acc[acc.length - 1].cum : 0;
                acc.push({ label: fmtD(d.date), cum: prev + d.spent });
                return acc;
              }, [])}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="tagCumGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#b1a3cd" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#b1a3cd" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
              <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
              <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => [fmt(v), "spent so far"]} />
              <Area type="monotone" dataKey="cum" stroke="#b1a3cd" strokeWidth={2.5} fill="url(#tagCumGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="card">
        <div className="card-title">All {current} transactions</div>
        {tagEntries.length === 0 ? <Empty>Nothing labelled yet</Empty> : tagEntries.map((e) => <EntryRow key={e.id} entry={e} />)}
      </div>
    </>
  );
}

// how did you pay this month? cash vs each card / pay-later
function MethodPie({ month }) {
  const { entries, accounts } = useApp();
  if (!(accounts || []).length) return null;
  const map = spendByMethod(entries, accounts, month);
  const data = Object.entries(map).map(([name, value]) => ({ name, value }));
  if (!data.length) return null;
  const names = data.map((d) => d.name);
  const colorFor = (n) => (n === "Cash / UPI" ? "#c1c7cf" : PALETTE[(names.indexOf(n) + 1) % PALETTE.length]);
  return (
    <div className="card">
      <div className="card-title">Spend by payment method</div>
      <DonutChart data={data} colorFor={colorFor} height={200} legend />
    </div>
  );
}

function MonthReports({ month, setMonth, bucketFilter, methodFilter, goView }) {
  const { entries, settings, accounts } = useApp();
  const fEntries = useMemo(
    () => filterMethod(filterBucket(entries, bucketFilter), methodFilter),
    [entries, bucketFilter, methodFilter]
  );
  const mNames = methodFilter.map((m) => (m === "cash" ? "Cash / UPI" : (accounts || []).find((a) => a.id === m)?.name || "Card"));
  const fLabel = [...bucketFilter, ...mNames].join(" + ");

  const spend = bucketSpend(fEntries, month); // respects the filter (empty filter = everything)
  const pieData = Object.entries(spend).map(([name, value]) => ({ name, value }));
  const daily = cumulativeDaily(fEntries, month);
  const months = monthlyTotals(fEntries, month, 6).map((r) => ({ ...r, label: shortMonth(r.month) }));
  const top = topExpenses(fEntries, month, 8);
  const stats = monthStats(fEntries, month, todayStr());
  const consumption = monthStats(consumptionEntries(fEntries), month, todayStr());
  const byWeekday = weekdaySpend(fEntries, month);
  const we = weekendSplit(fEntries, month, todayStr());
  const anomalies = anomalyCallouts(entries, todayStr());

  return (
    <>
      <MonthBar month={month} setMonth={setMonth} />

      <div className="card">
        <div className="card-title">Month at a glance{fLabel ? ` · ${fLabel}` : ""}</div>
        <div className="grid grid-cols-2 gap-2.5">
          <StatTile label="Daily average" value={fmt(stats.dailyAvg)} sub={`over ${stats.elapsed} day${stats.elapsed === 1 ? "" : "s"}`} />
          {stats.projected != null ? (
            <StatTile
              label="Projected spend"
              value={fmt(fLabel ? stats.projected : consumption.projected)}
              sub={fLabel ? "if this pace continues" : "day-to-day only, excluding savings, debt and sent out"}
            />
          ) : (
            <StatTile label="Total spent" value={fmt(daily.length ? daily[daily.length - 1].cum : 0)} sub="full month" />
          )}
          <StatTile
            label="Highest day"
            value={stats.highestDay ? fmt(stats.highestDay.amount) : fmt(0)}
            sub={stats.highestDay ? dayLabel(stats.highestDay.date) : "no expenses yet"}
          />
          <StatTile label="No-spend days" value={stats.noSpendDays} sub={stats.noSpendDays > 0 ? "days with ₹0 spent" : "spent every day so far"} />
        </div>
        <button className="chip mt-3.5 inline-flex" onClick={() => goView && goView("report")}>
          Open the full month report card →
        </button>
      </div>

      {!fLabel && anomalies.length > 0 && (
        <div className="card border-l-4 border-l-amber-500 dark:border-l-amber-400">
          <div className="card-title">Watch-outs</div>
          {anomalies.map((a) => (
            <div key={a.bucket} className="border-b border-slate-100 py-2 text-sm last:border-b-0 dark:border-slate-800">
              <b>{a.bucket}</b> is at <b className="text-amber-600 dark:text-amber-400">{fmt(a.spent)}</b>,{" "}
              {a.ratio >= 2 ? `${a.ratio.toFixed(1)}×` : Math.round((a.ratio - 1) * 100) + "% above"} a usual month ({fmt(a.usual)})
            </div>
          ))}
        </div>
      )}

      {(!fLabel || bucketFilter.length > 1 || methodFilter.length > 0) && (
        <div className="card">
          <div className="card-title">Spending by category</div>
          {pieData.length === 0 ? (
            <Empty>No expenses this month</Empty>
          ) : (
            <DonutChart data={pieData} colorFor={(n) => bucketColor(settings.buckets, n)} height={240} legend />
          )}
        </div>
      )}

      {!fLabel && <IncomePie month={month} />}

      {!fLabel && <MethodPie month={month} />}

      <div className="card">
        <div className="card-title">Spending through the month{fLabel ? ` · ${fLabel}` : ""}</div>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8fbfb4" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#8fbfb4" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="day" tick={axisTick} tickLine={false} axisLine={false} interval={4} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
            <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => [fmt(v), "spent so far"]} labelFormatter={(d) => "Day " + d} />
            <Area type="monotone" dataKey="cum" stroke="#8fbfb4" strokeWidth={2.5} fill="url(#spendGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="card">
        <div className="card-title">Last 6 months, income vs expenses</div>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={months} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
            <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => fmt(v)} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            {!fLabel && <Bar activeBar={{ fillOpacity: 1 }} name="Income" dataKey="credited" fill="#8fbfa8" radius={[6, 6, 0, 0]} fillOpacity={0.75} />}
            <Bar activeBar={{ fillOpacity: 1 }} name={fLabel ? fLabel : "Expenses"} dataKey="spent" fill="#d09c9c" radius={[6, 6, 0, 0]} fillOpacity={0.75} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {(we.weekendSpent > 0 || we.weekdaySpent > 0) && (
        <div className="card">
          <div className="card-title">Weekends vs weekdays</div>
          <div className="grid grid-cols-2 gap-2.5">
            <StatTile
              label="Weekend spending"
              value={fmt(we.weekendSpent)}
              sub={`${fmt(we.weekendAvg)}/day over ${we.weekendDays} day${we.weekendDays === 1 ? "" : "s"}`}
            />
            <StatTile
              label="Weekday spending"
              value={fmt(we.weekdaySpent)}
              sub={`${fmt(we.weekdayAvg)}/day over ${we.weekdayDays} day${we.weekdayDays === 1 ? "" : "s"}`}
            />
          </div>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="bar-anim h-full bg-pink-500" style={{ width: we.weekendPct + "%" }} />
            <div className="bar-anim h-full bg-sky-500" style={{ width: 100 - we.weekendPct + "%" }} />
          </div>
          <p className="mt-2 text-center text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="text-pink-500">Weekends take {we.weekendPct}%</span> of your spending
            {we.weekendAvg > we.weekdayAvg * 1.5 && we.weekdayAvg > 0 ? ", your expensive days" : ""}
          </p>
        </div>
      )}

      <div className="card">
        <div className="card-title">Spend by weekday</div>
        <ResponsiveContainer width="100%" height={190}>
          <BarChart data={byWeekday} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
            <Tooltip {...tooltipStyle} cursor={false} formatter={(v) => [fmt(v), "spent"]} />
            <Bar activeBar={{ fillOpacity: 1 }} dataKey="spent" fill="#b1a3cd" radius={[6, 6, 0, 0]} fillOpacity={0.8} />
          </BarChart>
        </ResponsiveContainer>
        <p className="mt-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
          spot your expensive weekdays. Weekends usually tell a story
        </p>
      </div>

      <div className="card">
        <div className="card-title">Biggest expenses this month{fLabel ? ` · ${fLabel}` : ""}</div>
        {top.length === 0 ? <Empty>No expenses this month</Empty> : top.map((e) => <EntryRow key={e.id} entry={e} />)}
      </div>
    </>
  );
}
