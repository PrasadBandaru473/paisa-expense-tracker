import { useApp } from "../context/AppContext.jsx";
import { CREDIT_SOURCES } from "../lib/format.js";

// income-source filter capsules: one per distinct credit_source in active
// credit entries. Multi-select like MethodChips; empty value = all sources.
export default function SourceChips({ value, onChange, hide = [] }) {
  const { entries } = useApp();
  const keys = [
    ...new Set(
      entries.filter((e) => e.status === "active" && e.type === "credit").map((e) => e.credit_source || "other")
    ),
  ].filter((k) => !hide.includes(k));
  if (!keys.length) return null;

  return (
    <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1">
      <button onClick={() => onChange([])} className={"chip-filter flex-none " + (value.length === 0 ? "chip-filter-on" : "")}>
        Any source
      </button>
      {keys.map((k) => {
        const active = value.includes(k);
        return (
          <button
            key={k}
            onClick={() => onChange(active ? value.filter((x) => x !== k) : [...value, k])}
            className={"chip-filter flex-none " + (active ? "chip-filter-on" : "")}
          >
            {CREDIT_SOURCES[k] || (k === "split_return" ? "Split return" : k)}
          </button>
        );
      })}
    </div>
  );
}
