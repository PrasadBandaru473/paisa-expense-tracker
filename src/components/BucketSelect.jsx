import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import Select from "./Select.jsx";
import { Plus } from "lucide-react";

// Category dropdown with a built-in "+ New category" creator, on the
// custom Select (no browser dropdown, no prompt()).
export default function BucketSelect({ value, onChange, className = "inp" }) {
  const { settings, addBucket } = useApp();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");

  const options = [
    ...settings.buckets.map((b) => b.name),
    ...(value && !settings.buckets.some((b) => b.name === value) ? [value] : []),
  ];

  const create = async (close) => {
    const n = name.trim();
    if (!n) return;
    const existing = settings.buckets.find((b) => b.name.toLowerCase() === n.toLowerCase());
    if (existing) onChange(existing.name);
    else if (await addBucket(n)) onChange(n);
    setName("");
    setCreating(false);
    close();
  };

  return (
    <Select
      value={value}
      onChange={onChange}
      options={options}
      className={className}
      footer={({ close }) =>
        creating ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5">
            <input
              className="inp min-w-0 flex-1 !px-2.5 !py-1.5 !text-xs"
              placeholder="Category name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && create(close)}
              autoFocus
            />
            <button type="button" className="chip chip-primary !px-2.5 !py-1.5" onClick={() => create(close)}>
              Add
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2.5 text-left text-[13px] font-semibold text-[#c5c6cb] hover:bg-[#2f2e2e]"
            onClick={() => setCreating(true)}
          >
            <Plus size={14} /> New category
          </button>
        )
      }
    />
  );
}
