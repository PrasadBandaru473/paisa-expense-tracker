import { createClient } from "@supabase/supabase-js";
import { defaultSettings } from "./logic.js";

// ---------- supabase config ----------
// Priority: baked config (config.json shipped with the app) > device-local (pasted in Settings)
let baked = null;
export const setBakedConfig = (c) => {
  if (c && c.url && c.key) baked = { url: c.url.replace(/\/$/, ""), key: c.key };
};
export const isBaked = () => !!baked;
export const loadBakedConfig = async () => {
  try {
    const r = await fetch("./config.json", { cache: "no-store" });
    if (r.ok) setBakedConfig(await r.json());
  } catch {
    /* file:// or missing config.json — fall back to manual settings */
  }
  return isBaked();
};

export const getCloudConfig = () => {
  if (baked) return baked;
  try {
    return JSON.parse(localStorage.getItem("pt_supabase") || "null");
  } catch {
    return null;
  }
};
export const setCloudConfig = (url, key) =>
  localStorage.setItem("pt_supabase", JSON.stringify({ url: url.replace(/\/$/, ""), key }));
export const clearCloudConfig = () => localStorage.removeItem("pt_supabase");

let sb = null;
export const getClient = () => {
  if (sb) return sb;
  const c = getCloudConfig();
  if (!c) return null;
  sb = createClient(c.url, c.key);
  return sb;
};
export const resetClient = () => {
  sb = null;
};

// ---------- row shaping ----------
const stripEntry = (e) => ({
  id: e.id,
  date: e.date,
  amount: e.amount,
  type: e.type,
  credit_source: e.credit_source || null,
  bucket: e.bucket || null,
  sub_tag: e.sub_tag || null,
  note: e.note || null,
  debt_id: e.debt_id || null,
  parent_id: e.parent_id || null,
  account_id: e.account_id || null,
  emi_id: e.emi_id || null,
  owed_by: e.owed_by || null,
  split_state: e.split_state || null,
  status: e.status,
  edits: e.edits && e.edits.length ? e.edits : null,
});
const stripAccount = (a) => ({
  id: a.id,
  name: a.name,
  kind: a.kind || "credit_card",
  credit_limit: a.credit_limit ?? null,
  bill_day: a.bill_day ?? null,
  closed_at: a.closed_at || null,
});
const stripEmi = (x) => ({
  id: x.id,
  name: x.name,
  total: x.total,
  monthly: x.monthly,
  due_day: x.due_day ?? null,
  bucket: x.bucket || null,
  account_id: x.account_id || null,
  closed_at: x.closed_at || null,
});
const stripDebt = (d) => ({
  id: d.id,
  name: d.name,
  total_owed: d.total_owed,
  owed_to: d.owed_to || null,
  closed_at: d.closed_at || null,
});

// ---------- Local store ----------
const lsGet = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "null") ?? fallback;
  } catch {
    return fallback;
  }
};

// ---- cloud cache: last-known cloud data, for instant paint on next open ----
export const readCloudCache = () => {
  try {
    return JSON.parse(localStorage.getItem("pt_cache") || "null");
  } catch {
    return null;
  }
};
export const writeCloudCache = (d) => {
  try {
    localStorage.setItem(
      "pt_cache",
      JSON.stringify({ entries: d.entries, debts: d.debts, accounts: d.accounts || [], emis: d.emis || [], settings: d.settings })
    );
  } catch {
    /* storage full — cache is best-effort */
  }
};
export const clearCloudCache = () => localStorage.removeItem("pt_cache");

// ---- Wave 3: live sync + offline queue ----

// subscribe to any change on our tables; caller gets a single "something changed" ping.
// requires (once, in Supabase SQL editor):
//   alter publication supabase_realtime add table entries, debts, accounts, emis, app_settings;
export const subscribeRealtime = (onChange) => {
  const client = getClient();
  if (!client) return () => {};
  try {
    const ch = client.channel("paisa-live");
    for (const table of ["entries", "debts", "accounts", "emis", "app_settings"]) {
      ch.on("postgres_changes", { event: "*", schema: "public", table }, onChange);
    }
    ch.subscribe();
    return () => {
      try {
        client.removeChannel(ch);
      } catch {
        /* already gone */
      }
    };
  } catch {
    return () => {};
  }
};

// does this error look like "no network" rather than "server said no"?
export const isNetworkError = (err) => {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("network request failed") || msg.includes("load failed");
};

// pt_dirty holds the ids changed offline per table (from changedRows);
// "1" from older builds means "push everything"
export const dirtyRows = () => {
  try {
    const v = JSON.parse(localStorage.getItem("pt_dirty") || "null");
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
};
export const setDirty = (changed) => {
  if (!changed) return localStorage.removeItem("pt_dirty");
  if (isDirty() && !dirtyRows()) return; // old "1": everything gets pushed anyway
  const cur = dirtyRows() || {};
  for (const [t, v] of Object.entries(changed))
    cur[t] = v === true ? true : [...new Set([...(cur[t] || []), ...v])];
  localStorage.setItem("pt_dirty", JSON.stringify(cur));
};
export const isDirty = () => !!localStorage.getItem("pt_dirty");

const chunks = (arr, n = 200) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

// push the rows changed offline (all rows when rows is null) to the cloud,
// as idempotent upserts by primary key. used to reconcile after offline edits.
export const reconcileToCloud = async (state, rows = null) => {
  const client = getClient();
  if (!client) throw new Error("no cloud client");
  const pick = (t) => {
    const ids = rows && new Set(rows[t] || []);
    return (state[t] || []).filter((r) => !ids || ids.has(r.id));
  };
  for (const part of chunks(pick("entries").map(stripEntry))) {
    const { error } = await client.from("entries").upsert(part);
    if (error) throw error;
  }
  for (const d of pick("debts").map(stripDebt)) {
    const { error } = await client.from("debts").upsert(d);
    if (error) throw error;
  }
  for (const a of pick("accounts").map(stripAccount)) {
    const { error } = await client.from("accounts").upsert(a);
    if (error) throw error;
  }
  for (const x of pick("emis").map(stripEmi)) {
    const { error } = await client.from("emis").upsert(x);
    if (error) throw error;
  }
  if (rows && !rows.settings) return;
  const { error } = await client.from("app_settings").upsert({ data: state.settings });
  if (error) throw error;
};

export const LocalStore = {
  kind: "local",
  async loadAll() {
    return {
      entries: lsGet("pt_entries", []),
      debts: lsGet("pt_debts", []),
      accounts: lsGet("pt_accounts", []),
      emis: lsGet("pt_emis", []),
      settings: lsGet("pt_settings", defaultSettings()),
    };
  },
  persist(state) {
    localStorage.setItem("pt_entries", JSON.stringify(state.entries));
    localStorage.setItem("pt_debts", JSON.stringify(state.debts));
    localStorage.setItem("pt_accounts", JSON.stringify(state.accounts || []));
    localStorage.setItem("pt_emis", JSON.stringify(state.emis || []));
    localStorage.setItem("pt_settings", JSON.stringify(state.settings));
  },
  async addEntry(state, e) {
    this.persist(state);
  },
  async addEntries(state, es) {
    this.persist(state);
  },
  async updateEntry(state, e) {
    this.persist(state);
  },
  async addDebt(state, d) {
    this.persist(state);
  },
  async updateDebt(state, d) {
    this.persist(state);
  },
  async deleteDebt(state, id) {
    this.persist(state);
  },
  async renameBucket(state, from, to) {
    this.persist(state);
  },
  async addAccount(state, a) {
    this.persist(state);
  },
  async updateAccount(state, a) {
    this.persist(state);
  },
  async deleteAccount(state, id) {
    this.persist(state);
  },
  async addEmi(state, x) {
    this.persist(state);
  },
  async updateEmi(state, x) {
    this.persist(state);
  },
  async deleteEmi(state, id) {
    this.persist(state);
  },
  async saveSettings(state) {
    this.persist(state);
  },
  async replaceAll(state) {
    this.persist(state);
  },
};

// ---------- Cloud store (Supabase) ----------
// Supabase returns at most 1000 rows per request, so read entries page by page
const PAGE = 1000;
const loadEntries = async (client) => {
  const all = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from("entries")
      .select("*")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < PAGE) return all;
  }
};

export const CloudStore = {
  kind: "cloud",
  async loadAll() {
    const client = getClient();
    const [en, de, ac, em, se] = await Promise.all([
      loadEntries(client),
      client.from("debts").select("*"),
      client.from("accounts").select("*"),
      client.from("emis").select("*"),
      client.from("app_settings").select("data").maybeSingle(),
    ]);
    if (de.error) throw de.error;
    if (ac.error) throw ac.error;
    if (em.error) throw em.error;
    if (se.error) throw se.error;
    return {
      entries: en,
      debts: de.data || [],
      accounts: ac.data || [],
      emis: em.data || [],
      settings: (se.data && se.data.data) || defaultSettings(),
    };
  },
  async addEntry(state, e) {
    const { error } = await getClient().from("entries").insert(stripEntry(e));
    if (error) throw error;
  },
  async addEntries(state, es) {
    const { error } = await getClient().from("entries").insert(es.map(stripEntry));
    if (error) throw error;
  },
  async updateEntry(state, e) {
    const { error } = await getClient().from("entries").update(stripEntry(e)).eq("id", e.id);
    if (error) throw error;
  },
  async addDebt(state, d) {
    const { error } = await getClient().from("debts").insert(stripDebt(d));
    if (error) throw error;
  },
  async updateDebt(state, d) {
    const { error } = await getClient().from("debts").update(stripDebt(d)).eq("id", d.id);
    if (error) throw error;
  },
  async deleteDebt(state, id) {
    const { error } = await getClient().from("debts").delete().eq("id", id);
    if (error) throw error;
  },
  async renameBucket(state, from, to) {
    const { error } = await getClient().from("entries").update({ bucket: to }).eq("bucket", from);
    if (error) throw error;
  },
  async addAccount(state, a) {
    const { error } = await getClient().from("accounts").insert(stripAccount(a));
    if (error) throw error;
  },
  async updateAccount(state, a) {
    const { error } = await getClient().from("accounts").update(stripAccount(a)).eq("id", a.id);
    if (error) throw error;
  },
  async deleteAccount(state, id) {
    const { error } = await getClient().from("accounts").delete().eq("id", id);
    if (error) throw error;
  },
  async addEmi(state, x) {
    const { error } = await getClient().from("emis").insert(stripEmi(x));
    if (error) throw error;
  },
  async updateEmi(state, x) {
    const { error } = await getClient().from("emis").update(stripEmi(x)).eq("id", x.id);
    if (error) throw error;
  },
  async deleteEmi(state, id) {
    const { error } = await getClient().from("emis").delete().eq("id", id);
    if (error) throw error;
  },
  async saveSettings(state) {
    const { error } = await getClient().from("app_settings").upsert({ data: state.settings });
    if (error) throw error;
  },
  async replaceAll() {
    throw new Error("Import while synced isn't supported yet — disconnect to local mode, import, then reconnect.");
  },
  async bulkUpload(data) {
    const client = getClient();
    for (const a of data.accounts || []) {
      const { error } = await client.from("accounts").insert(stripAccount(a));
      if (error) throw error;
    }
    for (const x of data.emis || []) {
      const { error } = await client.from("emis").insert(stripEmi(x));
      if (error) throw error;
    }
    for (const d of data.debts || []) {
      const { error } = await client.from("debts").insert(stripDebt(d));
      if (error) throw error;
    }
    for (const e of data.entries || []) {
      const { error } = await client.from("entries").insert(stripEntry(e));
      if (error) throw error;
    }
  },
};
