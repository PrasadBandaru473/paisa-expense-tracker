import { useApp } from "../context/AppContext.jsx";
import { tagsSummary } from "../lib/logic.js";

// tappable existing-tag suggestions — no retyping, no spelling drift
export default function TagChips({ current = "", onPick, max = 8 }) {
  const { entries } = useApp();
  const tags = tagsSummary(entries);
  if (!tags.length) return null;
  const q = current.trim().toLowerCase();
  const list = tags
    .filter((t) => !q || t.tag.toLowerCase().includes(q))
    .slice(0, max);
  if (!list.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {list.map((t) => {
        const active = q && t.tag.toLowerCase() === q;
        return (
          <button
            key={t.tag}
            type="button"
            onClick={() => onPick(t.tag)}
            className={
              "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition " +
              (active
                ? "bg-violet-500 text-white"
                : "bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-950/50 dark:text-violet-300 dark:hover:bg-violet-900/60")
            }
          >
            {t.tag}
          </button>
        );
      })}
    </div>
  );
}
