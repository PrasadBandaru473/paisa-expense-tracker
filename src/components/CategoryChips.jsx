import { useApp } from "../context/AppContext.jsx";
import { bucketColor } from "./Icons.jsx";

// mono all-caps filter capsules with category dots, per the mockups.
// multi mode: value is an array — tap chips to combine (e.g. Needs + Savings)
export default function CategoryChips({ value, onChange, multi = false }) {
  const { settings } = useApp();
  const isActive = (name) => (multi ? value.includes(name) : value === name);
  const noneActive = multi ? value.length === 0 : value === "";
  const toggle = (name) => {
    if (multi) onChange(value.includes(name) ? value.filter((v) => v !== name) : [...value, name]);
    else onChange(value === name ? "" : name);
  };

  return (
    <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1">
      <button onClick={() => onChange(multi ? [] : "")} className={"chip-filter flex-none " + (noneActive ? "chip-filter-on" : "")}>
        All
      </button>
      {settings.buckets.map((b) => {
        const active = isActive(b.name);
        return (
          <button
            key={b.name}
            onClick={() => toggle(b.name)}
            className={"chip-filter flex-none " + (active ? "chip-filter-on" : "")}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: bucketColor(settings.buckets, b.name) }} />
            {b.name}
          </button>
        );
      })}
    </div>
  );
}
