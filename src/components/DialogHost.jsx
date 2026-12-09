import { useEffect, useState } from "react";
import { registerDialogHost } from "../lib/dialog.js";

// Obsidian-styled modal for confirms and alerts: ink backdrop with blur,
// elevated card, capsule actions. One dialog at a time; extra requests queue.
export default function DialogHost() {
  const [dlg, setDlg] = useState(null); // {type,title,message,confirmLabel,cancelLabel,danger,resolve}
  const [queue, setQueue] = useState([]);

  useEffect(
    () =>
      registerDialogHost(
        (opts) =>
          new Promise((resolve) => {
            setQueue((q) => [...q, { ...opts, resolve }]);
          })
      ),
    []
  );

  useEffect(() => {
    if (!dlg && queue.length) {
      setDlg(queue[0]);
      setQueue((q) => q.slice(1));
    }
  }, [dlg, queue]);

  if (!dlg) return null;

  const close = (result) => {
    dlg.resolve(result);
    setDlg(null);
  };
  const isConfirm = dlg.type === "confirm";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-[#0e0e0e]/70 p-5 pb-10 backdrop-blur-sm sm:items-center"
      onClick={() => close(isConfirm ? false : undefined)}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="toast-anim w-full max-w-[400px] rounded-2xl border border-[#e2e8f0]/10 bg-[#1c1b1b] p-5 !translate-x-0 !transform-none"
        style={{ animation: "rise 0.25s cubic-bezier(0.22,1,0.36,1) backwards" }}
        onClick={(e) => e.stopPropagation()}
      >
        {dlg.title && (
          <div className={"mini-lbl !mb-2 " + (dlg.danger ? "!text-red-400" : "")}>{dlg.title}</div>
        )}
        <p className="whitespace-pre-line text-[14px] leading-relaxed text-[#e5e2e1]">{dlg.message}</p>
        <div className="mt-5 flex gap-2.5">
          {isConfirm && (
            <button className="btn-secondary flex-1 !py-2.5 text-sm" onClick={() => close(false)} autoFocus={!!dlg.danger}>
              {dlg.cancelLabel || "Cancel"}
            </button>
          )}
          <button
            className={
              "btn !mt-0 flex-1 !py-2.5 text-sm " +
              (dlg.danger ? "!bg-[#ffb4ab] hover:!bg-[#ffc4bc]" : "")
            }
            onClick={() => close(isConfirm ? true : undefined)}
            autoFocus={!dlg.danger}
          >
            {dlg.confirmLabel || (isConfirm ? "Confirm" : "OK")}
          </button>
        </div>
      </div>
    </div>
  );
}
