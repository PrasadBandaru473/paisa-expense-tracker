import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { parseQuickLine, guessBucket } from "../lib/parse.js";
import { todayStr } from "../lib/format.js";
import BucketSelect from "./BucketSelect.jsx";
import TagChips from "./TagChips.jsx";
import { confirmLimits } from "../lib/limits.js";

// One-line entry: "800 kfc" → expense of ₹800, note "kfc", bucket guessed from history
export default function QuickAdd() {
  const { entries, settings, addEntry, accounts } = useApp();
  const [text, setText] = useState("");
  const [bucketOverride, setBucketOverride] = useState("");

  const parsed = useMemo(() => parseQuickLine(text), [text]);
  const matchedAccount = useMemo(() => {
    if (!parsed?.account) return null;
    const q = parsed.account.toLowerCase();
    return (accounts || []).find((a) => !a.closed_at && a.name.toLowerCase().includes(q)) || null;
  }, [parsed, accounts]);
  const guessed = useMemo(
    () => (parsed ? guessBucket(entries, parsed.note, settings.buckets) : null),
    [parsed, entries, settings.buckets]
  );
  const bucket = bucketOverride || guessed;

  const save = async () => {
    if (!parsed) return;
    const draft = {
      date: todayStr(),
      amount: parsed.amount,
      type: "expense",
      bucket,
      note: parsed.note,
      sub_tag: parsed.sub_tag || null,
      account_id: matchedAccount ? matchedAccount.id : null,
    };
    if (!(await confirmLimits(entries, settings, draft))) return;
    const ok = await addEntry(draft);
    if (ok) {
      setText("");
      setBucketOverride("");
    }
  };

  return (
    <div className="card !py-3">
      <div className="flex items-center gap-2">
        <input
          className="inp flex-1 py-2.5"
          placeholder="Quick add, try 800 kfc"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setBucketOverride("");
          }}
          onKeyDown={(e) => e.key === "Enter" && save()}
          inputMode="text"
        />
        <button
          className={"btn !mt-0 !w-auto !px-4 !py-2.5 text-sm " + (!parsed ? "opacity-40" : "")}
          disabled={!parsed}
          onClick={save}
        >
          Add
        </button>
      </div>
      {parsed && (
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            ₹{parsed.amount} · {parsed.note || "no note"}
            {parsed.sub_tag ? ` · ${parsed.sub_tag}` : ""}
            {matchedAccount ? ` · via ${matchedAccount.name}` : parsed.account ? " · @? no account match" : ""} →
          </span>
          <BucketSelect
            className="inp !w-auto !border !py-1 !text-xs"
            value={bucket || ""}
            onChange={setBucketOverride}
          />
          <span>today</span>
        </div>
      )}
      {text.includes("#") && (
        <TagChips
          current={text.slice(text.lastIndexOf("#") + 1)}
          onPick={(t) => setText(text.slice(0, text.lastIndexOf("#") + 1) + t)}
        />
      )}
      {text.includes("@") && (accounts || []).filter((a) => !a.closed_at).length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(accounts || [])
            .filter((a) => !a.closed_at)
            .filter((a) => {
              const q = text.slice(text.lastIndexOf("@") + 1).trim().toLowerCase();
              return !q || a.name.toLowerCase().includes(q);
            })
            .map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setText(text.slice(0, text.lastIndexOf("@") + 1) + a.name)}
                className="cursor-pointer rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
              >
                @{a.name}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
