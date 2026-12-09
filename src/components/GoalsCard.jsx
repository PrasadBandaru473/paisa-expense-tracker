import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { fmt, todayStr, uid, monthLabel } from "../lib/format.js";
import { goalSaved, goalPace, tagsSummary } from "../lib/logic.js";
import { IconTile } from "./Icons.jsx";
import KebabMenu from "./KebabMenu.jsx";
import Select from "./Select.jsx";
import { Target, Plus, Pencil, Trash2 } from "lucide-react";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

// Savings goals: fed by a category (usually Savings) or a #tag, with pace guidance.
export default function GoalsCard() {
  const app = useApp();
  const { entries, settings } = app;
  const goals = settings.goals || [];
  const tags = tagsSummary(entries);
  const [form, setForm] = useState(null); // null | {} | {id}
  const [fName, setFName] = useState("");
  const [fTarget, setFTarget] = useState("");
  const [fBy, setFBy] = useState("");
  const [fSource, setFSource] = useState("");

  const openForm = (g) => {
    setForm(g ? { id: g.id } : {});
    setFName(g ? g.name : "");
    setFTarget(g ? String(g.target) : "");
    setFBy(g?.by || "");
    setFSource(g ? `${g.source.kind}:${g.source.value}` : "bucket:Savings");
  };

  const saveGoal = () => {
    const target = parseFloat(fTarget);
    if (!fName.trim()) return alertDlg("Name the goal");
    if (!(target > 0)) return alertDlg("Set a target amount");
    const [kind, ...rest] = fSource.split(":");
    const source = { kind, value: rest.join(":") };
    const goal = form?.id
      ? { ...goals.find((g) => g.id === form.id), name: fName.trim(), target, by: fBy || null, source }
      : { id: uid(), name: fName.trim(), target, by: fBy || null, source, from: todayStr().slice(0, 7) };
    const next = form?.id ? goals.map((g) => (g.id === form.id ? goal : g)) : [...goals, goal];
    app.saveSettings({ ...settings, goals: next }, "Goal saved ✓");
    setForm(null);
  };

  const removeGoal = async (g) => {
    if (!await confirmDlg(`Delete goal "${g.name}"? (No transactions are touched.)`)) return;
    app.saveSettings({ ...settings, goals: goals.filter((x) => x.id !== g.id) }, "Goal deleted");
  };

  return (
    <div className="card">
      <div className="card-title">Savings goals</div>
      {goals.length === 0 && form === null && (
        <p className="mb-2 text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
          Set a target ("Goa fund ₹50k by December") and everything you put into a category or label counts
          toward it, with the monthly pace you need.
        </p>
      )}
      {goals.map((g) => {
        const saved = goalSaved(entries, g);
        const pct = Math.round(Math.min(100, (saved / g.target) * 100));
        const pace = goalPace(g, saved, todayStr());
        const done = saved >= g.target;
        return (
          <div key={g.id} className="mb-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 last:mb-0 dark:border-slate-700/50 dark:bg-slate-800/30">
            <div className="flex items-center gap-3">
              <IconTile Icon={Target} color={done ? "#059669" : "#0ea5e9"} size={40} iconSize={18} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">{g.name}</div>
                <div className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                  from {g.source.value}
                  {g.by ? ` · by ${monthLabel(g.by)}` : ""}
                </div>
              </div>
              {done && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10.5px] font-bold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                  Reached
                </span>
              )}
              <KebabMenu
                title="Goal actions"
                items={[
                  { Icon: Pencil, label: "Edit", onClick: () => openForm(g) },
                  { Icon: Trash2, label: "Delete", danger: true, onClick: () => removeGoal(g) },
                ]}
              />
            </div>
            <div className="mt-3 flex items-end justify-between">
              <div className="text-[20px] font-extrabold leading-tight">
                {fmt(saved)} <span className="text-[12px] font-semibold text-slate-400">of {fmt(g.target)}</span>
              </div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{pct}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div className={"bar-anim h-full rounded-full " + (done ? "bg-emerald-500" : "bg-sky-500")} style={{ width: pct + "%" }} />
            </div>
            {pace && !done && (
              <div className="mt-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {pace.monthsLeft > 0
                  ? `need ${fmt(pace.perMonth)}/month for ${pace.monthsLeft} more month${pace.monthsLeft === 1 ? "" : "s"}`
                  : "deadline passed. Extend it or celebrate what you saved"}
              </div>
            )}
          </div>
        );
      })}

      {form === null ? (
        <button className="btn-secondary btn-small inline-flex items-center gap-1.5" onClick={() => openForm(null)}>
          <Plus size={14} /> Add goal
        </button>
      ) : (
        <div className="mt-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-700/50 dark:bg-slate-800/30">
          <div className="mini-lbl !mb-2">{form.id ? "Edit goal" : "New goal"}</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="mini-lbl">Name</span>
              <input className="inp w-full !py-2 !text-xs" placeholder="e.g. Goa fund" value={fName} onChange={(e) => setFName(e.target.value)} autoFocus />
            </div>
            <div>
              <span className="mini-lbl">Target (₹)</span>
              <input className="inp w-full !py-2 !text-xs font-bold" type="number" min="0" placeholder="50000" value={fTarget} onChange={(e) => setFTarget(e.target.value)} />
            </div>
            <div>
              <span className="mini-lbl">Counts money put into</span>
              <Select
                className="inp w-full !py-2 !text-xs"
                value={fSource}
                onChange={setFSource}
                options={[
                  ...settings.buckets.map((b) => ({ value: "bucket:" + b.name, label: b.name + " (category)" })),
                  ...tags.map((t) => ({ value: "tag:" + t.tag, label: t.tag + " (label)" })),
                ]}
              />
            </div>
            <div>
              <span className="mini-lbl">By (optional)</span>
              <input className="inp w-full !py-2 !text-xs" type="month" value={fBy} onChange={(e) => setFBy(e.target.value)} />
            </div>
          </div>
          <div className="mt-2.5 flex gap-2">
            <button className="btn !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={saveGoal}>Save</button>
            <button className="btn-secondary !mt-0 !w-auto !px-4 !py-2 text-sm" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
