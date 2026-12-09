import { useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { todayStr, fmt } from "../lib/format.js";
import { debtOutstanding, subtagSuggestions, openSplits, isSentBucket } from "../lib/logic.js";
import { owedByNames } from "../lib/collect.js";
import { confirmLimits } from "../lib/limits.js";
import PasteImport from "../components/PasteImport.jsx";
import MultiAdd from "../components/MultiAdd.jsx";
import { Pencil, Rows3, ClipboardPaste, Users, Check, Shapes, Landmark, CalendarDays, AlignLeft, HandCoins, ArrowDownLeft } from "lucide-react";
import BucketSelect from "../components/BucketSelect.jsx";
import Select from "../components/Select.jsx";
import TagChips from "../components/TagChips.jsx";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

export default function Add({ editing, prefill, clearEdit, go, mode, setMode }) {
  if (!editing && mode !== "form")
    return (
      <>
        <ModeToggle mode={mode} setMode={setMode} />
        {mode === "paste" ? <PasteImport go={go} /> : <MultiAdd go={go} />}
      </>
    );
  return (
    <>
      {!editing && <ModeToggle mode={mode} setMode={setMode} />}
      <AddForm editing={editing} prefill={prefill} clearEdit={clearEdit} go={go} />
    </>
  );
}

// capsule segmented control
function Segmented({ options, value, onChange }) {
  return (
    <div className="mb-4 mt-1 flex gap-1 rounded-full border border-[#e2e8f0]/10 bg-[#1c1b1b] p-1">
      {options.map(([v, label, Icon]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={
            "flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full py-2 font-mono text-[12px] font-medium uppercase tracking-[0.05em] transition " +
            (value === v ? "bg-[#353534] text-[#e5e2e1]" : "text-[#8e9195] hover:text-[#c5c6cb]")
          }
        >
          {Icon && <Icon size={14} />} {label}
        </button>
      ))}
    </div>
  );
}

function ModeToggle({ mode, setMode }) {
  return (
    <Segmented
      value={mode}
      onChange={setMode}
      options={[
        ["form", "Single", Pencil],
        ["multi", "Multiple", Rows3],
        ["paste", "Paste note", ClipboardPaste],
      ]}
    />
  );
}

// mockup input tile: icon + mono label + borderless control
function Tile({ Icon, label, children, className = "" }) {
  return (
    <div className={"rounded-xl border border-[#e2e8f0]/8 bg-[#1c1b1b] p-4 " + className}>
      <Icon size={20} className="mb-3 text-[#8e9195]" strokeWidth={1.8} />
      <div className="mini-lbl !mb-1">{label}</div>
      {children}
    </div>
  );
}
const tileControl =
  "w-full cursor-pointer border-none bg-transparent p-0 text-[17px] font-medium text-[#e5e2e1] outline-none placeholder:text-[#6f7276]";

function AddForm({ editing, prefill, clearEdit, go }) {
  const app = useApp();
  const { entries, debts, settings, addEntry, editEntry } = app;

  const defaultBucket = (settings.buckets.find((b) => b.name.toLowerCase() === "expenses") || settings.buckets[0])?.name;

  const [type, setType] = useState(editing?.type || prefill?.type || "expense");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : prefill?.amount || "");
  const [source, setSource] = useState(editing?.credit_source || "salary");
  const [bucket, setBucket] = useState(
    editing?.bucket || prefill?.bucket || defaultBucket || ""
  );
  const [debtId, setDebtId] = useState(editing?.debt_id || prefill?.debt_id || "");
  const [subTag, setSubTag] = useState(editing?.sub_tag || "");
  const [date, setDate] = useState(editing?.date || todayStr());
  const [note, setNote] = useState(editing?.note || prefill?.note || "");
  const [splitOn, setSplitOn] = useState(false);
  const [splitParentId, setSplitParentId] = useState(editing?.parent_id || "");
  const [paidWith, setPaidWith] = useState(editing?.account_id || prefill?.account_id || "");
  const [owedBy, setOwedBy] = useState(editing?.owed_by || "");

  // re-seed the form when the edit target / prefill changes
  useEffect(() => {
    setSplitOn(false);
    setSplitParentId(editing?.parent_id || "");
    setPaidWith(editing?.account_id || prefill?.account_id || "");
    setType(editing?.type || prefill?.type || "expense");
    setAmount(editing ? String(editing.amount) : prefill?.amount || "");
    setSource(editing?.credit_source || "salary");
    setBucket(editing?.bucket || prefill?.bucket || defaultBucket || "");
    setDebtId(editing?.debt_id || prefill?.debt_id || "");
    setSubTag(editing?.sub_tag || "");
    setDate(editing?.date || todayStr());
    setNote(editing?.note || prefill?.note || "");
    setOwedBy(editing?.owed_by || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id, prefill]);

  const openDebts = debts.filter((d) => !d.closed_at);
  const showDebts = type === "expense" && bucket === "Debt clear" && openDebts.length > 0;
  const splits = openSplits(entries);
  const { accounts } = app;
  const openAccounts = (accounts || []).filter((a) => !a.closed_at);
  const suggestions = useMemo(() => subtagSuggestions(entries, bucket), [entries, bucket]);

  const save = async () => {
    const amt = parseFloat(amount);
    if (!(amt > 0)) return alertDlg("Enter a valid amount");
    const entry = { date: date || todayStr(), amount: amt, type, note: note.trim() || null };
    if (type === "credit") {
      entry.credit_source = source;
      if (source === "split_return") {
        if (!splitParentId) return alertDlg("Pick which split bill this return belongs to");
        entry.parent_id = splitParentId;
      } else {
        entry.parent_id = null;
      }
    }
    else {
      entry.bucket = bucket;
      entry.sub_tag = subTag.trim() || null;
      entry.debt_id = showDebts && debtId ? debtId : null;
      entry.account_id = paidWith || null;
      if (isSentBucket(bucket) || splitOn || editing?.split_state) entry.owed_by = owedBy.trim() || null;
      if (!editing && splitOn) entry.split_state = "open";
    }
    // limits: warn before saving something that takes you over (never blocks)
    if (!editing && entry.type === "expense" && !(await confirmLimits(entries, settings, entry))) return;
    const ok = editing ? await editEntry(editing.id, entry) : await addEntry(entry);
    if (ok) {
      clearEdit();
      go("home");
    }
  };

  return (
    <div className="pb-2">
      {editing && <div className="card-title mt-1">Edit transaction</div>}

      <Segmented
        value={type}
        onChange={setType}
        options={[
          ["expense", "− Expense"],
          ["credit", "+ Credit"],
        ]}
      />

      {/* dominant amount, mockup style: ₹ + 48px figure over a hairline */}
      <div className="mx-auto mb-6 mt-8 flex max-w-[340px] items-end justify-center gap-2 border-b border-[#3a3939] pb-3">
        <span className="pb-2 text-xl font-semibold text-[#8e9195]">₹</span>
        <input
          className="tnum w-full min-w-0 border-none bg-transparent text-center text-[48px] font-bold leading-[56px] tracking-[-0.04em] text-[#e5e2e1] outline-none placeholder:text-[#44474a]"
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="0"
          aria-label="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>

      {type === "credit" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Tile Icon={ArrowDownLeft} label="Source" className={source === "split_return" ? "" : "col-span-2"}>
              <Select
                className={tileControl}
                value={source}
                onChange={setSource}
                options={[
                  { value: "salary", label: "Salary" },
                  { value: "cashback", label: "Cashback" },
                  { value: "opening_balance", label: "Opening balance" },
                  { value: "other", label: "Other income" },
                  ...(splits.length > 0 || source === "split_return"
                    ? [{ value: "split_return", label: "Split return, friend paying back" }]
                    : []),
                ]}
              />
            </Tile>
            {source === "split_return" && (
              <Tile Icon={Users} label="For which split bill?">
                <Select
                  className={tileControl}
                  value={splitParentId}
                  onChange={setSplitParentId}
                  placeholder="Select a bill"
                  options={splits.map((s) => ({
                    value: s.entry.id,
                    label: (s.entry.note || s.entry.bucket) + ` (${fmt(s.myCostSoFar)} still out)`,
                  }))}
                />
              </Tile>
            )}
            <Tile Icon={CalendarDays} label="Date">
              <input className={tileControl} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Tile>
            <Tile Icon={AlignLeft} label="Note">
              <input className={tileControl} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} />
            </Tile>
          </div>
          {source === "split_return" && (
            <p className="mt-2.5 px-1 text-xs text-slate-500 dark:text-slate-400">
              Won't count as income. It reduces that bill's cost instead.
            </p>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Tile Icon={Shapes} label="Category">
              <BucketSelect className={tileControl} value={bucket} onChange={setBucket} />
            </Tile>
            <Tile Icon={Landmark} label="Paid with">
              {openAccounts.length > 0 ? (
                <Select
                  className={tileControl}
                  value={paidWith}
                  onChange={setPaidWith}
                  options={[
                    { value: "", label: "Cash / UPI" },
                    ...openAccounts.map((a) => ({ value: a.id, label: a.name })),
                  ]}
                />
              ) : (
                <div className="text-[17px] font-medium text-[#e5e2e1]">Cash / UPI</div>
              )}
            </Tile>
            <Tile Icon={CalendarDays} label="Date">
              <input className={tileControl} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Tile>
            <Tile Icon={AlignLeft} label="Note">
              <input className={tileControl} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} />
            </Tile>
            {showDebts && (
              <Tile Icon={HandCoins} label="Which debt?" className="col-span-2">
                <Select
                  className={tileControl}
                  value={debtId}
                  onChange={setDebtId}
                  options={[
                    { value: "", label: "None" },
                    ...openDebts.map((d) => ({ value: d.id, label: `${d.name} (${fmt(debtOutstanding(entries, d))} left)` })),
                  ]}
                />
              </Tile>
            )}
          </div>

          {paidWith && (
            <p className="mt-2.5 px-1 text-xs text-slate-500 dark:text-slate-400">
              Counts as spending now. Your cash stays untouched until you pay the bill.
            </p>
          )}

          {!editing && (
            <button
              type="button"
              onClick={() => setSplitOn((o) => !o)}
              className={
                "mt-3 flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-left transition " +
                (splitOn
                  ? "border-[#e2e8f0]/40 bg-[#201f1f]"
                  : "border-[#e2e8f0]/8 bg-[#1c1b1b] hover:border-[#e2e8f0]/20")
              }
            >
              <Users size={17} className={splitOn ? "text-[#e5e2e1]" : "text-[#6f7276]"} />
              <span className="flex-1">
                <span className="block text-[13px] font-bold">Split bill</span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Friends will pay you back. Record returns from Home, and what's left is your share
                </span>
              </span>
              <span
                className={
                  "flex h-5 w-5 items-center justify-center rounded-md border " +
                  (splitOn ? "border-[#e2e8f0] bg-[#e2e8f0] text-[#131313]" : "border-[#44474a]")
                }
              >
                {splitOn && <Check size={13} strokeWidth={3} />}
              </span>
            </button>
          )}

          {(isSentBucket(bucket) || splitOn) && (
            <>
              <label className="lbl !mt-5">Who owes this back?</label>
              <input
                className="inp"
                placeholder="Like Vikram, clubs their items together"
                list="add-owed-by-list"
                value={owedBy}
                onChange={(e) => setOwedBy(e.target.value)}
              />
              <datalist id="add-owed-by-list">
                {owedByNames(entries).map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </>
          )}

          <label className="lbl !mt-5">Labels</label>
          <input
            className="inp"
            placeholder="Group by trip, event or type, like kerala trip or food"
            value={subTag}
            onChange={(e) => setSubTag(e.target.value)}
          />
          <TagChips current={subTag} onPick={setSubTag} />
        </>
      )}

      <button className="btn mt-6 flex items-center justify-center gap-2 font-mono !text-[14px] uppercase !tracking-[0.08em]" onClick={save}>
        <Check size={16} strokeWidth={2.5} />
        {editing ? "Save changes" : "Save transaction"}
      </button>
      {editing && (
        <button
          className="btn-secondary mt-2.5"
          onClick={() => {
            clearEdit();
            go("history");
          }}
        >
          Cancel edit
        </button>
      )}
    </div>
  );
}
