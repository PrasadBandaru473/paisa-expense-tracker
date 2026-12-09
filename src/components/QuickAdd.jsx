import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { parseQuickLine, guessBucket, voiceToQuickLine } from "../lib/parse.js";
import { tagsSummary } from "../lib/logic.js";
import { todayStr, fmt } from "../lib/format.js";
import BucketSelect from "./BucketSelect.jsx";
import TagChips from "./TagChips.jsx";
import { confirmLimits } from "../lib/limits.js";
import { Pencil, Check, X, Mic } from "lucide-react";

const SpeechRecognition = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

// One-line entry: "800 kfc" → expense of ₹800, note "kfc", bucket guessed from history
export default function QuickAdd() {
  const { entries, settings, addEntry, accounts, saveSettings } = useApp();
  const [text, setText] = useState("");
  const [bucketOverride, setBucketOverride] = useState("");
  const [editFavs, setEditFavs] = useState(false);
  const favourites = settings.favourites || [];

  // tap a favourite → its quick line in the box, with its category; the user still presses Add
  const pickFavourite = (f) => {
    const acct = f.account_id ? (accounts || []).find((a) => a.id === f.account_id) : null;
    setText([f.amount, f.note, f.sub_tag && "#" + f.sub_tag, acct && "@" + acct.name].filter(Boolean).join(" "));
    setBucketOverride(f.bucket || "");
  };
  const removeFavourite = (f) => {
    if (favourites.length === 1) setEditFavs(false);
    saveSettings({ ...settings, favourites: favourites.filter((x) => x.id !== f.id) }, "Favourite removed");
  };

  const [listening, setListening] = useState(false);

  // speak "450 swiggy on hdfc" → the line lands in the box; the user still presses Add
  const listen = () => {
    const rec = new SpeechRecognition();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const names = (accounts || []).filter((a) => !a.closed_at).map((a) => a.name);
      setText(voiceToQuickLine(ev.results[0][0].transcript, names, tagsSummary(entries).map((t) => t.tag)));
      setBucketOverride("");
    };
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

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
        {SpeechRecognition && (
          <button
            type="button"
            className={"icon-btn " + (listening ? "!text-red-400" : "")}
            title="Speak an entry"
            aria-label="Speak an entry"
            disabled={listening}
            onClick={listen}
          >
            <Mic size={16} className={listening ? "animate-pulse" : undefined} />
          </button>
        )}
        <button
          className={"btn !mt-0 !w-auto !px-4 !py-2.5 text-sm " + (!parsed ? "opacity-40" : "")}
          disabled={!parsed}
          onClick={save}
        >
          Add
        </button>
      </div>
      {favourites.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {favourites.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => (editFavs ? removeFavourite(f) : pickFavourite(f))}
              className="chip-filter !gap-1 !px-3 !py-1.5"
            >
              {fmt(f.amount)} {f.note}
              {editFavs && <X size={12} />}
            </button>
          ))}
          <button
            type="button"
            className="chip-filter !px-2.5 !py-1.5"
            title={editFavs ? "Done" : "Remove favourites"}
            aria-label={editFavs ? "Done" : "Remove favourites"}
            onClick={() => setEditFavs((v) => !v)}
          >
            {editFavs ? <Check size={12} /> : <Pencil size={12} />}
          </button>
        </div>
      )}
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
