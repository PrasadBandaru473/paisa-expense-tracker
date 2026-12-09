import { monthLabel, shiftMonthStr } from "../lib/format.js";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Obsidian capsule month selector: ‹ JULY 2026 ›
export default function MonthBar({ month, setMonth }) {
  return (
    <div className="mb-5 mt-1 flex items-center justify-between rounded-2xl border border-[#e2e8f0]/10 bg-[#1c1b1b] px-2 py-2">
      <button className="icon-btn !bg-transparent hover:!bg-[#2a2a2a]" onClick={() => setMonth(shiftMonthStr(month, -1))} aria-label="Previous month">
        <ChevronLeft size={17} />
      </button>
      <span className="font-mono text-[13px] font-medium uppercase tracking-[0.12em] text-[#e5e2e1]">
        {monthLabel(month)}
      </span>
      <button className="icon-btn !bg-transparent hover:!bg-[#2a2a2a]" onClick={() => setMonth(shiftMonthStr(month, 1))} aria-label="Next month">
        <ChevronRight size={17} />
      </button>
    </div>
  );
}
