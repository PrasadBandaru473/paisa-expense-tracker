import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

/**
 * Obsidian dropdown replacing native <select>.
 * options: [{ value, label }] (or strings). Optional footer node (e.g. "+ New category").
 * Trigger inherits styling via className; panel matches the kebab-menu pattern.
 */
export default function Select({ value, onChange, options, className = "", placeholder = "Select", footer, align = "left" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [open]);

  const opts = (options || []).map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  const current = opts.find((o) => String(o.value) === String(value));

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className={"flex w-full cursor-pointer items-center justify-between gap-2 text-left " + className}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={"min-w-0 truncate " + (!current ? "text-[#6f7276]" : "")}>{current ? current.label : placeholder}</span>
        <ChevronDown size={15} className={"flex-none text-[#8e9195] transition-transform " + (open ? "rotate-180" : "")} />
      </button>

      {open && (
        <div
          role="listbox"
          className={
            "absolute z-50 mt-2 max-h-64 w-max min-w-full max-w-[300px] overflow-y-auto rounded-xl border border-[#e2e8f0]/12 bg-[#242323] py-1.5 shadow-2xl shadow-black/50 " +
            (align === "right" ? "right-0" : "left-0")
          }
        >
          {opts.map((o) => {
            const active = String(o.value) === String(value);
            return (
              <button
                key={String(o.value)}
                type="button"
                role="option"
                aria-selected={active}
                className={
                  "flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-colors hover:bg-[#2f2e2e] " +
                  (active ? "text-[#e5e2e1]" : "text-[#c5c6cb]")
                }
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                <span className="min-w-0 truncate">{o.label}</span>
                {active && <Check size={14} className="flex-none text-[#e2e8f0]" />}
              </button>
            );
          })}
          {footer && <div className="mt-1 border-t border-[#e2e8f0]/8 pt-1">{footer({ close: () => setOpen(false) })}</div>}
        </div>
      )}
    </div>
  );
}
