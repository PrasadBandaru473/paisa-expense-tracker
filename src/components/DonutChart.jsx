import { useState } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Sector } from "recharts";
import { fmt } from "../lib/format.js";

// Obsidian Titanium ring: 12px-thick rounded segments. The highlighted
// segment thickens slightly outward — no tooltip box.
const ActiveSector = (props) => (
  <Sector {...props} outerRadius={props.outerRadius + 4} innerRadius={props.innerRadius - 2} />
);

/**
 * Interactive donut ring: hover/tap a segment to highlight it and read the
 * details in the center; percentages live in the center readout + legend.
 * data: [{name, value}], colorFor: (name) => color
 */
export default function DonutChart({ data, colorFor, height = 240, legend = false, side = false }) {
  const [active, setActive] = useState(-1);
  const total = data.reduce((s, d) => s + d.value, 0);
  const current = active >= 0 ? data[active] : null;

  // mockup home layout: ring left, legend rows right (dot · name · %)
  if (side) {
    return (
      <div className="flex items-center gap-5">
        <div className="relative h-[150px] w-[150px] flex-none">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius="74%"
                outerRadius="92%"
                paddingAngle={3}
                cornerRadius={8}
                strokeWidth={0}
                activeIndex={active}
                activeShape={ActiveSector}
                onMouseEnter={(_, i) => setActive(i)}
                onMouseLeave={() => setActive(-1)}
                onClick={(_, i) => setActive(i === active ? -1 : i)}
              >
                {data.map((d) => (
                  <Cell key={d.name} fill={colorFor(d.name)} cursor="pointer" />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="tnum text-[15px] font-bold leading-tight">{fmt(current ? current.value : total)}</span>
            <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.05em] text-slate-500 dark:text-slate-400">
              {current ? `${total ? Math.round((current.value / total) * 100) : 0}%` : "Total"}
            </span>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          {data.map((d, i) => (
            <button
              key={d.name}
              className={
                "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-1 py-2 text-left transition-colors " +
                (active === i ? "bg-white/[.04]" : "")
              }
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(-1)}
              onClick={() => setActive(i === active ? -1 : i)}
            >
              <span className="h-2 w-2 flex-none rounded-full" style={{ background: colorFor(d.name) }} />
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-slate-600 dark:text-slate-300">{d.name}</span>
              <span className="tnum font-mono text-[12px] font-medium text-slate-500 dark:text-slate-400">
                {total ? Math.round((d.value / total) * 100) : 0}%
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="relative w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="76%"
              outerRadius="92%"
              paddingAngle={3}
              cornerRadius={8}
              strokeWidth={0}
              activeIndex={active}
              activeShape={ActiveSector}
              onMouseEnter={(_, i) => setActive(i)}
              onMouseLeave={() => setActive(-1)}
              onClick={(_, i) => setActive(i === active ? -1 : i)}
            >
              {data.map((d) => (
                <Cell key={d.name} fill={colorFor(d.name)} cursor="pointer" />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        {/* center readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {current ? (
            <>
              <span className="max-w-[55%] truncate text-[11px] font-bold" style={{ color: colorFor(current.name) }}>
                {current.name}
              </span>
              <span className="tnum text-[20px] font-bold leading-tight">{fmt(current.value)}</span>
              <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {total ? Math.round((current.value / total) * 100) : 0}%
              </span>
            </>
          ) : (
            <>
              <span className="mini-lbl !mb-0">Total</span>
              <span className="tnum text-[20px] font-bold leading-tight">{fmt(total)}</span>
            </>
          )}
        </div>
      </div>

      {legend && (
        <div className="mt-2 flex flex-wrap justify-center gap-x-3.5 gap-y-1.5">
          {data.map((d, i) => (
            <button
              key={d.name}
              className="flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-slate-600 dark:text-slate-300"
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(-1)}
              onClick={() => setActive(i === active ? -1 : i)}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: colorFor(d.name) }} />
              {d.name}
              <span className="text-slate-400 dark:text-slate-500">
                {total ? Math.round((d.value / total) * 100) : 0}%
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
