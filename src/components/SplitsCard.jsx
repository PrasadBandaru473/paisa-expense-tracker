import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, todayStr, prettyNote } from "../lib/format.js";
import { openSplits, proposeDistribution, isSentBucket } from "../lib/logic.js";
import { IconTile } from "./Icons.jsx";
import KebabMenu from "./KebabMenu.jsx";
import { Users, Check, Shuffle, Plus } from "lucide-react";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

// "Split bills to collect": every open split bill, money still out with friends.
export default function SplitsCard() {
  const app = useApp();
  const { entries, addSplitReturns, setSplitState } = app;
  // sent-out receivables have their own page — keep this card to group bills only
  const splits = useMemo(() => openSplits(entries).filter((s) => !isSentBucket(s.entry.bucket)), [entries]);
  const [retAmt, setRetAmt] = useState({}); // per-split quick return input
  const [retNote, setRetNote] = useState({}); // per-split return note
  const [distNote, setDistNote] = useState("");
  const [distOpen, setDistOpen] = useState(false);
  const [distAmt, setDistAmt] = useState("");
  const [alloc, setAlloc] = useState({});

  if (!splits.length) return null;

  const total = splits.reduce((s, x) => s + x.myCostSoFar, 0);

  const quickReturn = async (s) => {
    const amt = parseFloat(retAmt[s.entry.id]);
    if (!(amt > 0)) return alertDlg("Enter the amount you received");
    if (amt > s.myCostSoFar && !await confirmDlg(`That's more than the ${fmt(s.myCostSoFar)} still out on this bill. Record anyway?`)) return;
    if (await addSplitReturns([{ parentId: s.entry.id, amount: amt, date: todayStr(), note: (retNote[s.entry.id] || "").trim() || null }])) {
      setRetAmt((m) => ({ ...m, [s.entry.id]: "" }));
      setRetNote((m) => ({ ...m, [s.entry.id]: "" }));
    }
  };

  const openDistribute = () => {
    setDistOpen((o) => !o);
    setDistAmt("");
    setAlloc({});
  };

  const onDistAmt = (v) => {
    setDistAmt(v);
    const props = proposeDistribution(splits, parseFloat(v) || 0);
    const m = {};
    splits.forEach((s, i) => (m[s.entry.id] = props[i] ? String(props[i]) : ""));
    setAlloc(m);
  };

  const allocated = splits.reduce((sum, s) => sum + (parseFloat(alloc[s.entry.id]) || 0), 0);

  const confirmDistribute = async () => {
    const list = splits
      .map((s) => ({ parentId: s.entry.id, amount: parseFloat(alloc[s.entry.id]) || 0, date: todayStr(), note: distNote.trim() || null }))
      .filter((x) => x.amount > 0);
    if (!list.length) return alertDlg("Nothing allocated yet");
    if (await addSplitReturns(list)) {
      setDistOpen(false);
      setDistAmt("");
      setAlloc({});
      setDistNote("");
    }
  };

  const settle = async (s) => {
    if (!await confirmDlg(`Mark "${s.entry.note || s.entry.bucket}" as settled? The remaining ${fmt(s.myCostSoFar)} becomes your final share.`)) return;
    setSplitState(s.entry.id, "settled", "Split settled ✓");
  };

  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <div className="card-title !mb-0">Split bills to collect</div>
        <span className="text-sm font-extrabold text-violet-600 dark:text-violet-400">{fmt(total)}</span>
      </div>
      <p className="mb-3.5 mt-1 text-[11.5px] text-slate-500 dark:text-slate-400">
        Money still out with friends. Record returns as they come. What's left when you settle is your share.
      </p>

      {splits.length >= 2 && (
        <button className="chip mb-3.5 inline-flex" onClick={openDistribute}>
          <Shuffle size={13} /> Distribute a return across bills
        </button>
      )}

      {distOpen && (
        <div className="mb-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-700/50 dark:bg-slate-800/30">
          <span className="mini-lbl">Total amount received</span>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-bold text-slate-400 dark:text-slate-500">₹</span>
            <input
              className="inp !pl-8 font-extrabold"
              type="number" min="0" placeholder="0"
              value={distAmt}
              onChange={(e) => onDistAmt(e.target.value)}
              autoFocus
            />
          </div>
          <p className="mb-2 mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            Suggested proportionally. Adjust any bill before confirming:
          </p>
          {splits.map((s) => (
            <div key={s.entry.id} className="mb-2 flex items-center gap-2.5">
              <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                {prettyNote(s.entry.note) || s.entry.bucket}
                <span className="ml-1.5 text-[10.5px] font-normal text-slate-400 dark:text-slate-500">{fmt(s.myCostSoFar)} out</span>
              </span>
              <input
                className="inp !w-24 !py-1.5 text-right !text-xs font-bold"
                type="number" min="0" placeholder="0"
                value={alloc[s.entry.id] || ""}
                onChange={(e) => setAlloc((m) => ({ ...m, [s.entry.id]: e.target.value }))}
              />
            </div>
          ))}
          <div className="mb-2 text-right text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            allocated {fmt(allocated)}{distAmt ? ` of ${fmt(parseFloat(distAmt) || 0)}` : ""}
          </div>
          <input
            className="inp mb-2.5 !py-2 !text-xs"
            placeholder="Note, like ravi gpay"
            value={distNote}
            onChange={(e) => setDistNote(e.target.value)}
          />
          <div className="flex gap-2">
            <button className="btn !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={confirmDistribute}>Record returns</button>
            <button className="btn-secondary !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={() => setDistOpen(false)}>Cancel</button>
          </div>
        </div>
      )}

      {splits.map((s) => {
        const pct = Math.round(Math.min(100, (s.received / Number(s.entry.amount)) * 100 || 0));
        return (
          <div key={s.entry.id} className="mb-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 last:mb-0 dark:border-slate-700/50 dark:bg-slate-800/30">
            <div className="flex items-center gap-3">
              <IconTile Icon={Users} color="#7c3aed" size={40} iconSize={18} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">{prettyNote(s.entry.note) || s.entry.bucket}</div>
                <div className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                  paid {fmt(s.entry.amount)} on {s.entry.date} · got back {fmt(s.received)}
                </div>
              </div>
              <KebabMenu
                title="Split actions"
                items={[{ Icon: Check, label: "Mark settled", onClick: () => settle(s) }]}
              />
            </div>

            <div className="mt-3.5 flex items-end justify-between gap-3">
              <div>
                <div className="mini-lbl !mb-0.5">Still to collect / your share</div>
                <div className="text-[22px] font-extrabold leading-tight text-violet-600 dark:text-violet-400">{fmt(s.myCostSoFar)}</div>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500">₹</span>
                  <input
                    className="inp !w-24 !py-2 !pl-6 text-right !text-xs font-bold"
                    type="number" min="0" placeholder="0"
                    value={retAmt[s.entry.id] || ""}
                    onChange={(e) => setRetAmt((m) => ({ ...m, [s.entry.id]: e.target.value }))}
                    onKeyDown={(e) => e.key === "Enter" && quickReturn(s)}
                  />
                </div>
                <button className="chip chip-primary !px-3 !py-2" onClick={() => quickReturn(s)}>
                  <Plus size={13} /> Return
                </button>
              </div>
            </div>
            <input
              className="inp mt-2 w-full !py-2 !text-xs"
              placeholder="Note, optional"
              value={retNote[s.entry.id] || ""}
              onChange={(e) => setRetNote((m) => ({ ...m, [s.entry.id]: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && quickReturn(s)}
            />
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className="bar-anim h-full rounded-full bg-violet-500" style={{ width: pct + "%" }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>{pct}% returned</span>
              <span>{fmt(s.entry.amount)} paid by you</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
