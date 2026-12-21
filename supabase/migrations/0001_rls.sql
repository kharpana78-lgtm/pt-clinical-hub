-- Row Level Security for the PT Clinical Hub.
--
-- The publishable (anon) key ships in the browser bundle. RLS is the only thing that
-- stops one signed-in user reading another user's library, notes, quiz history or
-- uploaded files. If a table below is missing RLS, the app is wide open to anyone who
-- opens devtools: this file is the security boundary, not the React code.
--
-- Rules followed throughout:
--   * every table has RLS enabled and forced (owner bypass is not available to the API)
--   * anon has no table privileges at all
--   * every policy is scoped to `authenticated` and compares owner_id to auth.uid()
--   * INSERT and UPDATE policies carry an explicit WITH CHECK, so a row cannot be
--     re-parented to another user by sending a different owner_id
--   * (select auth.uid()) is used instead of auth.uid() so Postgres caches it per
--     statement instead of calling it per row (Supabase's documented performance form)
--
-- Verified by tests/rls.test.ts, which parses this file and fails if a table loses RLS,
-- a policy loses the uid check, or a policy opens up to anon.

-- ---------------------------------------------------------------- profiles

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  locale text not null default 'en' check (locale in ('en', 'ar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;

-- ---------------------------------------------------------------- collections

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  parent_id uuid references public.collections (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists collections_owner_idx on public.collections (owner_id);

alter table public.collections enable row level security;
alter table public.collections force row level security;

create policy collections_select_own on public.collections
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy collections_insert_own on public.collections
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy collections_update_own on public.collections
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy collections_delete_own on public.collections
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on public.collections from anon;
grant select, insert, update, delete on public.collections to authenticated;

-- ---------------------------------------------------------------- library items

create table if not exists public.library_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  collection_id uuid references public.collections (id) on delete set null,
  kind text not null check (kind in ('note', 'summary', 'flashcards', 'mindmap', 'quiz', 'case')),
  title text not null check (char_length(title) between 1 and 200),
  source_ref text check (char_length(source_ref) <= 2048),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists library_items_owner_idx on public.library_items (owner_id);

alter table public.library_items enable row level security;
alter table public.library_items force row level security;

create policy library_items_select_own on public.library_items
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy library_items_insert_own on public.library_items
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy library_items_update_own on public.library_items
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy library_items_delete_own on public.library_items
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on public.library_items from anon;
grant select, insert, update, delete on public.library_items to authenticated;

-- ---------------------------------------------------------------- notes

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  item_id uuid references public.library_items (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body_html text not null default '' check (char_length(body_html) <= 200000),
  body_text text check (char_length(body_text) <= 200000),
  tags text[] not null default '{}' check (cardinality(tags) <= 25),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notes_owner_idx on public.notes (owner_id);

alter table public.notes enable row level security;
alter table public.notes force row level security;

create policy notes_select_own on public.notes
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy notes_insert_own on public.notes
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy notes_update_own on public.notes
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy notes_delete_own on public.notes
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on public.notes from anon;
grant select, insert, update, delete on public.notes to authenticated;

-- ---------------------------------------------------------------- quiz attempts

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  item_id uuid references public.library_items (id) on delete set null,
  score numeric(5, 2) check (score >= 0 and score <= 100),
  answers jsonb not null default '{}'::jsonb check (pg_column_size(answers) <= 100000),
  created_at timestamptz not null default now()
);

create index if not exists quiz_attempts_owner_idx on public.quiz_attempts (owner_id);

alter table public.quiz_attempts enable row level security;
alter table public.quiz_attempts force row level security;

create policy quiz_attempts_select_own on public.quiz_attempts
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy quiz_attempts_insert_own on public.quiz_attempts
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy quiz_attempts_delete_own on public.quiz_attempts
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on public.quiz_attempts from anon;
grant select, insert, delete on public.quiz_attempts to authenticated;

-- ---------------------------------------------------------------- case sessions

create table if not exists public.case_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  case_id text not null check (char_length(case_id) <= 120),
  state jsonb not null default '{}'::jsonb check (pg_column_size(state) <= 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists case_sessions_owner_idx on public.case_sessions (owner_id);

alter table public.case_sessions enable row level security;
alter table public.case_sessions force row level security;

create policy case_sessions_select_own on public.case_sessions
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy case_sessions_insert_own on public.case_sessions
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy case_sessions_update_own on public.case_sessions
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy case_sessions_delete_own on public.case_sessions
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on public.case_sessions from anon;
grant select, insert, update, delete on public.case_sessions to authenticated;

-- ---------------------------------------------------------------- storage

-- Private bucket. Object keys are "<auth.uid()>/<uuid>/<filename>" (see src/security/paths.ts),
-- and the policy re-derives the owner from the first path segment: a user can only read or
-- write inside their own folder, whatever key the client asks for.
insert into storage.buckets (id, name, public)
values ('hub-uploads', 'hub-uploads', false)
on conflict (id) do nothing;

create policy hub_uploads_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'hub-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy hub_uploads_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'hub-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy hub_uploads_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'hub-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'hub-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy hub_uploads_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'hub-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------- updated_at

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'collections', 'library_items', 'notes', 'case_sessions']
  loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format(
      'create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()',
      t, t
    );
  end loop;
end $$;
