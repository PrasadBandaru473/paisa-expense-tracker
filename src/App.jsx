import { lazy, Suspense, useEffect, useState } from "react";
import { useApp } from "./context/AppContext.jsx";
import { thisMonth, fmt, fmtSigned, monthLabel, shiftMonthStr } from "./lib/format.js";
import { balance, totalOutstandingDebt, monthCredits, monthSpend, totalToCollect, totalAccountDues } from "./lib/logic.js";
import Home from "./views/Home.jsx";
import Add from "./views/Add.jsx";
import History from "./views/History.jsx";
const Reports = lazy(() => import("./views/Reports.jsx"));
const SearchAll = lazy(() => import("./views/SearchAll.jsx"));
const MonthReport = lazy(() => import("./views/MonthReport.jsx"));
const Dues = lazy(() => import("./views/Dues.jsx"));
const Cards = lazy(() => import("./views/Cards.jsx"));
const Position = lazy(() => import("./views/Position.jsx"));
const Guide = lazy(() => import("./views/Guide.jsx"));
import Settings from "./views/Settings.jsx";
import DefaultsReview from "./views/DefaultsReview.jsx";
import SentOut from "./views/SentOut.jsx";
import AuthScreen from "./views/AuthScreen.jsx";
import DialogHost from "./components/DialogHost.jsx";
import {
  Home as HomeIcon,
  Plus,
  History as HistoryIcon,
  BarChart3,
  Settings as SettingsIcon,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
// ChevronRight is reused for the net-position capsule

// capsule nav order per the mockups: home · insights · add (center) · history · settings
const NAV = [
  { id: "home", Icon: HomeIcon, label: "Home" },
  { id: "reports", Icon: BarChart3, label: "Insights" },
  { id: "add", Icon: Plus, label: "Add" },
  { id: "history", Icon: HistoryIcon, label: "History" },
  { id: "settings", Icon: SettingsIcon, label: "Settings" },
];

// balance hero on ink (Home only)
function HomeHero({ month, setMonth, go }) {
  const { entries, debts, accounts } = useApp();
  const bal = balance(entries);
  const pending = totalOutstandingDebt(entries, debts);
  const toCollect = totalToCollect(entries);
  const dues = totalAccountDues(entries, accounts);
  return (
    <div className="hero-anim pb-6 pt-5 text-center">
      <div className="flex items-center justify-center gap-2">
        <button className="icon-btn !h-7 !w-7 !rounded-full" onClick={() => setMonth(shiftMonthStr(month, -1))} aria-label="Previous month">
          <ChevronLeft size={14} />
        </button>
        <span className="lbl !m-0 min-w-[132px] text-center !text-[#c5c6cb]">{monthLabel(month)}</span>
        <button className="icon-btn !h-7 !w-7 !rounded-full" onClick={() => setMonth(shiftMonthStr(month, 1))} aria-label="Next month">
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="mini-lbl !mb-0 mt-7 !text-[11px] tracking-[0.12em]">Available balance</div>
      <div className="tnum mt-1 text-[48px] font-bold leading-[56px] tracking-[-0.04em] text-[#e5e2e1]">{fmtSigned(bal)}</div>
      {/* one calm line: the full breakdown lives on the Position page */}
      {toCollect > 0 || dues > 0 || pending > 0 ? (
        <button
          className="mt-2.5 inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#e2e8f0]/12 px-3.5 py-1.5 transition hover:border-[#e2e8f0]/30"
          onClick={() => go("position")}
        >
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.05em] text-[#8e9195]">Net position</span>
          <span className={"tnum text-xs font-bold " + (bal + toCollect - dues - pending < 0 ? "text-red-400" : "text-[#e5e2e1]")}>
            {fmtSigned(bal + toCollect - dues - pending)}
          </span>
          <ChevronRight size={12} className="text-[#8e9195]" />
        </button>
      ) : (
        <div className="mt-1.5 text-xs text-[#8e9195]">All settled, nothing owed either way</div>
      )}

      <div className="mt-7 flex gap-3">
        {[
          { lbl: "Income", Icon: ArrowDownLeft, val: monthCredits(entries, month) },
          { lbl: "Expense", Icon: ArrowUpRight, val: monthSpend(entries, month) },
        ].map(({ lbl, Icon, val }) => (
          <div key={lbl} className="flex-1 rounded-2xl border border-[#e2e8f0]/8 bg-[#1c1b1b] px-4 py-3.5 text-left">
            <div className="mini-lbl !mb-1 flex items-center gap-1.5">
              <Icon size={12} /> {lbl}
            </div>
            <div className="tnum text-[17px] font-bold text-[#e5e2e1]">{fmt(val)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const app = useApp();
  const [view, setView] = useState("home");
  const [month, setMonth] = useState(thisMonth());
  const [editing, setEditing] = useState(null); // entry being edited
  const [prefill, setPrefill] = useState(null); // {bucket, debt_id, account_id, amount, note, type}
  const [addMode, setAddMode] = useState("form"); // "form" | "multi" | "paste"
  const [focusId, setFocusId] = useState(null); // history row to highlight + expand
  const [reportTarget, setReportTarget] = useState(null); // {mode, date, nonce}
  const [historyPreset, setHistoryPreset] = useState(null); // {methods, nonce} — open History pre-filtered
  const [cardId, setCardId] = useState(null); // card shown on the Cards page
  const [accountEditId, setAccountEditId] = useState(null); // card whose edit form opens on Home

  // cross-view jumps (return → parent bill, parent → day/week/month insights)
  useEffect(() => {
    app.registerNavigator({
      openParent: (pid) => {
        const p = app.entries.find((x) => x.id === pid);
        if (!p) return;
        setMonth(p.date.slice(0, 7));
        setFocusId(pid);
        setEditing(null);
        setPrefill(null);
        setView("history");
        window.scrollTo(0, 0);
      },
      goInsights: (mode, date) => {
        setReportTarget({ mode, date, nonce: Date.now() });
        if (mode === "month") setMonth(date.slice(0, 7));
        setView("reports");
        window.scrollTo(0, 0);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.entries]);

  // #add?amount=450&note=swiggy&type=credit&account=hdfc opens the Add form prefilled; nothing is saved
  useEffect(() => {
    if (!app.ready || app.needAuth) return;
    const openFromHash = () => {
      const [path, query] = window.location.hash.slice(1).split("?");
      if (path !== "add") return;
      const p = new URLSearchParams(query || "");
      const name = (p.get("account") || "").toLowerCase();
      const acct = name && (app.accounts || []).find((a) => !a.closed_at && a.name.toLowerCase().includes(name));
      history.replaceState(null, "", window.location.pathname + window.location.search);
      setEditing(null);
      setPrefill({
        amount: p.get("amount") || "",
        note: p.get("note") || "",
        type: p.get("type") === "credit" ? "credit" : "expense",
        account_id: acct ? acct.id : "",
      });
      setAddMode("form");
      setView("add");
      window.scrollTo(0, 0);
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [app.ready, app.needAuth, app.accounts]);

  if (!app.ready) return null;
  if (app.needAuth)
    return (
      <>
        <DialogHost />
        <AuthScreen />
      </>
    );

  const go = (v) => {
    if (v !== "add") {
      setEditing(null);
      setPrefill(null);
    }
    setFocusId(null);
    setAccountEditId(null);
    setView(v);
    window.scrollTo(0, 0);
  };
  const openEdit = (entry) => {
    setEditing(entry);
    setPrefill(null);
    setAddMode("form");
    setView("add");
  };
  const payDebt = (debtId) => {
    setEditing(null);
    setPrefill({ bucket: "Debt clear", debt_id: debtId });
    setAddMode("form");
    setView("add");
  };
  const addAccountSpend = (accountId) => {
    setEditing(null);
    setPrefill({ account_id: accountId });
    setAddMode("form");
    setView("add");
  };
  // tap a card/pay-later account → its transactions in History
  const openAccountHistory = (accountId) => {
    setHistoryPreset({ methods: [accountId], nonce: Date.now() });
    go("history");
  };
  const openCards = (accountId) => {
    setCardId(accountId);
    go("cards");
  };
  const editAccount = (accountId) => {
    go("home");
    setAccountEditId(accountId);
  };

  const shared = { month, setMonth, go, openEdit, payDebt };
  const syncState = app.pendingSync ? "Pending sync…" : app.cloud ? "Synced" : "Local";

  return (
    <div className="mx-auto min-h-full max-w-[620px] pb-28">
      <DialogHost />
      {/* asymmetric header: wordmark left, sync + settings right */}
      <header className="flex items-center justify-between border-b border-[#e2e8f0]/8 px-5 py-4">
        <h1 className="brand">Paisa</h1>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => app.pendingSync && app.syncNow()}
            aria-label={syncState}
            title={app.pendingSync ? "Offline changes waiting. Tap to sync" : syncState}
            className={
              "icon-btn !rounded-full " +
              (app.pendingSync ? "!text-amber-400" : app.cloud ? "!text-[#e5e2e1]" : "!text-[#6f7276]")
            }
          >
            <RefreshCw size={15} className={app.pendingSync ? "animate-spin [animation-duration:2.5s]" : undefined} />
          </button>
          <button onClick={() => go("settings")} aria-label="Settings" className="icon-btn !rounded-full">
            <SettingsIcon size={15} />
          </button>
        </div>
      </header>

      <div key={view} className="animate-view px-5 pt-2">
        {view === "home" && <HomeHero month={month} setMonth={setMonth} go={go} />}
        {view === "home" && <Home {...shared} addAccountSpend={addAccountSpend} openAccountHistory={openAccountHistory} openCards={openCards} accountEditId={accountEditId} />}
        {view === "add" && (
          <Add
            {...shared}
            editing={editing}
            prefill={prefill}
            clearEdit={() => setEditing(null)}
            mode={addMode}
            setMode={setAddMode}
          />
        )}
        {view === "history" && <History {...shared} focusId={focusId} preset={historyPreset} />}
        {view === "reports" && (
          <Suspense
            fallback={
              <>
                <div className="card h-24 animate-pulse" />
                <div className="card h-64 animate-pulse" />
                <div className="card h-64 animate-pulse" />
              </>
            }
          >
            <Reports {...shared} reportTarget={reportTarget} />
          </Suspense>
        )}
        {view === "settings" && <Settings {...shared} />}
        {view === "defaults" && <DefaultsReview month={month} go={go} />}
        {view === "sentout" && <SentOut go={go} />}
        {view === "search" && (
          <Suspense fallback={<div className="card h-40 animate-pulse" />}>
            <SearchAll go={go} />
          </Suspense>
        )}
        {view === "dues" && (
          <Suspense fallback={<div className="card h-40 animate-pulse" />}>
            <Dues go={go} payDebt={payDebt} />
          </Suspense>
        )}
        {view === "cards" && (
          <Suspense fallback={<div className="card h-40 animate-pulse" />}>
            <Cards go={go} accountId={cardId} editAccount={editAccount} />
          </Suspense>
        )}
        {view === "position" && (
          <Suspense fallback={<div className="card h-64 animate-pulse" />}>
            <Position go={go} />
          </Suspense>
        )}
        {view === "guide" && (
          <Suspense fallback={<div className="card h-64 animate-pulse" />}>
            <Guide go={go} />
          </Suspense>
        )}
        {view === "report" && (
          <Suspense fallback={<div className="card h-64 animate-pulse" />}>
            <MonthReport month={month} go={go} />
          </Suspense>
        )}
      </div>

      {app.toast && (
        <div className="toast-anim fixed bottom-[104px] left-1/2 z-50 rounded-full bg-[#e5e2e1] px-4.5 py-2.5 text-[13px] font-semibold text-[#131313] shadow-lg">
          {app.toast}
        </div>
      )}

      {/* floating capsule navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(env(safe-area-inset-bottom),16px)]">
        <div className="capsule-nav mx-auto flex max-w-[560px] items-center justify-between rounded-3xl px-3 py-2.5">
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => go(n.id)}
              aria-label={n.label}
              title={n.label}
              className={
                "flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl transition-all " +
                (view === n.id
                  ? n.id === "add"
                    ? "bg-[#e2e8f0] text-[#131313]"
                    : "bg-[#353534] text-[#e5e2e1]"
                  : n.id === "add"
                    ? "bg-[#2a2a2a] text-[#e5e2e1] hover:bg-[#353534]"
                    : "text-[#8e9195] hover:text-[#c5c6cb]")
              }
            >
              <n.Icon size={20} strokeWidth={view === n.id ? 2.4 : 2} />
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
