import { returnsByParent } from "./logic.js";

// open parents whose active split returns cover the full amount become "settled"
// → { entries (changed rows are new objects), settled (the changed parents) }
export const autoSettle = (entries) => {
  const ret = returnsByParent(entries);
  const settled = [];
  const out = entries.map((e) => {
    if (e.type === "expense" && e.status === "active" && e.split_state === "open" && (ret[e.id] || 0) >= Number(e.amount)) {
      const upd = { ...e, split_state: "settled" };
      settled.push(upd);
      return upd;
    }
    return e;
  });
  return { entries: out, settled };
};
