import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { LocalStore, CloudStore, getClient, getCloudConfig, setCloudConfig, clearCloudConfig, resetClient, loadBakedConfig, isBaked, readCloudCache, writeCloudCache, clearCloudCache, subscribeRealtime, isNetworkError, setDirty, isDirty, dirtyRows, reconcileToCloud } from "../lib/store.js";
import { defaultSettings, isSentBucket, changedRows, revertRows } from "../lib/logic.js";
import { uid } from "../lib/format.js";
import { autoSettle } from "../lib/autosettle.js";
import { confirmDlg, alertDlg } from "../lib/dialog.js";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [data, setData] = useState({ entries: [], debts: [], accounts: [], emis: [], settings: defaultSettings() });
  const [ready, setReady] = useState(false);
  const [cloud, setCloud] = useState(false);
  const [needAuth, setNeedAuth] = useState(false);
  const [sessionEmail, setSessionEmail] = useState(null);
  const [toast, setToast] = useState(null);
  const storeRef = useRef(LocalStore);
  const toastTimer = useRef(null);
  const activatedRef = useRef(false);
  const navRef = useRef({}); // App registers cross-view navigation handlers here
  const [pendingSync, setPendingSync] = useState(isDirty()); // offline edits waiting
  const pendingWrites = useRef(0); // in-flight persists (pauses live-sync refetch)
  const refetchTimer = useRef(null);
  const dataRef = useRef(null);

  dataRef.current = data;

  const notify = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  // ---------- boot ----------
  useEffect(() => {
    (async () => {
      // paint immediately from whatever we have on this device
      const local = await LocalStore.loadAll();
      const cache = readCloudCache();
      setData(cache ? cache : local);
      setReady(true);
      // config + auth resolve after first paint
      await loadBakedConfig();
      const client = getClient();
      if (client) {
        // magic-link landing: supabase-js parses #access_token from the URL on init,
        // and this listener catches the SIGNED_IN event it emits
        client.auth.onAuthStateChange((event, session) => {
          if (event === "SIGNED_IN" && session) activateCloud(session);
        });
        const { data: s } = await client.auth.getSession();
        if (s?.session) await activateCloud(s.session);
        else setNeedAuth(true);
      } else if (cache) {
        // no cloud configured anymore — cached cloud data would mislead
        setData(local);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function activateCloud(session) {
    if (activatedRef.current) return;
    activatedRef.current = true;
    try {
      const localData = await LocalStore.loadAll();
      const cloudData = await CloudStore.loadAll();
      let next = cloudData;
      if (localData.entries.length && !cloudData.entries.length) {
        if (await confirmDlg(`Upload ${localData.entries.length} entries from this device to the cloud?`)) {
          await CloudStore.bulkUpload(localData);
          next = { ...(await CloudStore.loadAll()), settings: localData.settings };
          await CloudStore.saveSettings({ settings: localData.settings });
          notify("Uploaded ✓");
        }
      }
      storeRef.current = CloudStore;
      if (isDirty()) {
        // offline edits from last session win — push them, then re-read
        try {
          await reconcileToCloud(readCloudCache() || next, dirtyRows());
          setDirty(false);
          setPendingSync(false);
          next = await CloudStore.loadAll();
        } catch (e2) {
          console.error("boot reconcile failed", e2);
        }
      }
      setData(next);
      writeCloudCache(next);
      setCloud(true);
      setNeedAuth(false);
      setSessionEmail(session.user.email);
    } catch (err) {
      console.error(err);
      alertDlg("Cloud connect failed: " + (err.message || err) + "\nDid you run the SQL schema in Supabase?");
      storeRef.current = LocalStore;
      setCloud(false);
      activatedRef.current = false;
    }
  }

  // ---------- generic mutate helper (OPTIMISTIC) ----------
  // UI updates immediately; the write happens in the background.
  // If it fails, the change is rolled back and the user is told.
  async function mutate(nextData, persistFn, okMsg) {
    const prev = data;
    setData(nextData);
    if (okMsg) notify(okMsg);
    pendingWrites.current++;
    persistFn()
      .then(() => {
        if (storeRef.current.kind === "cloud") writeCloudCache(nextData);
      })
      .catch((err) => {
        console.error(err);
        const offlineOk = nextData.settings?.offlineQueue !== false;
        if (storeRef.current.kind === "cloud" && offlineOk && isNetworkError(err)) {
          // keep the change on-device; reconcile when back online
          writeCloudCache(nextData);
          setDirty(changedRows(prev, nextData));
          setPendingSync(true);
          notify("Saved on this device. Will sync when online");
        } else {
          setData((cur) => revertRows(cur, prev, changedRows(prev, nextData)));
          alertDlg("Couldn't save. The change was rolled back.\n" + (err.message || err));
        }
      })
      .finally(() => {
        pendingWrites.current--;
      });
    return true;
  }

  // push offline edits, then re-read truth
  const syncNow = useCallback(async () => {
    if (!isDirty() || storeRef.current.kind !== "cloud") return;
    try {
      const snapshot = readCloudCache() || dataRef.current;
      await reconcileToCloud(snapshot, dirtyRows());
      setDirty(false);
      setPendingSync(false);
      const fresh = await CloudStore.loadAll();
      setData(fresh);
      writeCloudCache(fresh);
      notify("Back in sync ✓");
    } catch (err) {
      console.error("sync failed", err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // reconnect → reconcile
  useEffect(() => {
    const onOnline = () => syncNow();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [syncNow]);

  // live multi-device sync: on any remote change, debounce then re-read truth.
  // never merges — always replaces with a fresh full read, so it can't corrupt.
  useEffect(() => {
    if (!cloud) return;
    if (data.settings?.liveSync === false) return;
    const schedule = () => {
      clearTimeout(refetchTimer.current);
      refetchTimer.current = setTimeout(async () => {
        if (pendingWrites.current > 0 || isDirty()) return schedule(); // wait out our own writes
        try {
          const fresh = await CloudStore.loadAll();
          setData(fresh);
          writeCloudCache(fresh);
        } catch {
          /* transient — next event retries */
        }
      }, 800);
    };
    const unsub = subscribeRealtime(schedule);
    return () => {
      clearTimeout(refetchTimer.current);
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud, data.settings?.liveSync]);

  // ---------- actions ----------
  // money in a lent/loan bucket is a receivable: track it from the start so
  // repayments always have somewhere to land
  const withLentTracking = (e) =>
    e.type === "expense" && isSentBucket(e.bucket) && e.split_state === undefined
      ? { ...e, split_state: "open" }
      : e;

  const addEntry = async (entry) => {
    const e = withLentTracking({ id: uid(), status: "active", created_at: new Date().toISOString(), ...entry });
    const { entries, settled } = autoSettle([...data.entries, e]);
    const next = { ...data, entries };
    return mutate(
      next,
      async () => {
        await storeRef.current.addEntry(next, e);
        for (const p of settled) await storeRef.current.updateEntry(next, p);
      },
      settled.length ? "Saved · settled ✓" : "Saved ✓"
    );
  };

  // status changes cascade: a split parent carries its linked returns along
  // (bin/revert/restore move them as one unit)
  const setEntryStatus = async (id, status, msg) => {
    const e = data.entries.find((x) => x.id === id);
    if (!e) return false;
    const children = data.entries.filter((x) => x.parent_id === id && x.status !== status);
    if (children.length && status !== "active") {
      const verb = status === "deleted" ? "moved to the bin" : "reverted";
      if (!await confirmDlg(`This split bill has ${children.length} linked return${children.length === 1 ? "" : "s"}. They will be ${verb} together with it. Continue?`))
        return false;
    }
    const ids = new Set([id, ...children.map((c) => c.id)]);
    const next = {
      ...data,
      entries: data.entries.map((x) => (ids.has(x.id) ? { ...x, status } : x)),
    };
    return mutate(
      next,
      async () => {
        for (const eid of ids) {
          const upd = next.entries.find((x) => x.id === eid);
          await storeRef.current.updateEntry(next, upd);
        }
      },
      msg
    );
  };

  // record one or many split returns against parent expenses
  const addSplitReturns = async (list) => {
    const es = list
      .filter((x) => x.amount > 0)
      .map((x) => ({
        id: uid(),
        status: "active",
        created_at: new Date().toISOString(),
        type: "credit",
        credit_source: "split_return",
        parent_id: x.parentId,
        amount: x.amount,
        date: x.date,
        note: x.note || null,
      }));
    if (!es.length) return false;
    const { entries, settled } = autoSettle([...data.entries, ...es]);
    const next = { ...data, entries };
    return mutate(
      next,
      async () => {
        await storeRef.current.addEntries(next, es);
        for (const p of settled) await storeRef.current.updateEntry(next, p);
      },
      `Return${es.length === 1 ? "" : "s"} recorded${settled.length ? " · settled" : ""} ✓`
    );
  };

  // convert an existing credit into a split return (or back to normal income)
  const linkReturn = async (id, parentId) => {
    const e = data.entries.find((x) => x.id === id);
    if (!e) return false;
    const upd = { ...e, credit_source: "split_return", parent_id: parentId };
    const { entries, settled } = autoSettle(data.entries.map((x) => (x.id === id ? upd : x)));
    const next = { ...data, entries };
    return mutate(
      next,
      async () => {
        await storeRef.current.updateEntry(next, upd);
        for (const p of settled) await storeRef.current.updateEntry(next, p);
      },
      settled.length ? "Linked as split return · settled ✓" : "Linked as split return ✓"
    );
  };

  const unlinkReturn = async (id) => {
    const e = data.entries.find((x) => x.id === id);
    if (!e) return false;
    const upd = { ...e, credit_source: "other", parent_id: null };
    const next = { ...data, entries: data.entries.map((x) => (x.id === id ? upd : x)) };
    return mutate(next, () => storeRef.current.updateEntry(next, upd), "Unlinked. Now counted as income");
  };

  // tag / untag any transaction (trips & groupings)
  const setEntryTag = async (id, tag) => {
    const e = data.entries.find((x) => x.id === id);
    if (!e) return false;
    const upd = { ...e, sub_tag: (tag || "").trim() || null };
    const next = { ...data, entries: data.entries.map((x) => (x.id === id ? upd : x)) };
    return mutate(next, () => storeRef.current.updateEntry(next, upd), upd.sub_tag ? `Labelled ${upd.sub_tag} ✓` : "Label removed");
  };

  // who owes this money back (clubs collectables together)
  const setOwedBy = async (id, name) => {
    const e = data.entries.find((x) => x.id === id);
    if (!e) return false;
    const upd = { ...e, owed_by: (name || "").trim() || null };
    const next = { ...data, entries: data.entries.map((x) => (x.id === id ? upd : x)) };
    return mutate(
      next,
      () => storeRef.current.updateEntry(next, upd),
      upd.owed_by ? `Owed by ${upd.owed_by} ✓` : "Name removed"
    );
  };

  const setSplitState = async (id, split_state, msg) => {
    const e = data.entries.find((x) => x.id === id);
    if (!e) return false;
    const upd = { ...e, split_state };
    const next = { ...data, entries: data.entries.map((x) => (x.id === id ? upd : x)) };
    return mutate(next, () => storeRef.current.updateEntry(next, upd), msg);
  };

  // settle a receivable and optionally record HOW it was settled in the note
  const settleWithNote = async (id, note) => {
    const e = data.entries.find((x) => x.id === id);
    if (!e) return false;
    const t = (note || "").trim();
    const upd = {
      ...e,
      split_state: "settled",
      note: t ? (e.note ? `${e.note} · settled: ${t}` : `settled: ${t}`) : e.note,
    };
    const next = { ...data, entries: data.entries.map((x) => (x.id === id ? upd : x)) };
    return mutate(next, () => storeRef.current.updateEntry(next, upd), "Settled ✓");
  };

  // edit in place — same transaction, new values; previous values are kept
  // as a snapshot in entry.edits so every change stays auditable
  const editEntry = async (originalId, entry) => {
    const orig = data.entries.find((x) => x.id === originalId);
    if (!orig) return false;
    const snapshot = {
      at: new Date().toISOString(),
      prev: {
        date: orig.date,
        amount: orig.amount,
        type: orig.type,
        credit_source: orig.credit_source || null,
        bucket: orig.bucket || null,
        sub_tag: orig.sub_tag || null,
        note: orig.note || null,
        debt_id: orig.debt_id || null,
      },
    };
    const upd = {
      ...orig,
      ...entry,
      edits: [...(orig.edits || []), snapshot],
      // normalize type-dependent fields so switching type never leaves stale data
      bucket: entry.type === "expense" ? entry.bucket ?? null : null,
      debt_id: entry.type === "expense" ? entry.debt_id ?? null : null,
      account_id: entry.type === "expense" ? entry.account_id ?? null : null,
      sub_tag: entry.type === "expense" ? entry.sub_tag ?? null : null,
      credit_source: entry.type === "credit" ? entry.credit_source ?? "salary" : null,
    };
    // moved INTO a lent/loan category by this edit → start tracking it,
    // same as new lent entries (never overrides an explicit split state)
    if (upd.type === "expense" && isSentBucket(upd.bucket) && !isSentBucket(orig.bucket) && upd.split_state == null) {
      upd.split_state = "open";
    }
    const next = { ...data, entries: data.entries.map((x) => (x.id === originalId ? upd : x)) };
    return mutate(next, () => storeRef.current.updateEntry(next, upd), "Updated ✓");
  };

  // bulk import (paste-note): entries + any new buckets in ONE state update
  const importEntries = async (list, newBucketNames = []) => {
    const es = list.map((x) =>
      withLentTracking({
        id: uid(),
        status: "active",
        created_at: new Date().toISOString(),
        ...x,
      })
    );
    const settings = newBucketNames.length
      ? {
          ...data.settings,
          buckets: [
            ...data.settings.buckets,
            ...newBucketNames.map((n) => ({ name: n, budget: 0 })),
          ],
        }
      : data.settings;
    const next = { ...data, settings, entries: [...data.entries, ...es] };
    return mutate(
      next,
      async () => {
        await storeRef.current.addEntries(next, es);
        if (newBucketNames.length) await storeRef.current.saveSettings(next);
      },
      `Added ${es.length} entries ✓`
    );
  };

  // apply monthly defaults: create this month's entries (possibly edited/extended
  // copies of the templates) and mark the month as handled — one state update.
  // Pass an empty list to "skip" the month.
  const applyDefaults = async (month, list) => {
    const es = list.map((x) => ({
      id: uid(),
      status: "active",
      created_at: new Date().toISOString(),
      ...x,
    }));
    const settings = {
      ...data.settings,
      defaultsApplied: { ...(data.settings.defaultsApplied || {}), [month]: true },
    };
    const next = { ...data, settings, entries: [...data.entries, ...es] };
    return mutate(
      next,
      async () => {
        if (es.length) await storeRef.current.addEntries(next, es);
        await storeRef.current.saveSettings(next);
      },
      es.length ? `Added ${es.length} entries ✓` : "Skipped for this month"
    );
  };

  const addDebt = async (name, totalOwed, owedTo = null) => {
    const d = { id: uid(), name, total_owed: totalOwed, owed_to: owedTo, created_at: new Date().toISOString(), closed_at: null };
    const next = { ...data, debts: [...data.debts, d] };
    return mutate(next, () => storeRef.current.addDebt(next, d), "Debt added ✓");
  };

  const updateDebt = async (debt, msg) => {
    const next = { ...data, debts: data.debts.map((x) => (x.id === debt.id ? debt : x)) };
    return mutate(next, () => storeRef.current.updateDebt(next, debt), msg);
  };

  const removeDebt = async (id) => {
    if (storeRef.current.kind === "cloud" && typeof navigator !== "undefined" && navigator.onLine === false)
      return alertDlg("Deleting isn't available offline. Try again when connected.");
    const next = { ...data, debts: data.debts.filter((x) => x.id !== id) };
    return mutate(next, () => storeRef.current.deleteDebt(next, id), "Debt deleted");
  };

  // ---- payment accounts (credit cards / pay-later) ----
  const addAccount = async ({ name, kind, credit_limit, bill_day, statement_day }) => {
    const a = {
      id: uid(),
      name,
      kind: kind || "credit_card",
      credit_limit: credit_limit || null,
      bill_day: bill_day || null,
      statement_day: statement_day || null,
      created_at: new Date().toISOString(),
      closed_at: null,
    };
    const next = { ...data, accounts: [...(data.accounts || []), a] };
    return mutate(next, () => storeRef.current.addAccount(next, a), "Account added ✓");
  };

  const updateAccount = async (a, msg) => {
    const next = { ...data, accounts: (data.accounts || []).map((x) => (x.id === a.id ? a : x)) };
    return mutate(next, () => storeRef.current.updateAccount(next, a), msg);
  };

  const removeAccount = async (id) => {
    if (storeRef.current.kind === "cloud" && typeof navigator !== "undefined" && navigator.onLine === false)
      return alertDlg("Deleting isn't available offline. Try again when connected.");
    const next = { ...data, accounts: (data.accounts || []).filter((x) => x.id !== id) };
    return mutate(next, () => storeRef.current.deleteAccount(next, id), "Account deleted");
  };

  // bill payment: cash out, dues down — never counted as spending
  const payAccountBill = async (accountId, amount, date, note) => {
    const account = (data.accounts || []).find((a) => a.id === accountId);
    const e = {
      id: uid(),
      status: "active",
      created_at: new Date().toISOString(),
      type: "expense",
      bucket: null,
      account_id: accountId,
      amount,
      date,
      note: note || (account ? `${account.name} bill payment` : "bill payment"),
    };
    const next = { ...data, entries: [...data.entries, e] };
    return mutate(next, () => storeRef.current.addEntry(next, e), "Bill payment recorded ✓");
  };

  // ---- EMIs (installment purchases) ----
  const addEmi = async ({ name, total, monthly, due_day, bucket, account_id }) => {
    const x = {
      id: uid(),
      name,
      total,
      monthly,
      due_day: due_day || null,
      bucket: bucket || null,
      account_id: account_id || null,
      created_at: new Date().toISOString(),
      closed_at: null,
    };
    const next = { ...data, emis: [...(data.emis || []), x] };
    return mutate(next, () => storeRef.current.addEmi(next, x), "EMI added ✓");
  };

  const updateEmi = async (x, msg) => {
    const next = { ...data, emis: (data.emis || []).map((e) => (e.id === x.id ? x : e)) };
    return mutate(next, () => storeRef.current.updateEmi(next, x), msg);
  };

  const removeEmi = async (id) => {
    if (storeRef.current.kind === "cloud" && typeof navigator !== "undefined" && navigator.onLine === false)
      return alertDlg("Deleting isn't available offline. Try again when connected.");
    const next = { ...data, emis: (data.emis || []).filter((e) => e.id !== id) };
    return mutate(next, () => storeRef.current.deleteEmi(next, id), "EMI deleted");
  };

  // installment payment = a normal expense linked via emi_id (counts as spending)
  const payEmi = async (emi, paidCount, months, date) => {
    // installment inherits the EMI's payment account (card swipe vs cash) and,
    // for lent-bucket EMIs, is tracked as a receivable like any lent entry
    const e = withLentTracking({
      id: uid(),
      status: "active",
      created_at: new Date().toISOString(),
      type: "expense",
      bucket: emi.bucket || "Needs",
      amount: emi.monthly,
      date,
      note: `${emi.name} EMI ${paidCount + 1}/${months}`,
      emi_id: emi.id,
      account_id: emi.account_id || null,
    });
    const next = { ...data, entries: [...data.entries, e] };
    return mutate(next, () => storeRef.current.addEntry(next, e), "Installment paid ✓");
  };

  const addBucket = async (name) => {
    const settings = {
      ...data.settings,
      buckets: [...data.settings.buckets, { name, budget: 0 }],
    };
    const next = { ...data, settings };
    return mutate(next, () => storeRef.current.saveSettings(next), `Category "${name}" added ✓`);
  };

  // per-day journal note (stored in settings, synced)
  const setDayNote = async (date, text) => {
    const dayNotes = { ...(data.settings.dayNotes || {}) };
    const t = (text || "").trim();
    if (t) dayNotes[date] = t;
    else delete dayNotes[date];
    const settings = { ...data.settings, dayNotes };
    const next = { ...data, settings };
    return mutate(next, () => storeRef.current.saveSettings(next), t ? "Day note saved ✓" : "Day note removed");
  };

  // save categories AND migrate renamed ones across all transactions + templates
  const saveBucketsAndMigrate = async (buckets, renames) => {
    let entries = data.entries;
    let templates = data.settings.templates || [];
    for (const { from, to } of renames) {
      entries = entries.map((e) => (e.bucket === from ? { ...e, bucket: to } : e));
      templates = templates.map((t) => (t.bucket === from ? { ...t, bucket: to } : t));
    }
    const settings = { ...data.settings, buckets, templates };
    const next = { ...data, settings, entries };
    return mutate(
      next,
      async () => {
        for (const r of renames) await storeRef.current.renameBucket(next, r.from, r.to);
        await storeRef.current.saveSettings(next);
      },
      renames.length ? "Categories updated, transactions migrated ✓" : "Saved ✓"
    );
  };

  const saveSettings = async (settings, msg = "Saved ✓") => {
    const next = { ...data, settings };
    return mutate(next, () => storeRef.current.saveSettings(next), msg);
  };

  const importAll = async (imported) => {
    const next = {
      entries: imported.entries || [],
      debts: imported.debts || [],
      accounts: imported.accounts || [],
      emis: imported.emis || [],
      settings: imported.settings || defaultSettings(),
    };
    return mutate(next, () => storeRef.current.replaceAll(next), "Imported ✓");
  };

  const eraseLocal = () => {
    ["pt_entries", "pt_debts", "pt_settings"].forEach((k) => localStorage.removeItem(k));
    if (!cloud) setData({ entries: [], debts: [], settings: defaultSettings() });
    notify("Erased");
  };

  // ---------- cloud / auth ----------
  const connectCloud = async (url, key) => {
    setCloudConfig(url, key);
    resetClient();
    const client = getClient();
    const { data: s } = await client.auth.getSession();
    if (s?.session) await activateCloud(s.session);
    else setNeedAuth(true);
  };

  // magic-link login — no password; account auto-created on first sign-in.
  // The emailed link returns to this app's own URL and signs the device in.
  const sendOtp = async (email) => {
    const { error } = await getClient().auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: window.location.origin + window.location.pathname,
      },
    });
    if (error) throw error;
  };

  const verifyOtp = async (email, token) => {
    const { data: d, error } = await getClient().auth.verifyOtp({ email, token, type: "email" });
    if (error) throw error;
    await activateCloud(d.session);
  };

  const signOut = async () => {
    clearCloudCache();
    const client = getClient();
    if (client) await client.auth.signOut();
    window.location.reload();
  };

  const disconnectCloud = () => {
    clearCloudConfig();
    clearCloudCache();
    window.location.reload();
  };

  const skipAuth = () => setNeedAuth(false);
  const requestAuth = () => setNeedAuth(true);

  const value = {
    ...data,
    ready,
    cloud,
    needAuth,
    sessionEmail,
    toast,
    cloudConfigured: !!getCloudConfig(),
    baked: isBaked(),
    addEntry,
    importEntries,
    applyDefaults,
    addSplitReturns,
    setSplitState,
    linkReturn,
    unlinkReturn,
    setEntryTag,
    setOwedBy,
    setDayNote,
    settleWithNote,
    setEntryStatus,
    editEntry,
    addDebt,
    updateDebt,
    removeDebt,
    addAccount,
    updateAccount,
    removeAccount,
    payAccountBill,
    addEmi,
    updateEmi,
    removeEmi,
    payEmi,
    addBucket,
    saveSettings,
    saveBucketsAndMigrate,
    importAll,
    eraseLocal,
    connectCloud,
    sendOtp,
    verifyOtp,
    signOut,
    disconnectCloud,
    skipAuth,
    requestAuth,
    notify,
    pendingSync,
    syncNow,
    registerNavigator: (obj) => {
      navRef.current = obj;
    },
    navGo: (fn, ...args) => navRef.current[fn] && navRef.current[fn](...args),
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
