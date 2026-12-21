-- Cloud tables for the PT Clinical Hub client.
-- Run once per project in the Supabase SQL editor. Safe to re-run.

create table if not exists public.hub_records (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('library', 'flashcards', 'quiz', 'search')),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.hub_notes (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '',
  body text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists hub_records_user_kind_idx on public.hub_records (user_id, kind, updated_at desc);
create index if not exists hub_notes_user_idx on public.hub_notes (user_id, updated_at desc);

alter table public.hub_records enable row level security;
alter table public.hub_notes enable row level security;

drop policy if exists hub_records_owner on public.hub_records;
create policy hub_records_owner on public.hub_records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists hub_notes_owner on public.hub_notes;
create policy hub_notes_owner on public.hub_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
