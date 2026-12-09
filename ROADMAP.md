# Paisa — Feature Roadmap

Agreed scope, ordered by risk. Hard rule for every wave: **the current app must keep working.**

## Safety rules (every wave)
1. DB changes are additive only (`create table if not exists`, `add column if not exists`). Existing rows are never reinterpreted.
2. Core money math (`balance`, `statEntries`, spend aggregations in `src/lib/logic.js`) is frozen. New features read via NEW pure functions.
3. New screens are lazy-loaded chunks — the main flow's code path doesn't change.
4. Ship gate: all unit tests (`npm test`) + UI suites in `tests/ui/` pass, plus new tests for the feature.
5. Risky infra (realtime, offline) ships behind Settings kill-switches.
6. Export a JSON backup before running any migration.

## Wave 1 — read-only, zero risk (no schema, no math)
- [x] **Global search + result analytics** — lazy search screen across all months; header shows total/count/average, per-month mini chart, category split of matches.
- [x] **Year heatmap** — 12 mini calendar grids colored by daily spend (reuses `spendByDate`).
- [x] **Anomaly callouts** — new pure fn comparing recent vs trailing averages ("food 2.4× usual").
- [x] **Month report card** — composed summary screen: totals, top categories, best/worst days, day notes.
- [x] **Backup nudge** — `settings.lastBackupAt` stamped on export; Home banner after 30 days.
- [x] **Recurring auto-detect** — same note + similar amount in consecutive months → suggest adding to recurring templates (existing mechanism).

## Wave 2 — money features, additive schema
- [x] **Savings goals** — stored in settings JSON (no migration). Goal = {name, target, by_date, source: bucket|tag}. Progress + required-per-month pace. GoalsCard on Home.
- [x] **Net worth view** — pure replay fn: month-end (cash + to-collect − dues − debts) series; line chart in Insights. Read-only.
- [x] **EMIs + Dues page** — `emis` table {id, name, total, monthly, due_day, account_id?, start_month, closed_at} + `entries.emi_id` column. Installment payment = normal expense linked via emi_id (counts as spending — no math change). Due banners like card bills. **Dues page**: all obligations for a month (card bills, pay-later, EMIs) with paid/unpaid + installment progress.

## Wave 3 — infra, highest care, behind toggles
- [x] **Live multi-device sync** — Supabase realtime on entries/debts/accounts/app_settings. On remote change: debounced full refetch → setData (never merges; re-reads truth). Pauses while an optimistic write is in flight. Settings toggle. Needs: `alter publication supabase_realtime add table ...`.
- [x] **PWA + offline** — manifest + service worker (app shell precache). Offline writes → localStorage outbox, "pending sync" banner, replay on reconnect. Touches the mutate path → ships last, heaviest tests, Settings toggle.

## Status log
- Waves defined 2026-07-09.
- Wave 1 shipped 2026-07-09 (52 unit tests + smoke-wave1.cjs green).
- Wave 2 shipped 2026-07-09 (55 unit tests + smoke-wave2.cjs green). Migration: emis table + entries.emi_id.
- Wave 3 shipped 2026-07-09 (56 unit tests, all UI suites green). Realtime needs one-time SQL:
  `alter publication supabase_realtime add table entries, debts, accounts, emis, app_settings;`
  Both features have Settings kill-switches (Live sync / Offline mode). Offline limitation: hard deletes
  (debts/accounts/EMIs) are blocked while offline; transaction deletes (bin) queue fine.
- Obsidian Titanium redesign shipped 2026-07-10 (56 unit tests + 4 UI suites green). Dark-only
  glass-on-ink system per Stitch mockups: Geist + JetBrains Mono (self-hosted, offline-safe),
  #131313/#1c1b1b/#3a3939 neutrals, titanium-white primary, muted chart palette, floating capsule
  nav (icon-only, aria-labeled), 12px rounded donut rings, mono utility labels, redesigned
  Home/History/Add layouts. Light mode + theme toggle removed by decision. QuickActions grid
  dropped (Add tabs cover Multiple/Paste). SW cache bumped to paisa-v2; new obsidian PWA icons.
