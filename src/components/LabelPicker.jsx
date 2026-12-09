import { useState } from "react";
import { Check, Pin, Search } from "lucide-react";
import { fmt } from "../lib/format.js";
import { labelChips } from "../lib/logic.js";

// wrapping label chips (pinned, then recent) + "All labels" panel with search and pin toggles.
// tap chips to combine several labels
export default function LabelPicker({ tags, selected, onToggle, pinned, onPin }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const chips = labelChips(tags, pinned);
  const shown = tags.filter((t) => t.tag.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="mb-4">
      <div className="flex flex-wrap gap-2">
        {chips.map((t) => (
          <button key={t} onClick={() => onToggle(t)} className={"chip-filter " + (selected.includes(t) ? "chip-filter-on" : "")}>
            {pinned.includes(t) && <Pin size={11} />}
            {t}
          </button>
        ))}
        <button onClick={() => setOpen((o) => !o)} className={"chip-filter " + (open ? "chip-filter-on" : "")}>
          All labels ({tags.length})
        </button>
      </div>

      {open && (
        <div className="mt-3 rounded-xl border border-[#e2e8f0]/12 bg-[#242323] p-3">
          <div className="relative mb-2">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8e9195]" />
            <input className="inp !py-2 !pl-8 !text-xs" placeholder="Search labels" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-72 overflow-y-auto">
            {shown.map((t) => {
              const on = selected.includes(t.tag);
              const isPinned = pinned.includes(t.tag);
              return (
                <div key={t.tag} className="flex items-center gap-2">
                  <button
                    className={"flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 py-2.5 text-left text-[13.5px] font-medium hover:bg-[#2f2e2e] " + (on ? "text-[#e5e2e1]" : "text-[#c5c6cb]")}
                    onClick={() => onToggle(t.tag)}
                  >
                    <span className="w-3.5 flex-none">{on && <Check size={14} />}</span>
                    <span className="min-w-0 flex-1 truncate">{t.tag}</span>
                    <span className="flex-none text-xs text-[#8e9195]">{fmt(t.spent)}</span>
                  </button>
                  <button
                    className={"icon-btn !h-8 !w-8 " + (isPinned ? "!text-[#e5e2e1]" : "opacity-50")}
                    onClick={() => onPin(t.tag)}
                    aria-label={isPinned ? "Unpin " + t.tag : "Pin " + t.tag}
                  >
                    <Pin size={14} />
                  </button>
                </div>
              );
            })}
            {!shown.length && <p className="px-2 py-2 text-xs text-[#8e9195]">No label matches</p>}
          </div>
        </div>
      )}
    </div>
  );
}
