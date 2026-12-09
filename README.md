# Paisa — expense tracker

A personal money tracker that runs in the browser and installs to a phone home screen (PWA).
React + Vite, with optional sync across devices through a free Supabase project.

It tracks credits, expenses by bucket, debts, money lent out, card and pay-later dues, EMIs and
savings goals, with search, monthly reports and a year heatmap. `ROADMAP.md` lists the features.

**Live demo:** https://prasadbandaru473.github.io/paisa-expense-tracker/ (local mode: it opens
with sample data, and what you enter stays in your browser).

## Screenshots

Taken in local mode with sample data.

<p>
  <img src="docs/screenshots/home.png" alt="Home: balance, income, expense and alerts" width="200">
  <img src="docs/screenshots/history.png" alt="History: transactions by day" width="200">
  <img src="docs/screenshots/category.png" alt="Insights: spending by category" width="200">
  <img src="docs/screenshots/year.png" alt="Insights: year spending heatmap" width="200">
</p>

## Run locally

Requires Node.js 22.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests for the money logic
npm run build    # production build in dist/
```

With no configuration the app runs in local mode: data stays in that browser only.

## Sync (Supabase)

1. Create a Supabase project and run `schema.sql` in its SQL Editor.
2. Copy `public/config.example.json` to `public/config.json` and fill in the project URL and the
   publishable (anon) key. `public/config.json` is git-ignored.
3. Restart `npm run dev` and sign in with the email magic link.

`SETUP.md` has the full walkthrough, including the Supabase auth settings.

Every table has row-level security, so each signed-in user reads and writes only their own rows.
Never put the Supabase `service_role` key or the database password in this app.

## Deploy (Netlify)

`netlify.toml` builds the app and writes `public/config.json` from two environment variables.
Set them in Netlify under Site configuration → Environment variables:

| Variable | Value |
|---|---|
| `SUPABASE_URL` | `https://xxxx.supabase.co` |
| `SUPABASE_KEY` | the publishable (anon) key |

Without them the deployed app still loads, in local mode.

## Layout

- `src/lib/` — money logic, parsing, Supabase store, and their tests
- `src/views/`, `src/components/` — screens and UI
- `public/` — PWA manifest, service worker, icons
- `tests/ui/` — browser smoke tests
- `schema.sql` — database tables and row-level security policies
