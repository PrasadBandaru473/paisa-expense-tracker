import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthLabel, shiftMonthStr, todayStr } from "../lib/format.js";
import { addDaysStr, weekStart } from "../lib/logic.js";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * Month-grid calendar.
 * - weekMode: picking any day selects its whole Mon–Sun week (highlighted as a band)
 * - spendByDate: {date: amount} — days with spending get a marker dot
 */
export default function CalendarPicker({ value, onPick, weekMode = false, spendByDate = {} }) {
  const [vm, setVm] = useState(value.slice(0, 7)); // visible month
  const today = todayStr();

  const first = vm + "-01";
  const firstDow = (new Date(first + "T00:00:00").getDay() + 6) % 7; // Mon=0
  const gridStart = addDaysStr(first, -firstDow);
  const cells = Array.from({ length: 42 }, (_, i) => addDaysStr(gridStart, i));

  const selStart = weekMode ? weekStart(value) : value;
  const selEnd = weekMode ? addDaysStr(selStart, 6) : value;

  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between">
        <button className="icon-btn" onClick={() => setVm(shiftMonthStr(vm, -1))}>
          <ChevronLeft size={15} />
        </button>
        <span className="text-sm font-bold">{monthLabel(vm)}</span>
        <button className="icon-btn" onClick={() => setVm(shiftMonthStr(vm, 1))}>
          <ChevronRight size={15} />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="text-center text-[10px] font-bold uppercase text-slate-400 dark:text-slate-500">
            {w}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((d) => {
          const inMonth = d.slice(0, 7) === vm;
          const selected = d >= selStart && d <= selEnd;
          const isEdge = d === selStart || d === selEnd;
          const isToday = d === today;
          const hasSpend = (spendByDate[d] || 0) > 0;
          return (
            <button
              key={d}
              onClick={() => onPick(d)}
              className={
                "relative mx-auto flex h-9 w-9 cursor-pointer flex-col items-center justify-center rounded-lg text-xs font-semibold transition " +
                (selected
                  ? isEdge || !weekMode
                    ? "bg-sky-500 text-white shadow-sm shadow-sky-500/30 "
                    : "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300 "
                  : "hover:bg-slate-100 dark:hover:bg-slate-800 ") +
                (inMonth ? "" : "opacity-30 ") +
                (isToday && !selected ? "ring-1 ring-sky-400 " : "")
              }
            >
              {Number(d.slice(8, 10))}
              {hasSpend && (
                <span
                  className={
                    "absolute bottom-1 h-1 w-1 rounded-full " + (selected ? "bg-white/90" : "bg-sky-500")
                  }
                />
              )}
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-center text-[10.5px] text-slate-400 dark:text-slate-500">
        {weekMode ? "tap any day to jump to its week" : "dots mark days with spending"}
      </p>
    </div>
  );
}
