// In-app dialogs replacing browser confirm()/alert(). A module-level bridge
// so plain code (stores, context actions) can open dialogs without prop
// drilling: DialogHost registers itself here on mount.
let host = null;
export const registerDialogHost = (fn) => {
  host = fn;
  return () => {
    if (host === fn) host = null;
  };
};

const norm = (opts) => (typeof opts === "string" ? { message: opts } : opts || {});

// confirmDlg({ title?, message, confirmLabel?, cancelLabel?, danger? }) -> Promise<boolean>
export function confirmDlg(opts) {
  if (typeof window !== "undefined" && window.__autoDialog) return Promise.resolve(true); // test seam
  const o = norm(opts);
  if (!host) return Promise.resolve(window.confirm(o.message)); // pre-mount fallback
  return host({ type: "confirm", ...o });
}

// alertDlg("message") or alertDlg({ title?, message }) -> Promise<void>
export function alertDlg(opts) {
  if (typeof window !== "undefined" && window.__autoDialog) return Promise.resolve();
  const o = norm(opts);
  if (!host) {
    window.alert(o.message);
    return Promise.resolve();
  }
  return host({ type: "alert", ...o });
}
