// Parser for Prasad-style monthly notes and one-line quick entries.
// Pure functions — tested in parse.test.js.

const MONTH_NAMES = ["january","february","march","april","may","june","july","august","september","october","november","december"];

const parseAmount = (s) => parseFloat(s.replace(/,/g, ""));

// "4,000 (vikram) + 6500 (amazon pay) +" → [{amount:4000,note:"vikram"},{amount:6500,note:"amazon pay"}]
export function parseAmountTerms(rest) {
  return rest
    .split("+")
    .map((t) => t.trim())
    .filter(Boolean)
    .map((term) => {
      const am = term.match(/(\d[\d,]*(?:\.\d+)?)/);
      if (!am) return null;
      const amount = parseAmount(am[1]);
      let note = null;
      const paren = term.match(/\(([^)]*)\)/);
      if (paren) {
        note = paren[1].trim() || null;
      } else {
        const leftover = term
          .replace(am[1], "")
          .replace(/[()–—:-]+/g, " ")
          .trim();
        note = leftover || null;
      }
      return { amount, note };
    })
    .filter((t) => t && t.amount > 0);
}

// case-insensitive bucket match: exact → starts-with → contains
export function matchBucket(label, buckets) {
  const l = label.trim().toLowerCase();
  const names = buckets.map((b) => b.name);
  return (
    names.find((n) => n.toLowerCase() === l) ||
    names.find((n) => n.toLowerCase().startsWith(l) || l.startsWith(n.toLowerCase())) ||
    names.find((n) => n.toLowerCase().includes(l) || l.includes(n.toLowerCase())) ||
    null
  );
}

/**
 * Parse a whole monthly note.
 * @returns {{month:string, items:Array, skipped:Array<{line:string,reason:string}>}}
 * item: {type:"credit"|"expense", bucket?, credit_source?, amount, note, isNewBucket}
 */
export function parseNote(text, buckets, defaultMonth) {
  let month = defaultMonth;
  const items = [];
  const skipped = [];

  const lines = (text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // "Month July" / "July month"
    const mline = line.match(/^month\b[\s:–—-]*([a-z]+)/i) || line.match(/^([a-z]+)\s+month\b/i);
    if (mline) {
      const idx = MONTH_NAMES.findIndex((n) => n.startsWith(mline[1].toLowerCase()));
      if (idx > -1) {
        month = defaultMonth.slice(0, 4) + "-" + String(idx + 1).padStart(2, "0");
        continue;
      }
    }

    // "label - rest" | "label → rest" | "label — rest"
    const sep = line.match(/^(.+?)\s*(?:[-–—]|→)\s*(.*)$/);
    if (!sep) {
      skipped.push({ line, reason: "couldn't understand this line" });
      continue;
    }
    const label = sep[1].trim();
    const rest = sep[2].trim();

    if (/credit|salary|income/i.test(label)) {
      const terms = parseAmountTerms(rest);
      if (!terms.length) skipped.push({ line, reason: "no amount found" });
      terms.forEach((t) =>
        items.push({ type: "credit", credit_source: "salary", amount: t.amount, note: t.note })
      );
      continue;
    }
    if (/^(current|remaining|balance)/i.test(label)) {
      skipped.push({ line, reason: "balance is auto-calculated — not imported" });
      continue;
    }
    if (/settle/i.test(label)) {
      skipped.push({ line, reason: "looks like a debt — add it from Home → Add debt/chit" });
      continue;
    }

    // bucket line
    const terms = parseAmountTerms(rest);
    if (!terms.length) {
      skipped.push({ line, reason: "no amounts on this line" });
      continue;
    }
    const matched = matchBucket(label, buckets);
    terms.forEach((t) =>
      items.push({
        type: "expense",
        bucket: matched || label,
        isNewBucket: !matched,
        amount: t.amount,
        note: t.note,
      })
    );
  }

  return { month, items, skipped };
}

// "800 kfc" / "800 lunch #kerala trip" / "800 kfc @hdfc" → {amount, note, sub_tag, account}
// trailing tokens: #tag groups it, @name pays with that account (any order)
export function parseQuickLine(text) {
  const m = (text || "").trim().match(/^(\d[\d,]*(?:\.\d+)?)\s*(.*)$/);
  if (!m) return null;
  const amount = parseAmount(m[1]);
  if (!(amount > 0)) return null;
  let rest = m[2].trim();
  let sub_tag = null;
  let account = null;
  for (let k = 0; k < 2; k++) {
    const t = rest.match(/(?:^|\s)([#@])([^#@]*)$/);
    if (!t) break;
    const val = t[2].trim() || null;
    if (t[1] === "#") sub_tag = sub_tag ?? val;
    else account = account ?? val;
    rest = rest.slice(0, t.index).trim();
  }
  return { amount, note: rest || null, sub_tag, account };
}

// guess a bucket for a quick-add note: most recent entry with a similar note, else an "extra"-ish bucket
export function guessBucket(entries, note, buckets) {
  if (note) {
    const n = note.toLowerCase();
    const hit = [...entries]
      .filter((e) => e.status === "active" && e.type === "expense" && e.bucket && e.note)
      .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
      .find((e) => e.note.toLowerCase() === n || e.note.toLowerCase().includes(n) || n.includes(e.note.toLowerCase()));
    if (hit) return hit.bucket;
  }
  const extra = buckets.find((b) => /extra|misc|other|unnecessary|^expenses$/i.test(b.name));
  return (extra || buckets[0])?.name || "Expenses";
}
