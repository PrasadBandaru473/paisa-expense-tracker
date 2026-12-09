# Paisa — Setup Guide (React version)

The app is a React project. The **`dist/` folder is the ready-to-use built app** — you don't need to install anything to deploy it.

## Folder map

- `dist/` — the built app, ready to put online (this is what you deploy)
- `src/` — the source code (React components, logic, tests)
- `schema.sql` — database setup for sync
- `package.json`, `vite.config.js` — project config

## Step 1 — Put the app online (free, 5 min)

1. Go to **https://app.netlify.com/drop** (create a free account if asked)
2. Drag **just the `dist` folder** onto the page
3. Netlify gives you a URL like `https://something.netlify.app` — **bookmark it on laptop AND phone**
4. On your phone, open the URL → browser menu → **"Add to Home Screen"** — it opens like an app

The app works in **local mode** immediately (data saved in that browser only). For phone+laptop sync, continue below.

## Step 2 — Create the free database (Supabase, 5 min)

1. Go to **https://supabase.com** → sign up free → **New project** (any name/region; save the DB password somewhere)
2. Wait ~2 min for it to be created
3. Sidebar → **SQL Editor** → **New query** → paste the contents of `schema.sql` (or use the "Copy SQL" button in the app's Settings) → **Run** → "Success"
4. Sidebar → **Authentication → Sign In / Up** → ensure **Email** provider is enabled
5. Sign-in uses a **magic link** (no password): sidebar → **Authentication → URL Configuration** →
   - **Site URL**: your app's URL (e.g. `https://yourapp.netlify.app`)
   - **Redirect URLs**: add the same URL
6. Sidebar → **Project Settings → API Keys** — copy the **Project URL** (`https://xxxx.supabase.co`) and the **anon / publishable** key

## Step 3 — Put your keys in the app (2 min, once — for ALL devices)

1. Open `dist/config.json` in any text editor and fill in the two values:
   ```json
   { "url": "https://xxxx.supabase.co", "key": "eyJ…your anon key…" }
   ```
   (Also fill `public/config.json` the same way so future rebuilds keep it.)
2. Re-drag `dist/` to Netlify Drop
3. Now on ANY device: open the app URL → enter your email → open the email on that same device and tap the sign-in link → done. Nothing to paste on devices, no passwords.
4. If you already entered data in local mode, the app offers to upload it on first sign-in — say yes

The badge at the top shows **Synced** when it's working.

## First entries (app starts at ₹0)

1. ➕ Add → **+ Credit** → *Opening balance* → the money you hold right now
2. ➕ Add → **+ Credit** → *Salary* → when salary lands
3. Home → *Debts & settlements* → **+ Add debt / chit** for each thing you owe
4. Expenses as they happen — pick the bucket, add a note

## Backups

- Data lives in Supabase's cloud — losing a device loses nothing
- **Settings → Export full backup (JSON)** monthly; keep it in Google Drive. Restores everything via Import
- CSV export opens in Excel/Sheets

## For development (changing the app)

Requires Node.js (https://nodejs.org, LTS). In this folder:

```
npm install     # once
npm run dev     # live-reload dev server at localhost:5173
npm test        # run the money-logic unit tests
npm run build   # regenerate dist/ for deployment
```

After `npm run build`, re-drag `dist/` to Netlify Drop (or connect the folder to a GitHub repo + Netlify/Vercel for automatic deploys).

## Safety notes

- The anon key is safe inside the app — row-level security means only your account can read your rows
- Never share the Supabase **service_role** key or DB password
- Supabase pauses free projects after ~1 week of no use — open the app weekly, or click Restore in the Supabase dashboard

## Troubleshooting

- **"Cloud connect failed… Did you run the SQL schema?"** → redo Step 2.3
- **Sign-up says check your email** → confirm via the link, or disable "Confirm email" (Step 2.4)
- **Blank page after deploy** → make sure you dragged the `dist` folder itself, not the whole project
