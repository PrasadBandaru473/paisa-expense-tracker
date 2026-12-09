// Pure, framework-free money logic. Fully unit-tested (logic.test.js).
// Ledger rules: entries are never deleted; revert = status "reverted";
// edit = revert original + append a new entry.

export const DEFAULT_BUCKETS = [
  { name: "Needs", budget: 0 },
  { name: "Savings", budget: 0 },
  { name: "Debt clear", budget: 0 },
  { name: "Lent out", budget: 0 }, // loans to people — tracked until repaid
  { name: "Sent out", budget: 0 }, // gifts/support — money that isn't coming back
  { name: "Expenses", budget: 0 },
];

// bump when the Guide's "What's new" list changes, so Home shows the banner again
export const WHATS_NEW = "2026-12-10";

export const defaultSettings = () => ({
  buckets: DEFAULT_BUCKETS.map((b) => ({ ...b })),
});

export const activeEntries = (entries) => entries.filter((e) => e.status === "active");

// ---- split bills ----
// A split expense (split_state: "open" | "settled") is paid in full by you;
// friends' repayments are credit entries with credit_source "split_return"
// and parent_id pointing at the expense. For BALANCE both count at face value
// (cash truth). For SPENDING/INCOME stats, returns are absorbed into the
// parent (its amount nets down) and never count as income.
export const SPLIT_RETURN = "split_return";

export const isSplitReturn = (e) => e.type === "credit" && e.credit_source === SPLIT_RETURN;

export const returnsByParent = (entries) => {
  const map = {};
  for (const e of activeEntries(entries)) {
    if (isSplitReturn(e) && e.parent_id) map[e.parent_id] = (map[e.parent_id] || 0) + Number(e.amount);
  }
  return map;
};

// entries as the STATS see them: split returns removed, split parents netted,
// account bill payments removed (their spends were already counted at swipe)
export const statEntries = (entries) => {
  const ret = returnsByParent(entries);
  return activeEntries(entries)
    .filter((e) => !isSplitReturn(e) && !(e.type === "expense" && e.account_id && !e.bucket))
    .map((e) =>
      e.type === "expense" && e.split_state
        ? { ...e, amount: Math.max(0, Number(e.amount) - (ret[e.id] || 0)) }
        : e
    );
};

// open splits with their running numbers, for the "to collect" card
export const openSplits = (entries) => {
  const ret = returnsByParent(entries);
  return activeEntries(entries)
    .filter((e) => e.type === "expense" && e.split_state === "open")
    .map((e) => {
      const received = ret[e.id] || 0;
      return { entry: e, received, myCostSoFar: Math.max(0, Number(e.amount) - received) };
    })
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
};

export const totalToCollect = (entries) =>
  openSplits(entries).reduce((s, x) => s + x.myCostSoFar, 0);

// propose how to distribute a lump return across open splits:
// proportional to each split's outstanding amount, rounded, remainder to the largest
export const proposeDistribution = (splits, amount) => {
  const total = splits.reduce((s, x) => s + x.myCostSoFar, 0);
  if (!total || !(amount > 0)) return splits.map(() => 0);
  let alloc = splits.map((x) => Math.min(x.myCostSoFar, Math.floor((amount * x.myCostSoFar) / total)));
  let leftover = Math.min(amount, total) - alloc.reduce((s, v) => s + v, 0);
  // hand out the rounding leftover to splits that still have room
  const order = splits
    .map((x, i) => i)
    .sort((a, b) => splits[b].myCostSoFar - splits[a].myCostSoFar);
  for (const i of order) {
    if (leftover <= 0) break;
    const room = splits[i].myCostSoFar - alloc[i];
    const add = Math.min(room, leftover);
    alloc[i] += add;
    leftover -= add;
  }
  return alloc;
};

// ---- money lent out (loans to people) — receivables built on split machinery.
// "Sent out" (gifts/support) is a pure expense and is NOT tracked here.
export const isSentBucket = (bucket) => /lent|loan/i.test(bucket || "");

export const sentOutItems = (entries) => {
  const ret = returnsByParent(entries);
  return activeEntries(entries)
    .filter((e) => e.type === "expense" && isSentBucket(e.bucket))
    .map((e) => {
      const received = ret[e.id] || 0;
      return { entry: e, received, outstanding: Math.max(0, Number(e.amount) - received) };
    })
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
};

export const sentOutOpenTotal = (entries) =>
  sentOutItems(entries)
    .filter((i) => i.entry.split_state === "open")
    .reduce((s, i) => s + i.outstanding, 0);

export const splitReturnsOf = (entries, parentId) =>
  activeEntries(entries)
    .filter((e) => isSplitReturn(e) && e.parent_id === parentId)
    .sort((a, b) => b.date.localeCompare(a.date));

// ---- payment accounts (credit cards / pay-later) ----
// An expense with account_id AND a bucket = a SPEND on that account:
//   counts in spending insights immediately, does NOT touch cash.
// An expense with account_id and NO bucket = a BILL PAYMENT to that account:
//   cash goes out, account dues go down, NOT counted as spending (the spend
//   was already counted at swipe time).
export const isAccountSpend = (e) => e.type === "expense" && !!e.account_id && !!e.bucket;
export const isAccountPayment = (e) => e.type === "expense" && !!e.account_id && !e.bucket;

export const accountOutstanding = (entries, account) => {
  let out = 0;
  for (const e of activeEntries(entries)) {
    if (e.account_id !== account.id) continue;
    if (isAccountSpend(e)) out += Number(e.amount);
    else if (isAccountPayment(e)) out -= Number(e.amount);
  }
  return out;
};

export const totalAccountDues = (entries, accounts) =>
  (accounts || [])
    .filter((a) => !a.closed_at)
    .reduce((s, a) => s + Math.max(0, accountOutstanding(entries, a)), 0);

// next bill due date for an account's bill_day (clamped to month length)
export const nextDueDate = (billDay, today) => {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const clamp = (yy, mm) => {
    const dim = new Date(yy, mm, 0).getDate();
    return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(billDay, dim)).padStart(2, "0")}`;
  };
  let d = clamp(y, m);
  if (d < today) d = m === 12 ? clamp(y + 1, 1) : clamp(y, m + 1);
  return d;
};

export const daysBetween = (a, b) =>
  Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);

// attention list: bills due soon + accounts near/over their limit
export const accountAlerts = (entries, accounts, today, soonDays = 5) => {
  const out = [];
  for (const a of (accounts || []).filter((x) => !x.closed_at)) {
    const outstanding = accountOutstanding(entries, a);
    const usage = a.credit_limit ? outstanding / a.credit_limit : 0;
    let due = null;
    let st = null;
    let generated = null;
    if (a.statement_day) {
      // statement cards: only the billed, still-unpaid amount is due
      st = cardStatement(entries, a, today);
      if (st.dueDate && st.remaining > 0 && st.daysLeft <= soonDays)
        due = { dueDate: st.dueDate, daysLeft: st.daysLeft, amount: st.remaining };
      if (st.billed > 0 && daysBetween(st.statementDate, today) <= 1)
        generated = { statementDate: st.statementDate, amount: st.billed };
    } else if (a.bill_day && outstanding > 0) {
      const dueDate = nextDueDate(a.bill_day, today);
      const daysLeft = daysBetween(today, dueDate);
      if (daysLeft <= soonDays) due = { dueDate, daysLeft };
    }
    const nearLimit = !!a.credit_limit && usage >= 0.8;
    if (due || nearLimit || generated)
      out.push({
        account: a,
        outstanding,
        due,
        nearLimit,
        usagePct: a.credit_limit ? Math.round(usage * 100) : null,
        ...(st && { billed: st.billed, remaining: st.remaining, generated }),
      });
  }
  return out;
};

// month spend grouped by how it was paid (cash vs each account); stats-netted
export const spendByMethod = (entries, accounts, m) => {
  const nameOf = (id) => (accounts || []).find((a) => a.id === id)?.name || "Card";
  const map = {};
  for (const e of monthEntries(entries, m)) {
    if (e.type !== "expense") continue;
    const key = e.account_id ? nameOf(e.account_id) : "Cash / UPI";
    map[key] = (map[key] || 0) + Number(e.amount);
  }
  return map;
};

export const effect = (e) => (e.type === "credit" ? 1 : -1) * Number(e.amount);

// CASH balance: account spends don't touch cash (bill payments do)
export const balance = (entries) =>
  activeEntries(entries).reduce((s, e) => s + (isAccountSpend(e) ? 0 : effect(e)), 0);

export const inMonth = (e, m) => !!e.date && e.date.slice(0, 7) === m;

export const monthEntries = (entries, m) => statEntries(entries).filter((e) => inMonth(e, m));

export const monthCredits = (entries, m) =>
  monthEntries(entries, m)
    .filter((e) => e.type === "credit")
    .reduce((s, e) => s + Number(e.amount), 0);

export const monthSpend = (entries, m) =>
  monthEntries(entries, m)
    .filter((e) => e.type === "expense")
    .reduce((s, e) => s + Number(e.amount), 0);

export const bucketSpend = (entries, m) => {
  const map = {};
  for (const e of monthEntries(entries, m)) {
    if (e.type !== "expense") continue;
    const b = e.bucket || "Other";
    map[b] = (map[b] || 0) + Number(e.amount);
  }
  return map;
};

export const debtPaid = (entries, debt) =>
  activeEntries(entries)
    .filter((e) => e.type === "expense" && e.debt_id === debt.id)
    .reduce((s, e) => s + Number(e.amount), 0);

export const debtOutstanding = (entries, debt) =>
  Number(debt.total_owed) - debtPaid(entries, debt);

export const totalOutstandingDebt = (entries, debts) =>
  debts
    .filter((d) => !d.closed_at)
    .reduce((s, d) => s + Math.max(0, debtOutstanding(entries, d)), 0);

// Daily cumulative expense series for a month → [{day, cum}]
export const cumulativeDaily = (entries, m) => {
  const [y, mo] = m.split("-").map(Number);
  const days = new Date(y, mo, 0).getDate();
  const daily = Array(days).fill(0);
  for (const e of monthEntries(entries, m)) {
    if (e.type === "expense") daily[Number(e.date.slice(8, 10)) - 1] += Number(e.amount);
  }
  let run = 0;
  return daily.map((v, i) => ({ day: i + 1, cum: (run += v) }));
};

// Last n months ending at m → [{month, credited, spent}]
export const monthlyTotals = (entries, m, n = 6) => {
  const [y, mo] = m.split("-").map(Number);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, mo - 1 - i, 1);
    const mm = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    out.push({
      month: mm,
      credited: monthCredits(entries, mm),
      spent: monthSpend(entries, mm),
    });
  }
  return out;
};

// ---- date range helpers (ISO date strings compare lexicographically) ----
const pad2 = (n) => String(n).padStart(2, "0");
const toISO = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());

export const addDaysStr = (dateStr, n) => {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + n);
  return toISO(d);
};

// Monday-start week
export const weekStart = (dateStr) => {
  const d = new Date(dateStr + "T00:00:00");
  const wd = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  d.setDate(d.getDate() - wd);
  return toISO(d);
};

export const inRange = (e, from, to) => !!e.date && e.date >= from && e.date <= to;

export const rangeTotals = (entries, from, to) => {
  let spent = 0,
    credited = 0;
  for (const e of statEntries(entries)) {
    if (!inRange(e, from, to)) continue;
    if (e.type === "expense") spent += Number(e.amount);
    else credited += Number(e.amount);
  }
  return { spent, credited, net: credited - spent };
};

export const bucketSpendRange = (entries, from, to) => {
  const map = {};
  for (const e of statEntries(entries)) {
    if (e.type !== "expense" || !inRange(e, from, to)) continue;
    const b = e.bucket || "Other";
    map[b] = (map[b] || 0) + Number(e.amount);
  }
  return map;
};

export const topExpensesRange = (entries, from, to, n = 5) =>
  statEntries(entries)
    .filter((e) => e.type === "expense" && inRange(e, from, to))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n);

export const entriesOnDay = (entries, day) =>
  activeEntries(entries)
    .filter((e) => e.date === day)
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));

// [{date, label, spent}] for the 7 days starting at `start`
export const weekDailySeries = (entries, start) => {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const date = addDaysStr(start, i);
    out.push({
      date,
      label: new Date(date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short" }),
      spent: rangeTotals(entries, date, date).spent,
    });
  }
  return out;
};

// spend for each of the last n days ending at endDay → [{date, label, spent}]
export const lastNDaysSeries = (entries, endDay, n = 14) => {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDaysStr(endDay, -i);
    out.push({ date, label: String(Number(date.slice(8, 10))), spent: rangeTotals(entries, date, date).spent });
  }
  return out;
};

// "consumption" spending only: excludes transfers that aren't really spending at a
// daily pace — savings, debt clearing, money sent to others. Used for projections.
const NON_CONSUMPTION = /sav|debt|sent|lent|transfer|invest|loan/i;
export const consumptionEntries = (entries) =>
  entries.filter((e) => !(e.type === "expense" && e.bucket && NON_CONSUMPTION.test(e.bucket)));

// keep only the chosen categories' expenses (for filtered insights);
// accepts one name or an array of names — empty filter = everything.
// Split returns ride along with their parent bill so netting still works
// inside filtered views (a ₹2,000 split with ₹1,500 back stays ₹500).
export const filterBucket = (entries, bucket) => {
  const names = Array.isArray(bucket) ? bucket : bucket ? [bucket] : [];
  if (!names.length) return entries;
  const set = new Set(names);
  const keptIds = new Set(entries.filter((e) => e.type === "expense" && set.has(e.bucket)).map((e) => e.id));
  return entries.filter((e) => keptIds.has(e.id) || (isSplitReturn(e) && e.parent_id && keptIds.has(e.parent_id)));
};

// keep only expenses paid by the chosen methods: "cash" = no account,
// otherwise an account id. Empty filter = everything (credits included).
// Split returns follow their parent, same as filterBucket.
export const filterMethod = (entries, methods) => {
  if (!Array.isArray(methods) || !methods.length) return entries;
  const set = new Set(methods);
  const keptIds = new Set(
    entries.filter((e) => e.type === "expense" && set.has(e.account_id || "cash")).map((e) => e.id)
  );
  return entries.filter((e) => keptIds.has(e.id) || (isSplitReturn(e) && e.parent_id && keptIds.has(e.parent_id)));
};

// spend per weekday (Mon..Sun) within a month
export const weekdaySpend = (entries, m) => {
  const out = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => ({ label, spent: 0 }));
  for (const e of monthEntries(entries, m)) {
    if (e.type !== "expense") continue;
    const wd = (new Date(e.date + "T00:00:00").getDay() + 6) % 7;
    out[wd].spent += Number(e.amount);
  }
  return out;
};

// daily average, highest day, no-spend days, projected month-end spend
export const monthStats = (entries, m, today) => {
  const [y, mo] = m.split("-").map(Number);
  const daysInMonth = new Date(y, mo, 0).getDate();
  const isCurrent = m === today.slice(0, 7);
  const isFuture = m > today.slice(0, 7);
  const elapsed = isFuture ? 0 : isCurrent ? Number(today.slice(8, 10)) : daysInMonth;

  const daily = Array(daysInMonth).fill(0);
  for (const e of monthEntries(entries, m)) {
    if (e.type === "expense") daily[Number(e.date.slice(8, 10)) - 1] += Number(e.amount);
  }
  const spent = daily.reduce((s, v) => s + v, 0);
  const dailyAvg = elapsed ? spent / elapsed : 0;

  let highestDay = null;
  daily.forEach((v, i) => {
    if (v > 0 && (!highestDay || v > highestDay.amount))
      highestDay = { date: m + "-" + pad2(i + 1), amount: v };
  });

  let noSpendDays = 0;
  for (let i = 0; i < elapsed; i++) if (daily[i] === 0) noSpendDays++;

  return {
    dailyAvg,
    highestDay,
    noSpendDays,
    elapsed,
    projected: isCurrent && elapsed ? (spent / elapsed) * daysInMonth : null,
  };
};

// weekend (Sat+Sun) vs weekday split for a month, elapsed-aware for the current month
export const weekendSplit = (entries, m, today) => {
  const [y, mo] = m.split("-").map(Number);
  const daysInMonth = new Date(y, mo, 0).getDate();
  const isCurrent = m === today.slice(0, 7);
  const isFuture = m > today.slice(0, 7);
  const elapsed = isFuture ? 0 : isCurrent ? Number(today.slice(8, 10)) : daysInMonth;

  let weekendDays = 0,
    weekdayDays = 0;
  const isWeekend = {};
  for (let i = 1; i <= daysInMonth; i++) {
    const date = m + "-" + String(i).padStart(2, "0");
    const wd = new Date(date + "T00:00:00").getDay();
    isWeekend[date] = wd === 0 || wd === 6;
    if (i <= elapsed) isWeekend[date] ? weekendDays++ : weekdayDays++;
  }

  let weekendSpent = 0,
    weekdaySpent = 0;
  const cutoff = isCurrent ? today : m + "-" + String(daysInMonth).padStart(2, "0");
  for (const e of monthEntries(entries, m)) {
    if (e.type !== "expense" || e.date > cutoff) continue;
    isWeekend[e.date] ? (weekendSpent += Number(e.amount)) : (weekdaySpent += Number(e.amount));
  }
  const total = weekendSpent + weekdaySpent;
  return {
    weekendSpent,
    weekdaySpent,
    weekendDays,
    weekdayDays,
    weekendAvg: weekendDays ? weekendSpent / weekendDays : 0,
    weekdayAvg: weekdayDays ? weekdaySpent / weekdayDays : 0,
    weekendPct: total ? Math.round((weekendSpent / total) * 100) : 0,
  };
};

// {date: totalExpense} map, for calendar spend markers
export const spendByDate = (entries) => {
  const map = {};
  for (const e of statEntries(entries)) {
    if (e.type === "expense") map[e.date] = (map[e.date] || 0) + Number(e.amount);
  }
  return map;
};

// ---- tags (trips/events spanning dates, stored in sub_tag) ----
export const tagsSummary = (entries) => {
  const map = {};
  for (const e of statEntries(entries)) {
    if (!e.sub_tag) continue;
    const t = e.sub_tag;
    if (!map[t]) map[t] = { tag: t, count: 0, spent: 0, lastDate: e.date };
    map[t].count++;
    if (e.type === "expense") map[t].spent += Number(e.amount);
    if (e.date > map[t].lastDate) map[t].lastDate = e.date;
  }
  return Object.values(map).sort((a, b) => b.lastDate.localeCompare(a.lastDate));
};

export const tagStats = (entries, tag) => {
  const stat = statEntries(entries).filter((e) => e.sub_tag === tag);
  const expenses = stat.filter((e) => e.type === "expense");
  const spent = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const dates = [...new Set(expenses.map((e) => e.date))].sort();
  const byBucket = {};
  const byDate = {};
  for (const e of expenses) {
    byBucket[e.bucket || "Other"] = (byBucket[e.bucket || "Other"] || 0) + Number(e.amount);
    byDate[e.date] = (byDate[e.date] || 0) + Number(e.amount);
  }
  const perDay = dates.map((date) => ({ date, spent: byDate[date] }));
  const splits = openSplits(entries).filter((s) => s.entry.sub_tag === tag);
  const toCollect = splits.reduce((s, x) => s + x.myCostSoFar, 0);
  return {
    spent, // netted: returns already absorbed
    days: dates.length,
    from: dates[0] || null,
    to: dates[dates.length - 1] || null,
    byBucket,
    perDay,
    splits,
    toCollect,
  };
};

// ---- Wave 2: goals, net worth, EMIs ----

// money put toward a goal since it started (stat-netted expenses in its source)
export const goalSaved = (entries, goal) => {
  const from = goal.from || "0000-00";
  return statEntries(entries)
    .filter((e) => e.type === "expense" && e.date.slice(0, 7) >= from)
    .filter((e) => (goal.source?.kind === "tag" ? e.sub_tag === goal.source.value : e.bucket === goal.source?.value))
    .reduce((s, e) => s + Number(e.amount), 0);
};

// months left to the deadline and the per-month pace still required
export const goalPace = (goal, saved, today) => {
  if (!goal.by) return null;
  const monthsLeft =
    (Number(goal.by.slice(0, 4)) - Number(today.slice(0, 4))) * 12 +
    (Number(goal.by.slice(5, 7)) - Number(today.slice(5, 7))) +
    1;
  const remaining = Math.max(0, Number(goal.target) - saved);
  if (monthsLeft <= 0) return { monthsLeft: 0, perMonth: null, missed: remaining > 0 };
  return { monthsLeft, perMonth: remaining / monthsLeft, missed: false };
};

// month-end net position series: cash + to-collect − card dues − debts
export const netWorthSeries = (entries, debts, accounts, today, n = 12) => {
  const out = [];
  const y = Number(today.slice(0, 4));
  const mo = Number(today.slice(5, 7));
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, mo - 1 - i, 1);
    const m = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    const end = m + "-31"; // lexicographic month-end sentinel
    const subset = entries.filter((e) => e.date && e.date <= end);
    const cash = balance(subset);
    const collect = totalToCollect(subset);
    const dues = totalAccountDues(subset, accounts);
    const debtOut = (debts || [])
      .filter((dd) => (dd.created_at || "").slice(0, 10) <= end)
      .filter((dd) => !(dd.closed_at && dd.closed_at.slice(0, 10) <= end))
      .reduce((s, dd) => s + Math.max(0, debtOutstanding(subset, dd)), 0);
    out.push({ month: m, net: cash + collect - dues - debtOut, cash, collect, dues, debtOut });
  }
  return out;
};

// ---- EMIs (installment purchases) ----
export const emiMonths = (emi) => Math.max(1, Math.ceil(Number(emi.total) / Number(emi.monthly)));
export const emiPayments = (entries, emi) =>
  activeEntries(entries).filter((e) => e.type === "expense" && e.emi_id === emi.id);
export const emiPaidCount = (entries, emi) => emiPayments(entries, emi).length;
export const emiPaidAmount = (entries, emi) =>
  emiPayments(entries, emi).reduce((s, e) => s + Number(e.amount), 0);
export const emiPaidInMonth = (entries, emi, m) => emiPayments(entries, emi).some((e) => inMonth(e, m));
export const emiFinished = (entries, emi) =>
  !!emi.closed_at || emiPaidCount(entries, emi) >= emiMonths(emi);

// EMIs with an installment due soon (or overdue) and not yet paid this month
export const emiAlerts = (entries, emis, today, soonDays = 5) => {
  const m = today.slice(0, 7);
  const out = [];
  for (const emi of (emis || []).filter((x) => !x.closed_at)) {
    if (emiFinished(entries, emi) || !emi.due_day) continue;
    if (emiPaidInMonth(entries, emi, m)) continue;
    const dueThisMonth = m + "-" + String(Math.min(emi.due_day, 28)).padStart(2, "0");
    const daysLeft = daysBetween(today, dueThisMonth);
    if (daysLeft <= soonDays) out.push({ emi, daysLeft, overdue: daysLeft < 0 });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
};

// ---- Wave 1: read-only insight helpers ----

// categories where THIS month's spend already exceeds a typical full prior month.
// (comparing against full-month averages avoids false alarms from expenses that
// simply land early in the month, like rent on the 2nd)
export const anomalyCallouts = (entries, today) => {
  const m = today.slice(0, 7);
  const cur = bucketSpend(entries, m);
  const out = [];
  for (const b of Object.keys(cur)) {
    let prevTotal = 0;
    let prevMonths = 0;
    for (let i = 1; i <= 3; i++) {
      const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 - i, 1);
      const mm = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
      const v = bucketSpend(entries, mm)[b] || 0;
      if (v > 0) {
        prevTotal += v;
        prevMonths++;
      }
    }
    const prevAvg = prevMonths ? prevTotal / prevMonths : 0;
    if (prevAvg > 0 && cur[b] >= prevAvg * 1.5 && cur[b] >= 500) {
      out.push({ bucket: b, ratio: cur[b] / prevAvg, spent: cur[b], usual: prevAvg });
    }
  }
  return out.sort((a, b) => b.ratio - a.ratio).slice(0, 3);
};

// same note + similar amount across consecutive months → suggest a recurring template
export const detectRecurring = (entries, templates = [], dismissed = {}) => {
  const known = new Set((templates || []).map((t) => (t.note || "").trim().toLowerCase()).filter(Boolean));
  const byNote = {};
  for (const e of statEntries(entries)) {
    if (e.type !== "expense" || !e.note) continue;
    const key = e.note.trim().toLowerCase();
    if (known.has(key) || dismissed[key]) continue;
    (byNote[key] ||= {})[e.date.slice(0, 7)] = {
      amount: Number(e.amount),
      day: Number(e.date.slice(8, 10)),
      bucket: e.bucket,
      note: e.note,
    };
  }
  const nextMonth = (mm) => {
    const d = new Date(Number(mm.slice(0, 4)), Number(mm.slice(5, 7)), 1);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  };
  const out = [];
  for (const key in byNote) {
    const months = Object.keys(byNote[key]).sort();
    if (months.length < 2) continue;
    let run = 1;
    for (let i = months.length - 1; i > 0; i--) {
      if (nextMonth(months[i - 1]) === months[i]) run++;
      else break;
    }
    if (run < 2) continue;
    const recent = months.slice(-run).map((mm) => byNote[key][mm]);
    const avg = recent.reduce((s, r) => s + r.amount, 0) / recent.length;
    if (avg < 100 || !recent.every((r) => Math.abs(r.amount - avg) <= avg * 0.15)) continue;
    const last = recent[recent.length - 1];
    out.push({
      key,
      note: last.note,
      bucket: last.bucket,
      amount: Math.round(avg),
      day: Math.round(recent.reduce((s, r) => s + r.day, 0) / recent.length),
      months: run,
    });
  }
  return out.sort((a, b) => b.amount - a.amount).slice(0, 3);
};

// global search across all months (active entries; numeric query matches amounts)
export const searchEntries = (entries, query) => {
  const q = (query || "").trim().toLowerCase();
  if (!q) return [];
  const asNum = q.replace(/,/g, "");
  const numeric = /^\d+(\.\d+)?$/.test(asNum) ? Number(asNum) : null;
  return activeEntries(entries)
    .filter((e) => {
      const hay = `${e.note || ""} ${e.sub_tag || ""} ${e.bucket || ""}`.toLowerCase();
      return hay.includes(q) || (numeric != null && Number(e.amount) === numeric);
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || ""));
};

// analytics over a set of search hits (stat-netted amounts, payments excluded)
export const searchStats = (entries, hits) => {
  const statById = new Map(statEntries(entries).map((e) => [e.id, e]));
  const exp = hits.map((h) => statById.get(h.id)).filter((e) => e && e.type === "expense");
  const total = exp.reduce((s, e) => s + Number(e.amount), 0);
  const byMonth = {};
  const byBucket = {};
  for (const e of exp) {
    byMonth[e.date.slice(0, 7)] = (byMonth[e.date.slice(0, 7)] || 0) + Number(e.amount);
    byBucket[e.bucket || "Other"] = (byBucket[e.bucket || "Other"] || 0) + Number(e.amount);
  }
  return {
    count: hits.length,
    expenseCount: exp.length,
    total,
    avg: exp.length ? total / exp.length : 0,
    byMonth: Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0])),
    byBucket: Object.entries(byBucket).sort((a, b) => b[1] - a[1]),
  };
};

export const incomeBySource = (entries, m) => {
  const map = {};
  for (const e of monthEntries(entries, m)) {
    if (e.type !== "credit") continue;
    const s = e.credit_source || "other";
    map[s] = (map[s] || 0) + Number(e.amount);
  }
  return map;
};

// ---- year helpers ----
export const yearTotals = (entries, year) => {
  const out = [];
  for (let i = 1; i <= 12; i++) {
    const mm = year + "-" + String(i).padStart(2, "0");
    out.push({ month: mm, credited: monthCredits(entries, mm), spent: monthSpend(entries, mm) });
  }
  return out;
};

export const bucketSpendYear = (entries, year) => {
  const map = {};
  for (const e of statEntries(entries)) {
    if (e.type !== "expense" || !e.date || e.date.slice(0, 4) !== String(year)) continue;
    const b = e.bucket || "Other";
    map[b] = (map[b] || 0) + Number(e.amount);
  }
  return map;
};

export const yearSummary = (entries, year) => {
  const rows = yearTotals(entries, year);
  const credited = rows.reduce((s, r) => s + r.credited, 0);
  const spent = rows.reduce((s, r) => s + r.spent, 0);
  return { credited, spent, net: credited - spent };
};

export const topExpenses = (entries, m, n = 8) =>
  monthEntries(entries, m)
    .filter((e) => e.type === "expense")
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n);

export const subtagSuggestions = (entries, bucket) => [
  ...new Set(
    activeEntries(entries)
      .filter((e) => e.bucket === bucket && e.sub_tag)
      .map((e) => e.sub_tag)
  ),
];

// ---------- spend limits (month total, per category, per label) ----------
// New pure functions; core money math untouched. The month cap counts
// day-to-day consumption only, so moving money into savings, clearing debt or
// lending never eats your spending limit. Category and label caps count every
// expense in them.
export const limitChecks = (entries, settings, month) => {
  const monthExp = monthEntries(entries, month).filter((e) => e.type === "expense");
  const out = [];

  const monthLimit = Number(settings?.monthlyLimit) || 0;
  if (monthLimit > 0) {
    const spent = consumptionEntries(monthExp).reduce((s, e) => s + Number(e.amount), 0);
    out.push({ kind: "month", key: "__month__", name: "This month", limit: monthLimit, spent });
  }

  for (const b of settings?.buckets || []) {
    const limit = Number(b.budget) || 0;
    if (limit <= 0) continue;
    const spent = monthExp.filter((e) => e.bucket === b.name).reduce((s, e) => s + Number(e.amount), 0);
    out.push({ kind: "category", key: b.name, name: b.name, limit, spent });
  }

  for (const [label, raw] of Object.entries(settings?.labelLimits || {})) {
    const limit = Number(raw) || 0;
    if (limit <= 0) continue;
    const spent = monthExp.filter((e) => e.sub_tag === label).reduce((s, e) => s + Number(e.amount), 0);
    out.push({ kind: "label", key: label, name: label, limit, spent });
  }

  return out.map((x) => ({
    ...x,
    left: Math.max(0, x.limit - x.spent),
    pct: Math.round((x.spent / x.limit) * 100),
    over: x.spent > x.limit,
    near: x.spent <= x.limit && x.spent >= x.limit * 0.8,
  }));
};

// which limits a not-yet-saved expense would push past (used for the
// "save anyway?" confirmation). draft: {amount, bucket, sub_tag, date}
export const limitCrossings = (entries, settings, draft) => {
  if (!draft || !(Number(draft.amount) > 0)) return [];
  const month = (draft.date || "").slice(0, 7);
  const amount = Number(draft.amount);
  const isConsumption = consumptionEntries([{ type: "expense", bucket: draft.bucket }]).length > 0;
  return limitChecks(entries, settings, month)
    .filter((c) =>
      c.kind === "month"
        ? isConsumption
        : c.kind === "category"
          ? c.key === draft.bucket
          : c.key === draft.sub_tag
    )
    .map((c) => ({ ...c, after: c.spent + amount }))
    .filter((c) => c.after > c.limit)
    .map((c) => ({ ...c, exceedBy: c.after - c.limit, alreadyOver: c.over }));
};

// ---- trends (Graphs tab): how spending changes over time, not running totals ----

// spend per day of month m (up to today for the current month) plus a 7-day
// rolling average that looks back into the previous month → [{day, date, spent, avg7}]
export const dailySpendSeries = (entries, m, today) => {
  const [y, mo] = m.split("-").map(Number);
  let days = new Date(y, mo, 0).getDate();
  if (today.slice(0, 7) === m) days = Number(today.slice(8, 10));
  else if (today.slice(0, 7) < m) days = 0;
  const byDate = spendByDate(entries);
  const out = [];
  for (let d = 1; d <= days; d++) {
    const date = m + "-" + pad2(d);
    let sum = 0;
    for (let i = 0; i < 7; i++) sum += byDate[addDaysStr(date, -i)] || 0;
    out.push({ day: d, date, spent: byDate[date] || 0, avg7: sum / 7 });
  }
  return out;
};

// last n Monday-start weeks ending with the week of endDay → [{start, credited, spent}]
export const weeklyTotals = (entries, endDay, n = 12) => {
  const last = weekStart(endDay);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = addDaysStr(last, -7 * i);
    out.push({ start, ...rangeTotals(entries, start, addDaysStr(start, 6)) });
  }
  return out;
};

// this month vs last month, cumulative by day of month. cur stops at today
// for the current month (null after). diff = cur − prev at that day.
export const monthPace = (entries, m, today) => {
  const [y, mo] = m.split("-").map(Number);
  const p = new Date(y, mo - 2, 1);
  const prevM = p.getFullYear() + "-" + pad2(p.getMonth() + 1);
  const cur = cumulativeDaily(entries, m);
  const prev = cumulativeDaily(entries, prevM);
  const upto = today.slice(0, 7) === m ? Number(today.slice(8, 10)) : today.slice(0, 7) < m ? 0 : cur.length;
  const prevAt = (d) => (prev.length ? prev[Math.min(d, prev.length) - 1].cum : 0);
  const rows = [];
  for (let d = 1; d <= Math.max(cur.length, prev.length); d++) {
    rows.push({ day: d, cur: d <= upto ? cur[d - 1].cum : null, prev: d <= prev.length ? prev[d - 1].cum : null });
  }
  return { rows, day: upto, diff: upto ? cur[upto - 1].cum - prevAt(upto) : 0 };
};

// spend per bucket for the last n months ending at m → [{month, [bucket]: spent}]
export const categoryTrend = (entries, buckets, m, n = 6) =>
  monthlyTotals(entries, m, n).map((r) => {
    const map = bucketSpend(entries, r.month);
    const row = { month: r.month };
    for (const b of buckets) row[b] = map[b] || 0;
    return row;
  });

// each weekday of the week at start vs the week before → [{label, cur, prev}]
export const weekVsLastWeek = (entries, start) => {
  const prev = weekDailySeries(entries, addDaysStr(start, -7));
  return weekDailySeries(entries, start).map((d, i) => ({ label: d.label, cur: d.spent, prev: prev[i].spent }));
};

// monthly spend for a year with a 3-month rolling average (looks back into the
// previous year). Months after today's month are null → [{month, spent, avg3}]
export const yearMonthlyTrend = (entries, year, today) =>
  yearTotals(entries, year).map((r) => {
    if (r.month > today.slice(0, 7)) return { month: r.month, spent: null, avg3: null };
    const [y, mo] = r.month.split("-").map(Number);
    let sum = 0;
    for (let i = 0; i < 3; i++) {
      const d = new Date(y, mo - 1 - i, 1);
      sum += monthSpend(entries, d.getFullYear() + "-" + pad2(d.getMonth() + 1));
    }
    return { month: r.month, spent: r.spent, avg3: sum / 3 };
  });

// ---- income (Graphs tab income mode) ----
// income = active credits, split returns excluded; missing source = "other".
// sources: array of credit_source keys, empty = all. Returns credits only.
export const filterSource = (entries, sources) =>
  statEntries(entries).filter(
    (e) => e.type === "credit" && (!sources || !sources.length || sources.includes(e.credit_source || "other"))
  );

export const incomeBySourceRange = (entries, from, to) => {
  const map = {};
  for (const e of statEntries(entries)) {
    if (e.type !== "credit" || !inRange(e, from, to)) continue;
    const s = e.credit_source || "other";
    map[s] = (map[s] || 0) + Number(e.amount);
  }
  return map;
};

export const incomeEntriesRange = (entries, from, to) =>
  statEntries(entries)
    .filter((e) => e.type === "credit" && inRange(e, from, to))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || "").localeCompare(a.created_at || ""));

// ---- label picker + multi-label stats ----
// chips to show: pinned labels first, then most recent, up to n in all
export const labelChips = (summary, pinned = [], n = 8) => {
  const pins = pinned.filter((p) => summary.some((t) => t.tag === p));
  const rest = summary.map((t) => t.tag).filter((t) => !pins.includes(t));
  return [...pins, ...rest].slice(0, Math.max(n, pins.length));
};

// tagStats over the union of several labels, plus a per-label breakdown
export const tagsStats = (entries, tags) => {
  const list = tags.map((tag) => ({ tag, st: tagStats(entries, tag) }));
  const spent = list.reduce((s, x) => s + x.st.spent, 0);
  const byBucket = {};
  const byDate = {};
  for (const { st } of list) {
    for (const [b, v] of Object.entries(st.byBucket)) byBucket[b] = (byBucket[b] || 0) + v;
    for (const d of st.perDay) byDate[d.date] = (byDate[d.date] || 0) + d.spent;
  }
  const dates = Object.keys(byDate).sort();
  const splits = list.flatMap((x) => x.st.splits).sort((a, b) => b.entry.date.localeCompare(a.entry.date));
  return {
    spent,
    days: dates.length,
    from: dates[0] || null,
    to: dates[dates.length - 1] || null,
    byBucket,
    perDay: dates.map((date) => ({ date, spent: byDate[date] })),
    splits,
    toCollect: splits.reduce((s, x) => s + x.myCostSoFar, 0),
    breakdown: list.map(({ tag, st }) => ({ tag, spent: st.spent, share: spent ? st.spent / spent : 0 })),
  };
};

// ---- card statements (accounts with statement_day) ----
// statement_day = day the bill is generated; bill_day = payment due day.
// Statement balance at a date = spends − payments dated on or before it (floored at 0).

// day of month (clamped to month length) in the month `delta` months from yyyy-mm
const dayOfMonth = (ym, delta, day) => {
  const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + delta, 1);
  const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return toISO(new Date(d.getFullYear(), d.getMonth(), Math.min(day, dim)));
};

// statement on or before `date` for a statement day, and the due date after it
const statementOn = (account, date, back = 0) => {
  let s = dayOfMonth(date, 0, account.statement_day);
  if (s > date) s = dayOfMonth(date, -1, account.statement_day);
  if (back) s = dayOfMonth(s, -back, account.statement_day);
  return { statementDate: s, dueDate: account.bill_day ? nextDueDate(account.bill_day, addDaysStr(s, 1)) : null };
};

export const statementDates = (account, today) => {
  if (!account.statement_day) return null;
  const { statementDate, dueDate } = statementOn(account, today);
  const prevStatement = dayOfMonth(statementDate, -1, account.statement_day);
  return {
    statementDate,
    prevStatement,
    nextStatement: dayOfMonth(statementDate, 1, account.statement_day),
    cycle: { from: addDaysStr(prevStatement, 1), to: statementDate },
    dueDate,
  };
};

const statementBalance = (entries, account, date) => {
  let out = 0;
  for (const e of activeEntries(entries)) {
    if (e.account_id !== account.id || e.date > date) continue;
    if (isAccountSpend(e)) out += Number(e.amount);
    else if (isAccountPayment(e)) out -= Number(e.amount);
  }
  return Math.max(0, out);
};

const accountSum = (entries, account, pick, from, to) =>
  activeEntries(entries)
    .filter((e) => e.account_id === account.id && pick(e) && e.date > from && (!to || e.date <= to))
    .reduce((s, e) => s + Number(e.amount), 0);

export const cardStatement = (entries, account, today) => {
  const d = statementDates(account, today);
  if (!d) return null;
  const billed = statementBalance(entries, account, d.statementDate);
  const paidSince = accountSum(entries, account, isAccountPayment, d.statementDate);
  const remaining = Math.max(0, billed - paidSince);
  const unbilled = accountSum(entries, account, isAccountSpend, d.statementDate);
  let status = "unpaid";
  if (billed === 0) status = "none";
  else if (remaining === 0) status = "paid";
  else if (d.dueDate && today > d.dueDate) status = "overdue";
  else if (paidSince > 0) status = "partial";
  return {
    statementDate: d.statementDate,
    dueDate: d.dueDate,
    daysLeft: d.dueDate ? daysBetween(today, d.dueDate) : null,
    billed,
    paidSince,
    remaining,
    unbilled,
    status,
    cycle: d.cycle,
    nextStatement: d.nextStatement,
  };
};

// last n statements, newest first
export const cardStatementHistory = (entries, account, today, n = 6) => {
  if (!account.statement_day) return [];
  const out = [];
  for (let i = 0; i < n; i++) {
    const { statementDate, dueDate } = statementOn(account, today, i);
    const billed = statementBalance(entries, account, statementDate);
    const until = dueDate || dayOfMonth(statementDate, 1, account.statement_day);
    const paid = accountSum(entries, account, isAccountPayment, statementDate, until);
    out.push({ statementDate, dueDate, billed, paid, onTime: billed === 0 || paid >= billed });
  }
  return out;
};

// an account's spends and payments dated in [from, to], newest first
export const cycleEntries = (entries, account, from, to) =>
  activeEntries(entries)
    .filter((e) => e.account_id === account.id && (isAccountSpend(e) || isAccountPayment(e)) && e.date >= from && e.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date));

// ---------- sync: which rows one change touched ----------
const SYNC_TABLES = ["entries", "debts", "accounts", "emis"];

// ids added, replaced or removed per table (rows are replaced, never edited in place);
// settings: true when the settings object was replaced
export const changedRows = (prev, next) => {
  const out = {};
  for (const t of SYNC_TABLES) {
    const before = new Map((prev[t] || []).map((r) => [r.id, r]));
    const nextIds = new Set((next[t] || []).map((r) => r.id));
    const ids = (next[t] || []).filter((r) => before.get(r.id) !== r).map((r) => r.id);
    for (const id of before.keys()) if (!nextIds.has(id)) ids.push(id);
    if (ids.length) out[t] = ids;
  }
  if (prev.settings !== next.settings) out.settings = true;
  return out;
};

// put back the rows one change touched, keeping every other row of cur as it is
export const revertRows = (cur, prev, changed) => {
  const out = { ...cur };
  for (const t of SYNC_TABLES) {
    const ids = new Set(changed[t] || []);
    if (!ids.size) continue;
    const before = new Map((prev[t] || []).map((r) => [r.id, r]));
    const rows = (cur[t] || [])
      .filter((r) => !ids.has(r.id) || before.has(r.id))
      .map((r) => (ids.has(r.id) ? before.get(r.id) : r));
    const present = new Set(rows.map((r) => r.id));
    for (const id of ids) if (before.has(id) && !present.has(id)) rows.push(before.get(id));
    out[t] = rows;
  }
  if (changed.settings) out.settings = prev.settings;
  return out;
};
