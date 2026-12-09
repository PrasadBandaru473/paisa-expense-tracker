import { useApp } from "../context/AppContext.jsx";
import { fmt, fmtSigned, prettyNote } from "../lib/format.js";
import {
  balance,
  totalToCollect,
  totalAccountDues,
  totalOutstandingDebt,
  accountOutstanding,
  openSplits,
  debtOutstanding,
  debtPaid,
} from "../lib/logic.js";
import { debtGroups } from "../lib/collect.js";
import { IconTile } from "../components/Icons.jsx";
import { ArrowLeft, Wallet, HandCoins, CreditCard, Landmark, ChevronRight } from "lucide-react";

// Your position as a statement: what you have, what's coming back, what you
// owe — and how they net out. The card-lend overlap is explained where the
// numbers are, instead of crowding the Home hero.
export default function Position({ go }) {
  const { entries, debts, accounts } = useApp();
  const cash = balance(entries);
  const collect = totalToCollect(entries);
  const dues = totalAccountDues(entries, accounts);
  const owed = totalOutstandingDebt(entries, debts);
  const net = cash + collect - dues - owed;

  // how much of the money you'll collect back was swiped on a card:
  // collecting it covers those bills, it doesn't add to your cash cushion
  const onCards = openSplits(entries)
    .filter((s) => s.entry.account_id)
    .reduce((sum, s) => sum + s.myCostSoFar, 0);

  const openAccounts = (accounts || []).filter((a) => !a.closed_at);
  const dGroups = debtGroups(entries, debts, debtOutstanding, debtPaid);

  const Row = ({ sign, label, value, strong }) => (
    <div className={"flex items-baseline justify-between py-2.5 " + (strong ? "" : "border-b border-[#e2e8f0]/6")}>
      <span className={strong ? "text-sm font-bold text-[#e5e2e1]" : "text-[13px] text-[#c5c6cb]"}>
        {sign && <span className="mr-2 inline-block w-3 text-center font-mono text-[#8e9195]">{sign}</span>}
        {label}
      </span>
      <span className={"tnum font-bold " + (strong ? "text-[20px] text-[#e5e2e1]" : "text-sm text-[#e5e2e1]")}>{value}</span>
    </div>
  );

  return (
    <>
      <div className="mb-4 mt-1 flex items-center gap-2.5">
        <button className="icon-btn" onClick={() => go("home")} title="Back" aria-label="Back">
          <ArrowLeft size={16} />
        </button>
        <div className="flex-1">
          <div className="text-[15px] font-bold">Your position</div>
          <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
            Everything that is yours, owed to you, and owed by you
          </div>
        </div>
      </div>

      {/* the statement */}
      <div className="card">
        <Row label="Cash in hand" value={fmtSigned(cash)} />
        <Row sign="+" label="To collect back (splits & lent out)" value={fmt(collect)} />
        <Row sign="−" label="Card & pay-later dues" value={fmt(dues)} />
        <Row sign="−" label="Pending debts & chits" value={fmt(owed)} />
        <Row strong label="Net position" value={fmtSigned(net)} />
        {onCards > 0 && (
          <p className="mt-2 rounded-xl bg-[#201f1f] p-3 text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            {fmt(onCards)} of what you'll collect was paid on cards — it appears in both lines above,
            and they cancel out. Collecting it covers those card bills rather than adding to your cash.
          </p>
        )}
      </div>

      {/* where each number lives */}
      {collect > 0 && (
        <button className="card w-full cursor-pointer text-left transition hover:!border-[#e2e8f0]/25" onClick={() => go("sentout")}>
          <div className="flex items-center gap-3">
            <IconTile Icon={HandCoins} size={40} iconSize={18} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold">To collect back</div>
              <div className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">loans and open split bills, item by item</div>
            </div>
            <span className="tnum text-sm font-extrabold text-amber-600 dark:text-amber-400">{fmt(collect)}</span>
            <ChevronRight size={16} className="flex-none text-slate-400" />
          </div>
        </button>
      )}

      {openAccounts.length > 0 && (
        <button className="card w-full cursor-pointer text-left transition hover:!border-[#e2e8f0]/25" onClick={() => go("dues")}>
          <div className="flex items-center gap-3">
            <IconTile Icon={CreditCard} size={40} iconSize={18} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold">Cards &amp; pay later</div>
              <div className="mt-1 space-y-0.5">
                {openAccounts.map((a) => (
                  <div key={a.id} className="flex justify-between text-[11.5px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">{a.name}</span>
                    <span className="tnum ml-3 flex-none">{fmt(Math.max(0, accountOutstanding(entries, a)))}</span>
                  </div>
                ))}
              </div>
            </div>
            <ChevronRight size={16} className="flex-none text-slate-400" />
          </div>
        </button>
      )}

      {dGroups.length > 0 && (
        <div className="card">
          <div className="flex items-center gap-3">
            <IconTile Icon={Landmark} size={40} iconSize={18} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold">Pending debts &amp; chits</div>
              <div className="mt-1.5 space-y-2">
                {dGroups.map((g) => (
                  <div key={g.name || "__unnamed__"}>
                    <div className="flex justify-between font-mono text-[10.5px] font-medium uppercase tracking-[0.05em] text-[#8e9195]">
                      <span className="truncate">{g.name || "Not assigned"}</span>
                      <span className="tnum ml-3 flex-none">{fmt(g.total)}</span>
                    </div>
                    {g.items.map(({ debt: d, outstanding }) => (
                      <div key={d.id} className="flex justify-between text-[11.5px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">{prettyNote(d.name)}</span>
                        <span className="tnum ml-3 flex-none">{fmt(outstanding)}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="flex items-center gap-3">
          <IconTile Icon={Wallet} size={40} iconSize={18} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold">What this means</div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              Available balance is money you can spend right now. Net position is where you'd stand
              if everyone settled up today — friends paid you back, you cleared every bill and debt.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
