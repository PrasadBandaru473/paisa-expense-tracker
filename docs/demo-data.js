// Sample data for the GitHub Pages demo. The Pages workflow copies this file into dist/ and loads
// it from index.html; the app itself does not import it.
(function () {
  if (localStorage.getItem("pt_entries") !== null) return; // the visitor already has data
  let seed = 42;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const now = new Date();
  const ym = (back) => {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const today = now.getDate();
  let n = 0;
  const entries = [];
  const E = (o) =>
    entries.push({ id: "e" + ++n, status: "active", type: "expense", created_at: o.date + "T09:00:00Z", ...o });
  const day = (m, d) => `${m}-${String(d).padStart(2, "0")}`;
  const daily = [
    ["groceries", 640, 1900], ["lunch", 180, 420], ["coffee", 120, 260], ["fuel", 500, 1500],
    ["dinner out", 600, 1800], ["movie", 350, 700], ["cab", 150, 480], ["pharmacy", 200, 900],
    ["snacks", 80, 240], ["shopping", 900, 3200],
  ];
  for (let back = 11; back >= 0; back--) {
    const m = ym(back);
    const last = back === 0 ? today : 28;
    E({ type: "credit", credit_source: "salary", amount: 85000, date: day(m, 1) });
    if (last >= 2) E({ bucket: "Needs", amount: 18000, date: day(m, 2), note: "rent" });
    if (last >= 3) E({ bucket: "Savings", amount: 15000, date: day(m, 3), note: "mutual fund sip" });
    if (last >= 5) E({ bucket: "Needs", amount: 1400 + Math.round(rnd() * 600), date: day(m, 5), note: "electricity" });
    if (last >= 6) E({ bucket: "Needs", amount: 799, date: day(m, 6), note: "internet" });
    if (last >= 7) E({ bucket: "Debt clear", amount: 5000, date: day(m, 7), note: "bike loan", debt_id: "d1" });
    if (last >= 4) E({ bucket: "Sent out", amount: 8000, date: day(m, 4), note: "Meera" });
    const count = back === 0 ? Math.min(14, last * 2) : 22 + Math.floor(rnd() * 8);
    for (let i = 0; i < count; i++) {
      const [note, lo, hi] = pick(daily);
      const d = 1 + Math.floor(rnd() * last);
      const onCard = rnd() < 0.3;
      E({
        bucket: note === "groceries" || note === "pharmacy" ? "Needs" : "Expenses",
        amount: Math.round((lo + rnd() * (hi - lo)) / 10) * 10,
        date: day(m, d),
        note,
        ...(onCard && back === 0 ? { account_id: "acc1" } : {}),
      });
    }
  }
  const cur = ym(0);
  E({ bucket: "Lent out", amount: 6000, date: day(cur, Math.min(today, 3)), note: "trip advance", split_state: "open", owed_by: "Vikram" });
  E({ bucket: "Lent out", amount: 2500, date: day(cur, Math.min(today, 5)), note: "concert tickets", split_state: "open", owed_by: "Rahul" });

  const start = ym(11) + "-01T00:00:00Z";
  const accounts = [
    { id: "acc1", name: "Credit Card", kind: "credit_card", credit_limit: 150000, bill_day: 18, created_at: start, closed_at: null },
    { id: "acc2", name: "Pay Later", kind: "pay_later", credit_limit: null, bill_day: null, created_at: start, closed_at: null },
  ];
  const debts = [{ id: "d1", name: "bike loan", total_owed: 90000, owed_to: "Bank", created_at: start, closed_at: null }];
  const emis = [
    { id: "emi1", name: "Laptop EMI", total: 72000, monthly: 6000, due_day: 12, bucket: "Needs", created_at: ym(5) + "-01T00:00:00Z", closed_at: null },
  ];
  const settings = {
    buckets: [
      { name: "Needs", budget: 30000 }, { name: "Savings", budget: 0 }, { name: "Debt clear", budget: 0 },
      { name: "Lent out", budget: 0 }, { name: "Sent out", budget: 0 }, { name: "Expenses", budget: 20000 },
    ],
    guideHintDismissed: true,
    lastBackupAt: now.toISOString(),
  };
  localStorage.setItem("pt_entries", JSON.stringify(entries));
  localStorage.setItem("pt_debts", JSON.stringify(debts));
  localStorage.setItem("pt_accounts", JSON.stringify(accounts));
  localStorage.setItem("pt_emis", JSON.stringify(emis));
  localStorage.setItem("pt_settings", JSON.stringify(settings));
})();
