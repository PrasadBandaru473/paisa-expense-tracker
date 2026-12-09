import { useEffect, useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, prettyNote, CREDIT_SOURCES } from "../lib/format.js";
import { IconTile, bucketIcon, bucketColor, CREDIT_ICON, CREDIT_COLOR } from "./Icons.jsx";
import { Pencil, Undo2, RotateCw, Trash2, ArchiveRestore, History as HistoryIcon, Users, Plus, Check, RotateCcw } from "lucide-react";
import KebabMenu from "./KebabMenu.jsx";
import TagChips from "./TagChips.jsx";
import { splitReturnsOf, isSplitReturn, openSplits, tagsSummary, isSentBucket } from "../lib/logic.js";
import { todayStr, uid } from "../lib/format.js";
import { Link2, Unlink, ArrowUpRight, CalendarDays, Tag, Star } from "lucide-react";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

const editStamp = (iso) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function EntryRow({ entry: e, actions = false, onEdit, bin = false, hideDate = false, focused = false }) {
  const [showEdits, setShowEdits] = useState(false);
  const [showSplit, setShowSplit] = useState(focused);
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [retVal, setRetVal] = useState("");
  const [retNote, setRetNote] = useState("");
  const [tagEditor, setTagEditor] = useState(false);
  const [tagVal, setTagVal] = useState("");
  const { debts, settings, entries, accounts, setEntryStatus, addSplitReturns, setSplitState, linkReturn, unlinkReturn, setEntryTag, navGo, saveSettings } = useApp();
  const isCredit = e.type === "credit";
  const reverted = e.status === "reverted";
  const debt = e.debt_id ? debts.find((d) => d.id === e.debt_id) : null;

  // split bill wiring (lent-bucket entries use the same machinery but read as
  // "tracking", not "split" — they're loans, not shared bills)
  const isParentSplit = e.type === "expense" && !!e.split_state;
  const isLent = isSentBucket(e.bucket);
  const returns = isParentSplit ? splitReturnsOf(entries, e.id) : [];
  const received = returns.reduce((s, r) => s + Number(r.amount), 0);
  const isReturn = isSplitReturn(e);
  const splitParent = isReturn && e.parent_id ? entries.find((x) => x.id === e.parent_id) : null;

  // payment accounts (cards / pay-later)
  const account = e.account_id ? (accounts || []).find((a) => a.id === e.account_id) : null;
  const isBillPayment = e.type === "expense" && !!e.account_id && !e.bucket;

  const title = isReturn
    ? prettyNote(e.note) || "Split return"
    : isBillPayment
      ? prettyNote(e.note) || `${account?.name || "Card"} bill payment`
      : prettyNote(e.note) || (isCredit ? CREDIT_SOURCES[e.credit_source] || "Income" : e.bucket);
  const sub = [
    hideDate ? null : e.date,
    isReturn ? "split return" : isCredit ? "Income" : isBillPayment ? "bill payment" : e.bucket || null,
    !isBillPayment && account ? `via ${account.name}` : null,
    e.owed_by ? `owed by ${e.owed_by}` : null,
    e.sub_tag,
    debt ? "→ " + debt.name : null,
    splitParent ? "→ " + (prettyNote(splitParent.note) || splitParent.bucket) : null,
    // gross/returns live in the amount column now, so don't repeat them here
  ]
    .filter(Boolean)
    .join(" · ");

  const Icon = isCredit ? CREDIT_ICON : bucketIcon(e.bucket);
  const color = isCredit ? CREDIT_COLOR : bucketColor(settings.buckets, e.bucket);

  const revert = async () => {
    if (!reverted && !await confirmDlg("Revert this entry? It will be excluded from all totals (you can un-revert anytime).")) return;
    setEntryStatus(e.id, reverted ? "active" : "reverted", reverted ? "Restored ✓" : "Reverted ↩");
  };

  const del = async () => {
    if (!await confirmDlg("Move this transaction to the bin? It won't be counted anywhere, but you can restore it from the bin in History anytime.")) return;
    setEntryStatus(e.id, "deleted", "Moved to bin");
  };

  const restore = async () => {
    if (!await confirmDlg("Restore this transaction? It will be counted in your balance and reports again.")) return;
    setEntryStatus(e.id, "active", "Restored ✓");
  };

  const edits = e.edits || [];

  const recordReturn = async () => {
    const amt = parseFloat(retVal);
    if (!(amt > 0)) return alertDlg("Enter the amount you received");
    if (await addSplitReturns([{ parentId: e.id, amount: amt, date: todayStr(), note: retNote.trim() || null }])) {
      setRetVal("");
      setRetNote("");
    }
  };

  const settleSplit = async () => {
    if (!await confirmDlg(`Mark this split as settled? The remaining ${fmt(Math.max(0, e.amount - received))} becomes your final share.`)) return;
    setSplitState(e.id, "settled", "Split settled ✓");
  };

  return (
    <div
      className={
        "row-anim border-b border-slate-100 last:border-b-0 dark:border-slate-800 " +
        (focused ? "-mx-2 rounded-xl bg-sky-50/70 px-2 ring-1 ring-sky-300/60 dark:bg-sky-900/20 dark:ring-sky-700/60" : "")
      }
    >
    <div className={"flex items-center " + (isReturn ? "gap-2.5 py-2" : "gap-3 py-3.5")}>
      <span className={reverted ? "opacity-40" : ""}>
        <IconTile Icon={Icon} color={color} size={isReturn ? 30 : 40} iconSize={isReturn ? 14 : 18} />
      </span>
      <div className={"min-w-0 flex-1 " + (reverted ? "opacity-45" : "")}>
        <div className={isReturn ? "text-[12.5px] font-medium text-slate-600 dark:text-slate-300" : "text-sm font-semibold"}>
          <span className={"block min-w-0 max-w-full truncate " + (reverted ? "line-through" : "")}>{title}</span>
        </div>
        <div className="mt-1 truncate font-mono text-[10.5px] font-medium tracking-[0.02em] text-slate-500 dark:text-slate-400">{sub}</div>
        {/* status pills on their own row: never fight the title or wrap oddly */}
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 [&>*]:!ml-0 empty:hidden">
          {reverted && (
            <span className="ml-1.5 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-600 no-underline dark:bg-red-950 dark:text-red-400">
              reverted
            </span>
          )}
          {isParentSplit && (
            <button
              className={
                "ml-1.5 inline-flex cursor-pointer items-center gap-0.5 rounded-full px-1.5 py-0.5 align-middle text-[10px] font-bold no-underline " +
                (e.split_state === "settled"
                  ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300"
                  : "bg-violet-100 text-violet-700 hover:bg-violet-200 dark:bg-violet-900/50 dark:text-violet-300")
              }
              title={isLent ? "View tracking details" : "View split details"}
              onClick={() => setShowSplit((s) => !s)}
            >
              <Users size={10} />
              {isLent
                ? e.split_state === "settled" ? "collected" : "tracking"
                : `split${e.split_state === "settled" ? " · settled" : ""}`}
            </button>
          )}
          {edits.length > 0 && (
            <button
              // outline (not tinted) so it never reads as a split/status pill
              className="ml-1.5 inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-[#e2e8f0]/20 bg-transparent px-1.5 py-0.5 align-middle text-[10px] font-semibold text-[#9b9b99] no-underline hover:border-[#e2e8f0]/40 hover:text-[#c5c6cb]"
              title="View edit history"
              onClick={() => setShowEdits((s) => !s)}
            >
              <HistoryIcon size={10} /> edited{edits.length > 1 ? " ×" + edits.length : ""}
            </button>
          )}
        </div>
      </div>
      {isParentSplit && received > 0 && !reverted ? (
        // netted split: lead with YOUR cost, the gross and returns beneath
        <div className="text-right">
          <div className="tnum whitespace-nowrap text-sm font-bold">−{fmt(Math.max(0, e.amount - received))}</div>
          <div className="tnum whitespace-nowrap font-mono text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
            of {fmt(e.amount)} · {fmt(received)} back
          </div>
        </div>
      ) : (
        <div
          className={
            "tnum whitespace-nowrap font-bold " +
            (isReturn ? "text-[12.5px] " : "text-sm ") +
            (reverted ? "line-through opacity-45 " : "") +
            (isCredit ? (isReturn ? "text-emerald-600/80 dark:text-emerald-400/80" : "text-emerald-600 dark:text-emerald-400") : "")
          }
        >
          {isCredit ? "+" : "−"}
          {fmt(e.amount)}
        </div>
      )}
      {bin && (
        <button
          className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-300"
          title="Restore"
          onClick={restore}
        >
          <ArchiveRestore size={13} /> Restore
        </button>
      )}
      {actions && !bin && (
        <KebabMenu
          items={[
            ...(!isBillPayment ? [{ Icon: Pencil, label: "Edit", onClick: () => onEdit(e) }] : []),
            {
              Icon: Tag,
              label: e.sub_tag ? "Edit label" : "Add label",
              onClick: () => {
                setTagVal(e.sub_tag || "");
                setTagEditor((s) => !s);
              },
            },
            // convert an ordinary expense into a split bill (and back, while empty)
            ...(e.type === "expense" && !e.split_state && !reverted
              ? [{ Icon: Users, label: "Make split bill", onClick: () => setSplitState(e.id, "open", "Now a split bill ✓") }]
              : []),
            ...(isParentSplit && !reverted
              ? [{
                  Icon: Unlink,
                  label: "Remove split",
                  onClick: () => {
                    if (returns.length) return alertDlg("This split has linked returns. Unlink or delete them first.");
                    setSplitState(e.id, null, "No longer a split bill");
                  },
                }]
              : []),
            // convert an ordinary credit into a split return (and back)
            ...(isCredit && !isReturn && !reverted
              ? [{
                  Icon: Link2,
                  label: "Link as split return",
                  onClick: () => {
                    if (!openSplits(entries).length) return alertDlg("No open split bills to link this to.");
                    setShowLinkPicker((s) => !s);
                  },
                }]
              : []),
            ...(isReturn && !reverted && splitParent
              ? [{
                  Icon: ArrowUpRight,
                  label: "View parent bill",
                  onClick: () => navGo("openParent", e.parent_id),
                },
                {
                  // one received payment may be distributed across several bills —
                  // the day view shows all of them together
                  Icon: CalendarDays,
                  label: "View this day",
                  onClick: () => navGo("goInsights", "day", e.date),
                }]
              : []),
            ...(isReturn && !reverted
              ? [{
                  Icon: Unlink,
                  label: "Unlink from split",
                  onClick: async () => {
                    if (!await confirmDlg("Unlink this return? It will count as normal income again and the split's cost goes back up.")) return;
                    unlinkReturn(e.id);
                  },
                }]
              : []),
            ...(e.type === "expense" && !isBillPayment
              ? [{
                  Icon: Star,
                  label: "Save as favourite",
                  onClick: () =>
                    saveSettings(
                      {
                        ...settings,
                        favourites: [
                          ...(settings.favourites || []),
                          { id: uid(), amount: e.amount, note: e.note || null, bucket: e.bucket, account_id: e.account_id || null, sub_tag: e.sub_tag || null },
                        ],
                      },
                      "Saved as favourite ✓"
                    ),
                }]
              : []),
            { Icon: reverted ? RotateCw : Undo2, label: reverted ? "Un-revert" : "Revert", onClick: revert },
            { Icon: Trash2, label: "Move to bin", danger: true, onClick: del },
          ]}
        />
      )}
    </div>

    {tagEditor && (
      <div className="mb-3 ml-12 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
        <div className="mini-lbl !mb-1.5">Label: group by trip, event or type</div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="inp min-w-0 flex-1 !py-2 !text-xs"
            placeholder="Like kerala trip or food"
            value={tagVal}
            onChange={(ev) => setTagVal(ev.target.value)}
            onKeyDown={async (ev) => {
              if (ev.key === "Enter" && (await setEntryTag(e.id, tagVal))) setTagEditor(false);
            }}
            autoFocus
          />
          <button
            className="chip chip-primary !px-3 !py-2"
            onClick={async () => {
              if (await setEntryTag(e.id, tagVal)) setTagEditor(false);
            }}
          >
            Save
          </button>
          {e.sub_tag && (
            <button
              className="chip chip-danger !px-3 !py-2"
              onClick={async () => {
                if (await setEntryTag(e.id, null)) setTagEditor(false);
              }}
            >
              Remove label
            </button>
          )}
          <button className="chip !px-3 !py-2" onClick={() => setTagEditor(false)}>Cancel</button>
        </div>
        <TagChips current={tagVal} onPick={setTagVal} />
      </div>
    )}

    {showLinkPicker && (
      <div className="mb-3 ml-12 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
        <div className="mini-lbl !mb-1.5">Link this {fmt(e.amount)} to which split bill?</div>
        {openSplits(entries).map((s) => (
          <button
            key={s.entry.id}
            className="mb-1.5 flex w-full cursor-pointer items-center justify-between rounded-lg bg-white px-3 py-2 text-left text-xs font-semibold shadow-sm hover:bg-violet-50 dark:bg-slate-900 dark:hover:bg-violet-950/40"
            onClick={async () => {
              if (Number(e.amount) > s.myCostSoFar && !await confirmDlg(`That's more than the ${fmt(s.myCostSoFar)} still out on "${s.entry.note || s.entry.bucket}". Link anyway?`)) return;
              if (await linkReturn(e.id, s.entry.id)) setShowLinkPicker(false);
            }}
          >
            <span className="truncate">{s.entry.note || s.entry.bucket}</span>
            <span className="ml-2 flex-none text-violet-600 dark:text-violet-400">{fmt(s.myCostSoFar)} out</span>
          </button>
        ))}
        <button className="chip mt-1 !px-3 !py-1.5" onClick={() => setShowLinkPicker(false)}>Cancel</button>
      </div>
    )}

    {showSplit && isParentSplit && (
      <div className="mb-3 ml-12 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
        <div className="mini-lbl !mb-1.5">
          {isLent ? "Lent" : "Split bill"}: {isLent ? "sent" : "paid"} {fmt(e.amount)}, got back {fmt(received)},{" "}
          {e.split_state === "settled" ? (isLent ? "written off" : "final share") : isLent ? "still out" : "cost so far"}{" "}
          {fmt(Math.max(0, e.amount - received))}
        </div>
        {returns.map((r) => (
          <div key={r.id} className="flex items-center justify-between border-b border-slate-200/60 py-1.5 text-[11.5px] last:border-b-0 dark:border-slate-700/50">
            <span className="text-slate-500 dark:text-slate-400">{r.date}</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400">+{fmt(r.amount)}</span>
          </div>
        ))}
        {returns.length === 0 && (
          <div className="py-1 text-[11.5px] text-slate-400 dark:text-slate-500">No returns recorded yet</div>
        )}
        {e.status === "active" && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {e.split_state === "open" ? (
              <>
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 dark:text-slate-500">₹</span>
                  <input
                    className="inp !w-24 !py-1.5 !pl-6 text-right !text-xs font-bold"
                    type="number" min="0" placeholder="0"
                    value={retVal}
                    onChange={(ev) => setRetVal(ev.target.value)}
                    onKeyDown={(ev) => ev.key === "Enter" && recordReturn()}
                  />
                </div>
                <input
                  className="inp min-w-0 flex-1 !py-1.5 !text-xs"
                  placeholder="Note, like ravi gpay"
                  value={retNote}
                  onChange={(ev) => setRetNote(ev.target.value)}
                  onKeyDown={(ev) => ev.key === "Enter" && recordReturn()}
                />
                <button className="chip chip-primary !px-3 !py-1.5" onClick={recordReturn}>
                  <Plus size={12} /> Return
                </button>
                <button className="chip !px-3 !py-1.5" onClick={settleSplit}>
                  <Check size={12} /> Settle
                </button>
              </>
            ) : (
              <button className="chip !px-3 !py-1.5" onClick={() => setSplitState(e.id, "open", "Split reopened")}>
                <RotateCcw size={12} /> Reopen split
              </button>
            )}
          </div>
        )}
        <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-200/60 pt-2 dark:border-slate-700/50">
          <CalendarDays size={12} className="text-slate-400 dark:text-slate-500" />
          <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">View in insights:</span>
          {[["day", "Day"], ["week", "Week"], ["month", "Month"]].map(([m, label]) => (
            <button key={m} className="chip !px-2.5 !py-1 !text-[10.5px]" onClick={() => navGo("goInsights", m, e.date)}>
              {label}
            </button>
          ))}
        </div>
      </div>
    )}

    {showEdits && edits.length > 0 && (
      <div className="mb-2.5 ml-12 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/40">
        <div className="mini-lbl !mb-1.5">Edit history, earlier versions</div>
        {[...edits].reverse().map((ed, i) => {
          const p = ed.prev || {};
          const wasCredit = p.type === "credit";
          const desc = [
            (wasCredit ? "+" : "−") + fmt(p.amount),
            wasCredit ? CREDIT_SOURCES[p.credit_source] || "Income" : p.bucket,
            p.note,
            p.date,
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <div key={i} className="border-b border-slate-200/60 py-1.5 text-[11.5px] last:border-b-0 dark:border-slate-700/50">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{desc}</span>
              <span className="ml-1.5 text-slate-400 dark:text-slate-500">until {editStamp(ed.at)}</span>
            </div>
          );
        })}
      </div>
    )}
    </div>
  );
}

export const Empty = ({ children }) => (
  <div className="px-2 py-5 text-center text-[13.5px] text-slate-500 dark:text-slate-400">{children}</div>
);
