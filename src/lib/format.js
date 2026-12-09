const inrFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const fmt = (n) => "₹" + inrFmt.format(Math.round(Math.abs(Number(n) || 0)));
export const fmtSigned = (n) => (n < 0 ? "−" : "") + fmt(n);

export const todayStr = () => {
  const d = new Date();
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
};

export const thisMonth = () => todayStr().slice(0, 7);

export const monthLabel = (m) =>
  new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

// "Today" / "Yesterday" / "Sat, 5 Jul"
export const dayLabel = (dateStr) => {
  const today = todayStr();
  if (dateStr === today) return "Today";
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday =
    y.getFullYear() + "-" + String(y.getMonth() + 1).padStart(2, "0") + "-" + String(y.getDate()).padStart(2, "0");
  if (dateStr === yesterday) return "Yesterday";
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

export const shortMonth = (m) =>
  new Date(m + "-01T00:00:00").toLocaleDateString("en-IN", { month: "short" });

export const shiftMonthStr = (m, delta) => {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y, mo - 1 + delta, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
};

// display-only note cleanup: casing + whitespace, never rewording.
// Data stays exactly as typed; this runs at render time only.
const FORCE_UPPER = new Set(["emi", "upi", "atm", "gst", "fd", "rd", "sip", "gpay", "rtc", "tv", "ac", "cc"]);
const NO_VOWELS = /^[bcdfghjklmnpqrstvwxz]{2,4}$/i; // short vowel-less words read as acronyms (kfc, rtc)
export function prettyNote(s) {
  if (!s) return s;
  return String(s)
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((w) => {
      if (FORCE_UPPER.has(w.toLowerCase()) || NO_VOWELS.test(w)) return w.toUpperCase();
      if (/[A-Z]/.test(w.slice(1))) return w; // typed casing like iPhone stays
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

export const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 3) | 8).toString(16);
      });

export const CREDIT_SOURCES = {
  salary: "Salary",
  cashback: "Cashback",
  opening_balance: "Opening balance",
  other: "Other income",
};
