import { useState } from "react";
import { useApp } from "../context/AppContext.jsx";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

export default function AuthScreen() {
  const { sendOtp, skipAuth, notify } = useApp();
  const [email, setEmail] = useState(localStorage.getItem("pt_last_email") || "");
  const [step, setStep] = useState("email"); // "email" | "sent"
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const em = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(em)) return alertDlg("Enter a valid email");
    setBusy(true);
    try {
      await sendOtp(em);
      localStorage.setItem("pt_last_email", em);
      setStep("sent");
      notify("Link sent. Check your email");
    } catch (err) {
      alertDlg(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[400px] px-5 pt-16">
      <h1 className="brand text-center !text-[28px]">Paisa</h1>
      <p className="mb-6 mt-1.5 text-center text-sm text-slate-500 dark:text-slate-400">
        Sign in to sync your expenses
      </p>
      <div className="card">
        {step === "email" ? (
          <>
            <label className="lbl">Email</label>
            <input
              className="inp"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
            />
            <button className="btn mt-4" disabled={busy} onClick={send}>
              {busy ? "Sending…" : "Email me a sign-in link"}
            </button>
            <p className="mt-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
              No password needed. We'll email you a link that signs this device in. First sign-in creates your account.
            </p>
          </>
        ) : (
          <>
            <p className="text-sm leading-relaxed">
              Link sent to <b>{email.trim()}</b>.
              <br />
              Open the email <b>on this device</b> and tap the sign-in link. The app will open already signed in.
            </p>
            <button className="btn mt-4" onClick={() => window.location.reload()}>
              I clicked the link, refresh
            </button>
            <div className="mt-2.5 flex justify-between text-xs">
              <a
                href="#"
                className="text-slate-500 underline dark:text-slate-400"
                onClick={(e) => {
                  e.preventDefault();
                  setStep("email");
                }}
              >
                Change email
              </a>
              <a
                href="#"
                className="text-slate-500 underline dark:text-slate-400"
                onClick={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                Resend link
              </a>
            </div>
          </>
        )}
        <p className="mt-3.5 text-center text-xs">
          <a
            href="#"
            className="text-slate-500 underline dark:text-slate-400"
            onClick={(e) => {
              e.preventDefault();
              skipAuth();
            }}
          >
            Skip and use this device only (local mode)
          </a>
        </p>
      </div>
    </div>
  );
}
