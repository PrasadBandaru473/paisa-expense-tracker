// Money to collect, clubbed by who owes it. Pure functions built on the
// existing split/lent machinery — core money math untouched.
import { activeEntries, returnsByParent, isSentBucket } from "./logic.js";

// Collectables = open lent items + open split bills, with their running numbers.
export const collectItems = (entries) => {
  const ret = returnsByParent(entries);
  return activeEntries(entries)
    .filter((e) => e.type === "expense" && e.split_state === "open")
    .map((e) => {
      const received = ret[e.id] || 0;
      return {
        entry: e,
        received,
        outstanding: Math.max(0, Number(e.amount) - received),
        isLent: isSentBucket(e.bucket),
      };
    })
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
};

// Group by owed_by (case-insensitive, trimmed). Unnamed items land in a
// trailing group so nothing is ever hidden.
export const collectGroups = (entries) => {
  const groups = new Map();
  for (const item of collectItems(entries)) {
    const name = (item.entry.owed_by || "").trim();
    const key = name ? name.toLowerCase() : "￿"; // unnamed sorts last
    if (!groups.has(key)) groups.set(key, { name, items: [], total: 0, lentTotal: 0, splitTotal: 0 });
    const g = groups.get(key);
    if (!g.name && name) g.name = name; // keep the first spelling seen
    g.items.push(item);
    g.total += item.outstanding;
    if (item.isLent) g.lentTotal += item.outstanding;
    else g.splitTotal += item.outstanding;
  }
  return [...groups.values()].sort((a, b) => (!a.name ? 1 : !b.name ? -1 : b.total - a.total));
};

// ---------- liabilities, clubbed by who you owe ----------
// Mirror of collectGroups for the other direction: debts/chits grouped by
// owed_to, unnamed trailing, biggest outstanding first.
export const debtGroups = (entries, debts, debtOutstanding, debtPaid) => {
  const groups = new Map();
  for (const d of (debts || []).filter((x) => !x.closed_at)) {
    const outstanding = debtOutstanding(entries, d);
    if (outstanding <= 0) continue;
    const name = (d.owed_to || "").trim();
    const key = name ? name.toLowerCase() : "￿";
    if (!groups.has(key)) groups.set(key, { name, items: [], total: 0 });
    const g = groups.get(key);
    if (!g.name && name) g.name = name;
    g.items.push({ debt: d, outstanding, paid: debtPaid(entries, d) });
    g.total += outstanding;
  }
  return [...groups.values()].sort((a, b) => (!a.name ? 1 : !b.name ? -1 : b.total - a.total));
};

// dedupe names case-insensitively, keeping the first spelling seen
const uniqueNames = (list) => {
  const seen = new Map();
  for (const raw of list) {
    const n = (raw || "").trim();
    if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
};

export const owedToNames = (debts) => uniqueNames((debts || []).map((d) => d.owed_to));

// every name ever recorded as owing you, for suggestions
export const owedByNames = (entries) => uniqueNames(activeEntries(entries).map((e) => e.owed_by));
