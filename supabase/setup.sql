-- PT Clinical Hub - cloud sync schema.
-- Paste this whole file into Supabase -> SQL Editor -> New query -> Run.
-- Safe to run more than once.
--
-- There is no login. Each device proves it owns its rows with a sync code:
-- a random secret the app generates on the first device and the student copies
-- to the others. Only the SHA-256 hash of that code is ever sent, in the
-- x-sync-key header, and the policy below compares it with the row's sync_key.
-- Without the code a row cannot be read, written or even listed.

create table if not exists public.hub_sync (
  id text primary key,
  sync_key text not null,
  kind text not null check (kind in ('folders', 'saved', 'notes', 'kv')),
  deleted boolean not null default false,
  payload jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists hub_sync_key_idx on public.hub_sync (sync_key);

alter table public.hub_sync enable row level security;
alter table public.hub_sync force row level security;

-- The publishable key ships in the browser, so anon is the role the app uses.
revoke all on public.hub_sync from anon, authenticated;
grant select, insert, update, delete on public.hub_sync to anon;

drop policy if exists hub_sync_owner on public.hub_sync;

create policy hub_sync_owner on public.hub_sync
  for all
  to anon
  using (
    sync_key = coalesce(
      current_setting('request.headers', true)::json ->> 'x-sync-key',
      ''
    )
  )
  with check (
    sync_key = coalesce(
      current_setting('request.headers', true)::json ->> 'x-sync-key',
      ''
    )
  );

-- Verify: with no header, an anon select must return zero rows.
--   curl "$SUPABASE_URL/rest/v1/hub_sync?select=id" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
