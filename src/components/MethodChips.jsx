import { useApp } from "../context/AppContext.jsx";
import { PALETTE } from "./Icons.jsx";

// payment-method filter capsules: Cash / UPI + each card or pay-later
// account. Multi-select like CategoryChips. Hidden when no accounts exist
// (everything would be cash, so there's nothing to filter).
export default function MethodChips({ value, onChange }) {
  const { accounts } = useApp();
  const list = (accounts || []).filter((a) => !a.closed_at);
  if (!list.length) return null;

  const opts = [
    { v: "cash", label: "Cash / UPI", color: "#c1c7cf" },
    ...list.map((a, i) => ({ v: a.id, label: a.name, color: PALETTE[(i + 1) % PALETTE.length] })),
  ];

  return (
    <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1">
      <button onClick={() => onChange([])} className={"chip-filter flex-none " + (value.length === 0 ? "chip-filter-on" : "")}>
        Any method
      </button>
      {opts.map((o) => {
        const active = value.includes(o.v);
        return (
          <button
            key={o.v}
            onClick={() => onChange(active ? value.filter((x) => x !== o.v) : [...value, o.v])}
            className={"chip-filter flex-none " + (active ? "chip-filter-on" : "")}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: o.color }} />
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
