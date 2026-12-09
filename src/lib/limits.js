import { limitCrossings } from "./logic.js";
import { confirmDlg } from "./dialog.js";
import { fmt } from "./format.js";

// Ask before saving an expense that would take you past a limit.
// Returns true to proceed (nothing crossed, or the user confirmed).
export async function confirmLimits(entries, settings, draft) {
  const crossings = limitCrossings(entries, settings, draft);
  if (!crossings.length) return true;
  const lines = crossings.map((c) => {
    const what = c.kind === "month" ? "your monthly limit" : `the ${c.name} ${c.kind} limit`;
    return c.alreadyOver
      ? `• ${what} is already over — this adds ${fmt(draft.amount)} more`
      : `• ${what}: ${fmt(c.after)} of ${fmt(c.limit)}, over by ${fmt(c.exceedBy)}`;
  });
  return confirmDlg({
    title: "Limit warning",
    message: `This takes you past ${crossings.length === 1 ? "a limit" : "some limits"}:\n\n${lines.join("\n")}\n\nSave anyway?`,
    confirmLabel: "Save anyway",
  });
}
