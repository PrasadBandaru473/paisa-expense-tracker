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

const NUM_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const NUM_SCALES = { thousand: 1000, lakh: 100000, lakhs: 100000 };

// ["four","hundred","fifty"] → 450, ["2","thousand"] → 2000
export function wordsToNumber(words) {
  let total = 0;
  let cur = 0;
  for (const w of words) {
    if (w in NUM_WORDS) cur += NUM_WORDS[w];
    else if (/^\d+(\.\d+)?$/.test(w)) cur += parseFloat(w);
    else if (w === "hundred") cur = (cur || 1) * 100;
    else if (w in NUM_SCALES) {
      total += (cur || 1) * NUM_SCALES[w];
      cur = 0;
    }
  }
  return total + cur;
}

// speech transcript → quick line: "four hundred fifty swiggy for goa on hdfc" → "450 swiggy #goa @HDFC Regalia"
// " on <account>" becomes @account and " for <label>" becomes #label only when they match one
export function voiceToQuickLine(transcript, accountNames = [], labels = []) {
  const isWord = (t) => t in NUM_WORDS || t === "hundred" || t in NUM_SCALES;
  const tokens = (transcript || "")
    .replace(/₹|\brs\.?(?=\s|\d|$)|\brupees?\b/gi, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const out = [];
  let amount = null;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].toLowerCase();
    const next = (tokens[i + 1] || "").toLowerCase();
    if (isWord(t) || (/^\d+(\.\d+)?$/.test(t) && (next === "hundred" || next in NUM_SCALES))) {
      const run = [];
      while (i < tokens.length) {
        const w = tokens[i].toLowerCase();
        const n = (tokens[i + 1] || "").toLowerCase();
        if (isWord(w) || (/^\d+(\.\d+)?$/.test(w) && (n === "hundred" || n in NUM_SCALES))) run.push(w);
        else if (w === "and" && run.length && isWord(n)) {
          // "two hundred and fifty"
        } else break;
        i++;
      }
      i--;
      const n = wordsToNumber(run);
      if (amount == null) amount = n;
      else out.push(String(n));
    } else if (amount == null && /^\d[\d,]*(\.\d+)?$/.test(t)) amount = parseFloat(t.replace(/,/g, ""));
    else out.push(tokens[i]);
  }
  let note = out.join(" ");

  const pick = (word, names) => {
    for (const name of [...names].sort((a, b) => b.length - a.length)) {
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const m = note.match(new RegExp(`(?:^|\\s)${word}\\s+${esc}(?=\\s|$)`, "i"));
      if (m) {
        note = (note.slice(0, m.index) + note.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
        return name;
      }
    }
    return null;
  };
  // "on hdfc" also finds "HDFC Regalia": try each whole-word part of an account name
  const accountParts = accountNames.flatMap((n) => [n, ...n.split(/\s+/)]);
  const accountWord = pick("on", accountParts);
  const account = accountWord && accountNames.find((n) => (" " + n.toLowerCase() + " ").includes(" " + accountWord.toLowerCase() + " "));
  const label = pick("for", labels);

  return [amount, note, label && "#" + label, account && "@" + account].filter((x) => x != null && x !== "").join(" ");
}
