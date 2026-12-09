-- Paisa expense tracker — run this once in Supabase > SQL Editor
create table if not exists entries (
  id uuid primary key,
  user_id uuid not null default auth.uid(),
  date date not null,
  amount numeric not null,
  type text not null,
  credit_source text,
  bucket text,
  sub_tag text,
  note text,
  debt_id uuid,
  parent_id uuid,
  split_state text,
  status text not null default 'active',
  edits jsonb,
  created_at timestamptz default now()
);
-- safe to re-run: adds newer columns to existing databases
alter table entries add column if not exists edits jsonb;
alter table entries add column if not exists parent_id uuid;
alter table entries add column if not exists split_state text;
create table if not exists debts (
  id uuid primary key,
  user_id uuid not null default auth.uid(),
  name text not null,
  total_owed numeric not null,
  created_at timestamptz default now(),
  closed_at timestamptz
);
create table if not exists accounts (
  id uuid primary key,
  user_id uuid not null default auth.uid(),
  name text not null,
  kind text not null default 'credit_card',
  credit_limit numeric,
  bill_day int,
  created_at timestamptz default now(),
  closed_at timestamptz
);
alter table accounts enable row level security;
drop policy if exists "own accounts" on accounts;
create policy "own accounts" on accounts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter table entries add column if not exists account_id uuid;
alter table accounts add column if not exists statement_day int;
create table if not exists emis (
  id uuid primary key,
  user_id uuid not null default auth.uid(),
  name text not null,
  total numeric not null,
  monthly numeric not null,
  due_day int,
  bucket text,
  account_id uuid,
  created_at timestamptz default now(),
  closed_at timestamptz
);
alter table emis enable row level security;
drop policy if exists "own emis" on emis;
create policy "own emis" on emis for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter table entries add column if not exists emi_id uuid;
alter table entries add column if not exists owed_by text;
alter table debts add column if not exists owed_to text;
create table if not exists app_settings (
  user_id uuid primary key default auth.uid(),
  data jsonb not null
);
alter table entries enable row level security;
alter table debts enable row level security;
alter table app_settings enable row level security;
drop policy if exists "own entries" on entries;
create policy "own entries" on entries for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own debts" on debts;
create policy "own debts" on debts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own settings" on app_settings;
create policy "own settings" on app_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
