import { useEffect, useState } from "react";
import { MoreVertical } from "lucide-react";

// three-dot action menu; closes on outside click
// items: [{ Icon, label, danger?, onClick }]
export default function KebabMenu({ items, title = "Actions" }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);

  return (
    <div className={"relative flex-none " + (open ? "z-50" : "")}>
      <button
        className="icon-btn text-slate-600 dark:text-slate-300"
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        <MoreVertical size={15} />
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-50 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
          {items.map((it) => (
            <button
              key={it.label}
              title={it.label}
              onClick={() => {
                setOpen(false);
                it.onClick();
              }}
              className={
                "flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold transition hover:bg-slate-50 dark:hover:bg-slate-700/50 " +
                (it.danger ? "text-red-500 dark:text-red-400" : "text-slate-700 dark:text-slate-200")
              }
            >
              <it.Icon size={14} /> {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
