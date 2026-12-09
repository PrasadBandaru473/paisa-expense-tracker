import { useApp } from "../context/AppContext.jsx";
import { fmt } from "../lib/format.js";
import { limitChecks } from "../lib/logic.js";
import { IconTile } from "./Icons.jsx";
import SectionHead from "./SectionHead.jsx";
import { Gauge, AlertTriangle } from "lucide-react";

// Spend limits at a glance: month cap, category caps, label caps.
// Over-limit and near-limit rows surface first.
export default function LimitsCard({ month, go }) {
  const { entries, settings } = useApp();
  const checks = limitChecks(entries, settings, month);
  if (!checks.length) return null;

  const sorted = [...checks].sort((a, b) => b.pct - a.pct);
  const breached = sorted.filter((c) => c.over);
  const near = sorted.filter((c) => c.near);

  return (
    <>
      <SectionHead action="Edit" onAction={() => go("settings")}>Spend limits</SectionHead>

      {(breached.length > 0 || near.length > 0) && (
        <div className={"card !mb-3 " + (breached.length ? "!border-red-400/25" : "!border-amber-400/25")}>
          <div className="flex items-center gap-3">
            <IconTile Icon={breached.length ? AlertTriangle : Gauge} size={38} iconSize={17} />
            <div className="min-w-0 flex-1 text-sm">
              <span className={"mini-lbl !mb-0.5 " + (breached.length ? "!text-red-400" : "!text-amber-400")}>
                {breached.length ? "Limit crossed" : "Getting close"}
              </span>
              {breached.length > 0 ? (
                <>
                  <b>{breached[0].name}</b> is over by {fmt(breached[0].spent - breached[0].limit)}
                  {breached.length > 1 ? ` (and ${breached.length - 1} more)` : ""}
                </>
              ) : (
                <>
                  <b>{near[0].name}</b> at {near[0].pct}% with {fmt(near[0].left)} left
                  {near.length > 1 ? ` (and ${near.length - 1} more)` : ""}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="card">
        {sorted.map((c) => (
          <div key={c.kind + c.key} className="border-b border-[#e2e8f0]/6 py-3 last:border-b-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[13.5px] font-semibold">
                {c.name}
                <span className="ml-1.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.05em] text-[#6f7276]">
                  {c.kind === "month" ? "monthly" : c.kind}
                </span>
              </span>
              <span className="tnum flex-none text-[12.5px] font-bold">
                {fmt(c.spent)} <span className="font-mono text-[10px] font-medium text-[#8e9195]">/ {fmt(c.limit)}</span>
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={"bar-anim h-full rounded-full " + (c.over ? "bg-red-400" : c.near ? "bg-amber-400" : "bg-[#e2e8f0]")}
                style={{ width: Math.min(100, c.pct) + "%" }}
              />
            </div>
            <div className="mt-1 font-mono text-[10px] font-medium text-[#8e9195]">
              {c.over ? `over by ${fmt(c.spent - c.limit)}` : `${fmt(c.left)} left · ${c.pct}%`}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
