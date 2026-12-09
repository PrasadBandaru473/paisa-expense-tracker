import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, todayStr, prettyNote } from "../lib/format.js";
import { sentOutItems, isSplitReturn, proposeDistribution } from "../lib/logic.js";
import { collectGroups, owedByNames } from "../lib/collect.js";
import { IconTile } from "../components/Icons.jsx";
import KebabMenu from "../components/KebabMenu.jsx";
import { Empty } from "../components/EntryRow.jsx";
import { Send, Plus, Check, ArrowLeft, Link2, ArrowUpRight, Users, UserPen, HandCoins } from "lucide-react";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

// Money to collect, clubbed by who owes it. Each person/group shows one total,
// takes a lump repayment split across their items, and can be settled item by item.
export default function SentOut({ go }) {
  const app = useApp();
  const { entries, addSplitReturns, setSplitState, linkReturn, settleWithNote, setOwedBy, navGo } = app;
  const groups = useMemo(() => collectGroups(entries), [entries]);
  const names = useMemo(() => owedByNames(entries), [entries]);
  const settled = useMemo(() => sentOutItems(entries).filter((i) => i.entry.split_state === "settled"), [entries]);
  const untracked = useMemo(() => sentOutItems(entries).filter((i) => !i.entry.split_state), [entries]);
  const grandTotal = groups.reduce((s, g) => s + g.total, 0);

  const [panel, setPanel] = useState({}); // itemId -> "return" | "settle" | "link" | "name"
  const [retAmt, setRetAmt] = useState({});
  const [retNote, setRetNote] = useState({});
  const [nameVal, setNameVal] = useState({});
  // group lump collect
  const [lump, setLump] = useState({}); // groupKey -> amount
  const [lumpOpen, setLumpOpen] = useState(null);
  const [alloc, setAlloc] = useState({});
  const [lumpNote, setLumpNote] = useState("");

  const candidateCredits = entries
    .filter((e) => e.status === "active" && e.type === "credit" && !isSplitReturn(e) && e.credit_source !== "salary" && e.credit_source !== "cashback")
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8);

  const quickReturn = async (item) => {
    const amt = parseFloat(retAmt[item.entry.id]);
    if (!(amt > 0)) return alertDlg("Enter the amount you got back");
    if (amt > item.outstanding && !(await confirmDlg(`That's more than the ${fmt(item.outstanding)} outstanding. Record anyway?`))) return;
    if (await addSplitReturns([{ parentId: item.entry.id, amount: amt, date: todayStr(), note: (retNote[item.entry.id] || "").trim() || null }])) {
      setRetAmt((m) => ({ ...m, [item.entry.id]: "" }));
      setRetNote((m) => ({ ...m, [item.entry.id]: "" }));
      setPanel((m) => ({ ...m, [item.entry.id]: null }));
    }
  };

  // lump repayment for a whole group, proportional then editable
  const openLump = (g, key) => {
    setLumpOpen(lumpOpen === key ? null : key);
    setLump((m) => ({ ...m, [key]: "" }));
    setAlloc({});
    setLumpNote("");
  };
  const onLumpAmount = (g, key, value) => {
    setLump((m) => ({ ...m, [key]: value }));
    const amt = parseFloat(value) || 0;
    const proposal = proposeDistribution(g.items.map((i) => ({ myCostSoFar: i.outstanding })), amt);
    const next = {};
    g.items.forEach((i, idx) => (next[i.entry.id] = String(proposal[idx] || 0)));
    setAlloc(next);
  };
  const confirmLump = async (g) => {
    const list = g.items
      .map((i) => ({ parentId: i.entry.id, amount: parseFloat(alloc[i.entry.id]) || 0, date: todayStr(), note: lumpNote.trim() || null }))
      .filter((x) => x.amount > 0);
    if (!list.length) return alertDlg("Nothing allocated yet");
    if (await addSplitReturns(list)) {
      setLumpOpen(null);
      setAlloc({});
      setLumpNote("");
    }
  };

  const saveName = async (item) => {
    if (await setOwedBy(item.entry.id, nameVal[item.entry.id] || "")) {
      setPanel((m) => ({ ...m, [item.entry.id]: null }));
    }
  };

  return (
    <>
      <div className="mb-4 mt-1 flex items-center gap-2.5">
        <button className="icon-btn" onClick={() => go("home")} title="Back" aria-label="Back">
          <ArrowLeft size={16} />
        </button>
        <div className="flex-1">
          <div className="text-[15px] font-bold">Money to collect</div>
          <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
            Loans and split bills, clubbed by who owes you. Repayments never count as income.
          </div>
        </div>
        {grandTotal > 0 && <span className="tnum text-sm font-extrabold text-amber-600 dark:text-amber-400">{fmt(grandTotal)}</span>}
      </div>

      {groups.length === 0 && (
        <div className="card">
          <Empty>Nothing to collect. Lent money and open split bills show up here.</Empty>
        </div>
      )}

      {groups.map((g, gi) => {
        const key = g.name ? g.name.toLowerCase() : "__unnamed__";
        return (
          <div key={key} className="card">
            {/* group header: name + total + lump collect */}
            <div className="flex items-center gap-3 border-b border-[#e2e8f0]/8 pb-3">
              <IconTile Icon={g.name ? HandCoins : Send} size={40} iconSize={18} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">{g.name || "Not assigned to anyone"}</div>
                <div className="mt-0.5 font-mono text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                  {g.items.length} item{g.items.length === 1 ? "" : "s"}
                  {g.lentTotal > 0 && g.splitTotal > 0
                    ? ` · ${fmt(g.lentTotal)} lent · ${fmt(g.splitTotal)} split`
                    : g.splitTotal > 0
                      ? " · split bills"
                      : " · lent"}
                </div>
              </div>
              <div className="text-right">
                <div className="tnum text-[19px] font-bold leading-tight text-amber-600 dark:text-amber-400">{fmt(g.total)}</div>
              </div>
            </div>

            {g.items.length > 1 && (
              <div className="pt-3">
                <button
                  className={"chip !px-3.5 !py-2 " + (lumpOpen === key ? "" : "chip-primary")}
                  onClick={() => openLump(g, key)}
                >
                  <Plus size={13} /> Got a lump sum back
                </button>
              </div>
            )}

            {lumpOpen === key && (
              <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
                <span className="mini-lbl">How much did {g.name || "they"} pay back?</span>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400 dark:text-slate-500">₹</span>
                  <input
                    className="inp !py-2 !pl-8 !text-sm font-bold"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={lump[key] || ""}
                    onChange={(e) => onLumpAmount(g, key, e.target.value)}
                    autoFocus
                  />
                </div>
                <p className="mb-2 mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                  Split across their items, adjust before confirming:
                </p>
                {g.items.map((i) => (
                  <div key={i.entry.id} className="mb-1.5 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[11.5px] text-[#c5c6cb]">
                      {prettyNote(i.entry.note) || i.entry.bucket}
                      <span className="ml-1.5 font-mono text-[10px] text-[#6f7276]">{fmt(i.outstanding)} out</span>
                    </span>
                    <div className="relative flex-none">
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500">₹</span>
                      <input
                        className="inp !w-24 !py-1.5 !pl-6 text-right !text-xs font-bold"
                        type="number"
                        min="0"
                        placeholder="0"
                        value={alloc[i.entry.id] || ""}
                        onChange={(e) => setAlloc((m) => ({ ...m, [i.entry.id]: e.target.value }))}
                      />
                    </div>
                  </div>
                ))}
                <input
                  className="inp mb-2.5 mt-1 !py-2 !text-xs"
                  placeholder="Note, like gpay settlement"
                  value={lumpNote}
                  onChange={(e) => setLumpNote(e.target.value)}
                />
                <div className="flex gap-2">
                  <button className="chip chip-primary !px-4 !py-2" onClick={() => confirmLump(g)}>
                    Record returns
                  </button>
                  <button className="chip !px-3 !py-2" onClick={() => setLumpOpen(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* the items themselves */}
            {g.items.map((i) => {
              const pct = Math.round(Math.min(100, (i.received / Number(i.entry.amount)) * 100 || 0));
              return (
                <div key={i.entry.id} className="border-b border-[#e2e8f0]/6 py-3 last:border-b-0">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold">
                        {prettyNote(i.entry.note) || i.entry.bucket}
                        {!i.isLent && (
                          <span className="ml-1.5 rounded-full bg-[#2a2a2a] px-1.5 py-0.5 align-middle font-mono text-[9.5px] font-medium uppercase text-[#c5c6cb]">
                            split
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                        {i.entry.date} · sent {fmt(i.entry.amount)} · got back {fmt(i.received)}
                      </div>
                    </div>
                    <span className="tnum flex-none text-sm font-bold text-amber-600 dark:text-amber-400">{fmt(i.outstanding)}</span>
                    <KebabMenu
                      title="Collect actions"
                      items={[
                        {
                          Icon: Plus,
                          label: "Got money back",
                          onClick: () => setPanel((m) => ({ ...m, [i.entry.id]: m[i.entry.id] === "return" ? null : "return" })),
                        },
                        {
                          Icon: UserPen,
                          label: i.entry.owed_by ? "Change who owes" : "Set who owes",
                          onClick: () => {
                            setNameVal((m) => ({ ...m, [i.entry.id]: i.entry.owed_by || "" }));
                            setPanel((m) => ({ ...m, [i.entry.id]: m[i.entry.id] === "name" ? null : "name" }));
                          },
                        },
                        {
                          Icon: Link2,
                          label: "Link existing credit",
                          onClick: () => setPanel((m) => ({ ...m, [i.entry.id]: m[i.entry.id] === "link" ? null : "link" })),
                        },
                        {
                          Icon: Check,
                          label: "Mark settled",
                          onClick: () => setPanel((m) => ({ ...m, [i.entry.id]: m[i.entry.id] === "settle" ? null : "settle" })),
                        },
                        { Icon: ArrowUpRight, label: "View in history", onClick: () => navGo("openParent", i.entry.id) },
                      ]}
                    />
                  </div>

                  {i.received > 0 && (
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div className="bar-anim h-full rounded-full bg-amber-500" style={{ width: pct + "%" }} />
                    </div>
                  )}

                  {panel[i.entry.id] === "return" && (
                    <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/40">
                      <div className="relative flex-none">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500">₹</span>
                        <input
                          className="inp !w-24 !py-2 !pl-6 text-right !text-xs font-bold"
                          type="number"
                          min="0"
                          placeholder="0"
                          value={retAmt[i.entry.id] || ""}
                          onChange={(e) => setRetAmt((m) => ({ ...m, [i.entry.id]: e.target.value }))}
                          onKeyDown={(e) => e.key === "Enter" && quickReturn(i)}
                          autoFocus
                        />
                      </div>
                      <input
                        className="inp min-w-0 flex-1 !py-2 !text-xs"
                        placeholder="Note, optional"
                        value={retNote[i.entry.id] || ""}
                        onChange={(e) => setRetNote((m) => ({ ...m, [i.entry.id]: e.target.value }))}
                        onKeyDown={(e) => e.key === "Enter" && quickReturn(i)}
                      />
                      <button className="chip chip-primary flex-none !px-3 !py-2" onClick={() => quickReturn(i)}>
                        Add
                      </button>
                    </div>
                  )}

                  {panel[i.entry.id] === "name" && (
                    <div className="mt-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
                      <span className="mini-lbl">Who owes this back?</span>
                      <div className="flex items-center gap-2">
                        <input
                          className="inp min-w-0 flex-1 !py-2 !text-xs"
                          placeholder="Like Vikram"
                          list="owed-by-list"
                          value={nameVal[i.entry.id] || ""}
                          onChange={(e) => setNameVal((m) => ({ ...m, [i.entry.id]: e.target.value }))}
                          onKeyDown={(e) => e.key === "Enter" && saveName(i)}
                          autoFocus
                        />
                        <button className="chip chip-primary flex-none !px-3 !py-2" onClick={() => saveName(i)}>
                          Save
                        </button>
                      </div>
                      {names.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {names.map((n) => (
                            <button
                              key={n}
                              className="chip !px-2.5 !py-1 !text-[11px]"
                              onClick={() => setNameVal((m) => ({ ...m, [i.entry.id]: n }))}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {panel[i.entry.id] === "settle" && <SettlePanel item={i} onDone={() => setPanel((m) => ({ ...m, [i.entry.id]: null }))} settleWithNote={settleWithNote} />}

                  {panel[i.entry.id] === "link" && (
                    <div className="mt-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
                      <span className="mini-lbl">Pick the credit that settles this</span>
                      {candidateCredits.length === 0 ? (
                        <p className="py-1 text-[11.5px] text-slate-400 dark:text-slate-500">
                          No unlinked credits found. Record it with "Got money back" instead.
                        </p>
                      ) : (
                        candidateCredits.map((c) => (
                          <button
                            key={c.id}
                            className="mb-1.5 flex w-full cursor-pointer items-center justify-between rounded-lg bg-[#242323] px-3 py-2 text-left text-xs font-semibold hover:bg-[#2f2e2e]"
                            onClick={async () => {
                              if (await linkReturn(c.id, i.entry.id)) setPanel((m) => ({ ...m, [i.entry.id]: null }));
                            }}
                          >
                            <span className="truncate">{prettyNote(c.note) || "Income"} · {c.date}</span>
                            <span className="tnum ml-2 flex-none text-emerald-600 dark:text-emerald-400">{fmt(c.amount)}</span>
                          </button>
                        ))
                      )}
                      <button className="chip mt-1 !px-3 !py-1.5" onClick={() => setPanel((m) => ({ ...m, [i.entry.id]: null }))}>
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}

      {untracked.length > 0 && (
        <div className="card">
          <div className="card-title">Lent, not tracked</div>
          {untracked.map((i) => (
            <div key={i.entry.id} className="flex items-center gap-3 border-b border-[#e2e8f0]/6 py-2.5 last:border-b-0">
              <IconTile Icon={Send} size={34} iconSize={15} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold">{prettyNote(i.entry.note) || i.entry.bucket}</div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">{i.entry.date}</div>
              </div>
              <span className="tnum flex-none text-[13px] font-bold">{fmt(i.entry.amount)}</span>
              <button className="chip !px-3 !py-1.5" onClick={() => setSplitState(i.entry.id, "open", "Now tracked ✓")}>
                Track
              </button>
            </div>
          ))}
        </div>
      )}

      {settled.length > 0 && (
        <div className="card">
          <div className="card-title">Settled</div>
          {settled.map((i) => (
            <div key={i.entry.id} className="flex items-center gap-3 border-b border-[#e2e8f0]/6 py-2.5 last:border-b-0">
              <IconTile Icon={Check} size={34} iconSize={15} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold">{prettyNote(i.entry.note) || i.entry.bucket}</div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {i.entry.owed_by ? `${i.entry.owed_by} · ` : ""}got back {fmt(i.received)} of {fmt(i.entry.amount)}
                </div>
              </div>
              <button className="chip !px-3 !py-1.5" onClick={() => setSplitState(i.entry.id, "open", "Reopened")}>
                Reopen
              </button>
            </div>
          ))}
        </div>
      )}

      <datalist id="owed-by-list">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </>
  );
}

function SettlePanel({ item, onDone, settleWithNote }) {
  const [note, setNote] = useState("");
  return (
    <div className="mt-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
      <span className="mini-lbl">How was this settled? (optional)</span>
      <input
        className="inp !py-2 !text-xs"
        placeholder="Like returned in cash, or adjusted against dinner"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        autoFocus
      />
      <div className="mt-2 flex gap-2">
        <button
          className="chip chip-primary !px-4 !py-2"
          onClick={async () => {
            if (await settleWithNote(item.entry.id, note)) onDone();
          }}
        >
          Mark settled
        </button>
        <button className="chip !px-4 !py-2" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}
