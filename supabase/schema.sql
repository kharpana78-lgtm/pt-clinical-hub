-- ============================================================================
--  PT Clinical Hub: Supabase schema
--  Personal physical-therapy clinical hub: regional library, notes, summaries,
--  flashcards, quizzes, clinical cases, search history.
--
--  Target: Supabase (PostgreSQL 15/16) with Supabase Auth.
--  Run:    Supabase dashboard -> SQL Editor -> paste this whole file -> Run.
--          Or: supabase db push  /  psql "$DATABASE_URL" -f supabase/schema.sql
--
--  The script is idempotent: it is safe to run more than once.
--  Every table is owned by the signed-in user; Row Level Security is on for all
--  of them, so the public anon key can only ever reach the caller's own rows.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Shared helpers
-- ---------------------------------------------------------------------------

-- Bump updated_at on every UPDATE. One trigger function, attached per table.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'Trigger helper: stamps updated_at = now() on UPDATE.';

-- ---------------------------------------------------------------------------
-- 1. profiles: one row per auth user (app settings + display name)
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  display_name      text,
  locale            text not null default 'en'
                      check (locale in ('en', 'ar')),
  summary_mode      text not null default 'quick'
                      check (summary_mode in ('quick', 'pico', 'critical', 'detailed')),
  explanation_level text not null default 'academic'
                      check (explanation_level in ('simple', 'academic', 'clinical')),
  terms_locked      boolean not null default true,   -- keep medical terms in English when UI is Arabic
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.profiles is
  'One row per auth user: display name and the hub''s UI preferences (locale, summary mode, explanation level, medical-term locking).';
comment on column public.profiles.terms_locked is
  'When true, the UI keeps medical/Latin/Greek terms in English even in Arabic mode.';

-- ---------------------------------------------------------------------------
-- 2. regions: the clinical regions that group everything (Shoulder, Lumbar...)
-- ---------------------------------------------------------------------------

create table if not exists public.regions (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug        text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en     text not null check (length(btrim(name_en)) > 0),
  name_ar     text not null check (length(btrim(name_ar)) > 0),
  body_system text not null default 'msk'
                check (body_system in ('msk', 'neuro', 'cardiopulm', 'other')),
  sort_order  integer not null default 100,
  is_archived boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint regions_owner_slug_key unique (owner_id, slug)
);

comment on table public.regions is
  'Clinical regions (Shoulder, Lumbar Spine, ...). Each new user is seeded with the standard set by handle_new_user(); users may add, rename or archive their own.';

-- ---------------------------------------------------------------------------
-- 3. library_items: the personal library (research, books, lectures, 3D, ...)
-- ---------------------------------------------------------------------------

create table if not exists public.library_items (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  region_id   uuid references public.regions (id) on delete set null,
  folder      text not null default 'Unsorted',
  title       text not null check (length(btrim(title)) > 0),
  source      text not null default 'manual'
                check (source in ('pubmed', 'europepmc', 'pedro', 'scholar', 'openlibrary', 'upload', 'web', 'manual')),
  url         text check (url is null or url ~* '^https?://'),
  type        text not null default 'research'
                check (type in ('research', 'review', 'guideline', 'book', 'lecture', 'pdf', 'video', 'web', 'anatomy3d', 'case', 'other')),
  tags        text[] not null default '{}',
  authors     text[] not null default '{}',
  year        integer check (year is null or (year between 1800 and 2200)),
  external_id text,                    -- PMID / DOI / ISBN: used for de-duplication
  citation    text,                    -- formatted citation shown in the reader
  blurb       text,                    -- one-line "why I saved this"
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint library_items_owner_external_key unique (owner_id, external_id)
);

comment on table public.library_items is
  'Personal library entries. folder is the user-visible grouping; region_id links an item to a clinical region; external_id (PMID/DOI/ISBN) de-duplicates saves from the search panel.';

-- ---------------------------------------------------------------------------
-- 4. notes: rich-text notes attached to a library item
-- ---------------------------------------------------------------------------

create table if not exists public.notes (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id      uuid references public.library_items (id) on delete cascade,
  title        text not null default 'Untitled note',
  content_md   text not null default '',        -- canonical plain-text/Markdown form
  content_json jsonb,                            -- optional block-editor document (Notion-like)
  tags         text[] not null default '{}',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.notes is
  'Notes linked to a library item (item_id may be null for a free-standing note). content_md is the canonical text; content_json holds the editor document when the note was written in the block editor.';

-- ---------------------------------------------------------------------------
-- 5. summaries: generated summaries of an item, one row per mode
-- ---------------------------------------------------------------------------

create table if not exists public.summaries (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    uuid not null references public.library_items (id) on delete cascade,
  mode       text not null check (mode in ('quick', 'pico', 'critical', 'detailed')),
  language   text not null default 'en' check (language in ('en', 'ar', 'mixed')),
  body       text not null check (length(btrim(body)) > 0),
  citations  jsonb not null default '[]'::jsonb,   -- [{label, url, page}]
  model      text,                                  -- which assistant produced it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.summaries is
  'Generated summaries for a library item. mode is the user-chosen summary style; older rows are kept as history, so the app reads the newest row per (item_id, mode, language).';

-- ---------------------------------------------------------------------------
-- 6. flashcards: spaced-repetition cards
-- ---------------------------------------------------------------------------

create table if not exists public.flashcards (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id          uuid references public.library_items (id) on delete cascade,
  note_id          uuid references public.notes (id) on delete cascade,
  front            text not null check (length(btrim(front)) > 0),
  back             text not null check (length(btrim(back)) > 0),
  hint             text,
  tags             text[] not null default '{}',
  box              smallint not null default 1 check (box between 1 and 5),   -- Leitner box
  ease             numeric(4, 2) not null default 2.50 check (ease between 1.30 and 5.00),
  interval_days    integer not null default 0 check (interval_days >= 0),
  review_count     integer not null default 0 check (review_count >= 0),
  lapses           integer not null default 0 check (lapses >= 0),
  due_at           timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table public.flashcards is
  'Flashcards with a small Leitner/SM-2 hybrid scheduler (box, ease, interval_days, due_at). A card may hang off an item, a note, or neither.';

-- ---------------------------------------------------------------------------
-- 7. quiz_attempts: every quiz run, with the weak topics it exposed
-- ---------------------------------------------------------------------------

create table if not exists public.quiz_attempts (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id          uuid references public.library_items (id) on delete set null,
  region_id        uuid references public.regions (id) on delete set null,
  quiz_title       text,
  score            numeric(5, 2) not null default 0 check (score >= 0),
  max_score        numeric(5, 2) not null default 100 check (max_score > 0),
  weak_topics      text[] not null default '{}',
  answers          jsonb not null default '[]'::jsonb,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  taken_at         timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  constraint quiz_attempts_score_within_max check (score <= max_score)
);

comment on table public.quiz_attempts is
  'One row per quiz run. score is in the same unit as max_score (the app uses percentages: max_score = 100). weak_topics drives the "reschedule weak topics" review queue.';

-- ---------------------------------------------------------------------------
-- 8. cases: interactive multi-step clinical case scenarios
-- ---------------------------------------------------------------------------

create table if not exists public.cases (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  region_id  uuid references public.regions (id) on delete set null,
  item_id    uuid references public.library_items (id) on delete set null,
  title      text not null check (length(btrim(title)) > 0),
  difficulty text not null default 'intermediate'
               check (difficulty in ('beginner', 'intermediate', 'advanced')),
  scenario   text not null default '',
  steps      jsonb not null default '[]'::jsonb,
  tags       text[] not null default '{}',
  source     text not null default 'manual'
               check (source in ('manual', 'generated', 'lecture', 'paper')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cases_steps_is_array check (jsonb_typeof(steps) = 'array')
);

comment on table public.cases is
  'Multi-step clinical cases. steps is a JSON array, one object per step:
   { "id": "s1",
     "kind": "history" | "exam" | "special_test" | "imaging" | "ddx" | "plan",
     "prompt": "text shown to the student",
     "options": [{"id":"a","text":"..."}],        -- omit for free-text steps
     "answer": "a" | "free text",
     "rationale": "why, with the evidence",
     "refs": [{"label":"...","url":"..."}] }';

-- ---------------------------------------------------------------------------
-- 9. case_attempts: a run through a case
-- ---------------------------------------------------------------------------

create table if not exists public.case_attempts (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  case_id          uuid not null references public.cases (id) on delete cascade,
  score            numeric(5, 2) not null default 0 check (score >= 0),
  max_score        numeric(5, 2) not null default 100 check (max_score > 0),
  completed        boolean not null default false,
  step_results     jsonb not null default '[]'::jsonb,  -- [{step_id, answer, correct, feedback}]
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  started_at       timestamptz not null default now(),
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  constraint case_attempts_score_within_max check (score <= max_score)
);

comment on table public.case_attempts is
  'One row per attempt at a case. step_results keeps per-step answers so the app can replay feedback; completed_at is set when the last step is answered.';

-- ---------------------------------------------------------------------------
-- 10. search_history: what was searched, so the dashboard can resurface it
-- ---------------------------------------------------------------------------

create table if not exists public.search_history (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  query        text not null check (length(btrim(query)) > 0),
  sources      text[] not null default '{}',      -- e.g. {pubmed, europepmc, pedro}
  filters      jsonb not null default '{}'::jsonb, -- region, type, year range...
  result_count integer check (result_count is null or result_count >= 0),
  created_at   timestamptz not null default now()
);

comment on table public.search_history is
  'Recent searches for the dashboard. Append-only; the app prunes anything older than its retention window (see prune_search_history below).';

-- ---------------------------------------------------------------------------
-- 11. Indexes
--    Every query the app makes is filtered by owner_id first, so owner_id
--    leads each composite index.
-- ---------------------------------------------------------------------------

create index if not exists idx_library_items_owner_updated
  on public.library_items (owner_id, updated_at desc);
create index if not exists idx_library_items_owner_region
  on public.library_items (owner_id, region_id, updated_at desc);
create index if not exists idx_library_items_owner_folder
  on public.library_items (owner_id, folder, title);
create index if not exists idx_library_items_owner_type
  on public.library_items (owner_id, type, updated_at desc);
create index if not exists idx_library_items_tags
  on public.library_items using gin (tags);
create index if not exists idx_library_items_search
  on public.library_items using gin (
    to_tsvector('simple',
      coalesce(title, '') || ' ' || coalesce(folder, '') || ' ' ||
      coalesce(blurb, '') || ' ' || coalesce(citation, ''))
  );

create index if not exists idx_notes_owner_updated
  on public.notes (owner_id, updated_at desc);
create index if not exists idx_notes_owner_item
  on public.notes (owner_id, item_id, updated_at desc);
create index if not exists idx_notes_search
  on public.notes using gin (to_tsvector('simple', coalesce(title, '') || ' ' || content_md));

create index if not exists idx_summaries_owner_item
  on public.summaries (owner_id, item_id, mode, created_at desc);

create index if not exists idx_flashcards_owner_due
  on public.flashcards (owner_id, due_at);
create index if not exists idx_flashcards_owner_item
  on public.flashcards (owner_id, item_id);
create index if not exists idx_flashcards_tags
  on public.flashcards using gin (tags);

create index if not exists idx_quiz_attempts_owner_taken
  on public.quiz_attempts (owner_id, taken_at desc);
create index if not exists idx_quiz_attempts_owner_item
  on public.quiz_attempts (owner_id, item_id, taken_at desc);
create index if not exists idx_quiz_attempts_weak_topics
  on public.quiz_attempts using gin (weak_topics);

create index if not exists idx_cases_owner_updated
  on public.cases (owner_id, updated_at desc);
create index if not exists idx_cases_owner_region
  on public.cases (owner_id, region_id);
create index if not exists idx_cases_tags
  on public.cases using gin (tags);

create index if not exists idx_case_attempts_owner_started
  on public.case_attempts (owner_id, started_at desc);
create index if not exists idx_case_attempts_case
  on public.case_attempts (case_id, started_at desc);

create index if not exists idx_search_history_owner_created
  on public.search_history (owner_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 12. updated_at triggers
-- ---------------------------------------------------------------------------

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_regions_updated_at on public.regions;
create trigger trg_regions_updated_at
  before update on public.regions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_library_items_updated_at on public.library_items;
create trigger trg_library_items_updated_at
  before update on public.library_items
  for each row execute function public.set_updated_at();

drop trigger if exists trg_notes_updated_at on public.notes;
create trigger trg_notes_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

drop trigger if exists trg_summaries_updated_at on public.summaries;
create trigger trg_summaries_updated_at
  before update on public.summaries
  for each row execute function public.set_updated_at();

drop trigger if exists trg_flashcards_updated_at on public.flashcards;
create trigger trg_flashcards_updated_at
  before update on public.flashcards
  for each row execute function public.set_updated_at();

drop trigger if exists trg_cases_updated_at on public.cases;
create trigger trg_cases_updated_at
  before update on public.cases
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 13. New-user bootstrap: profile row + the standard clinical regions
-- ---------------------------------------------------------------------------

create or replace function public.seed_default_regions(p_owner uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.regions (owner_id, slug, name_en, name_ar, body_system, sort_order)
  values
    (p_owner, 'shoulder',      'Shoulder',            'الكتف',                'msk',  10),
    (p_owner, 'elbow',         'Elbow',               'المرفق',               'msk',  20),
    (p_owner, 'wrist-hand',    'Wrist & Hand',        'الرسغ واليد',          'msk',  30),
    (p_owner, 'cervical-spine','Cervical Spine',      'الفقرات العنقية',      'msk',  40),
    (p_owner, 'thoracic-spine','Thoracic Spine',      'الفقرات الصدرية',      'msk',  50),
    (p_owner, 'lumbar-spine',  'Lumbar Spine',        'الفقرات القطنية',      'msk',  60),
    (p_owner, 'pelvis-sij',    'Pelvis & SIJ',        'الحوض والمفصل العجزي الحرقفي', 'msk', 70),
    (p_owner, 'hip',           'Hip',                 'الورك',                'msk',  80),
    (p_owner, 'knee',          'Knee',                'الركبة',               'msk',  90),
    (p_owner, 'ankle-foot',    'Ankle & Foot',        'الكاحل والقدم',        'msk', 100),
    (p_owner, 'tmj',           'Temporomandibular',   'المفصل الصدغي الفكي',  'msk', 110),
    (p_owner, 'neurology',     'Neurology',           'الأعصاب',              'neuro', 120)
  on conflict (owner_id, slug) do nothing;
$$;

comment on function public.seed_default_regions(uuid) is
  'Seeds the standard clinical regions for a new user. Idempotent (on conflict do nothing).';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(
      coalesce(
        new.raw_user_meta_data ->> 'full_name',
        new.raw_user_meta_data ->> 'name',
        split_part(coalesce(new.email, ''), '@', 1)
      ),
      ''
    )
  )
  on conflict (id) do nothing;

  perform public.seed_default_regions(new.id);
  return new;
end;
$$;

comment on function public.handle_new_user() is
  'AFTER INSERT on auth.users: creates the profile row and seeds the standard clinical regions. Runs as definer because auth.users is owned by Supabase Auth.';

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill for accounts that signed up before this schema existed.
insert into public.profiles (id, display_name)
select u.id,
       nullif(coalesce(u.raw_user_meta_data ->> 'full_name',
                       u.raw_user_meta_data ->> 'name',
                       split_part(coalesce(u.email, ''), '@', 1)), '')
from auth.users u
on conflict (id) do nothing;

select public.seed_default_regions(u.id) from auth.users u;

-- ---------------------------------------------------------------------------
-- 14. Housekeeping: keep search_history from growing without bound
-- ---------------------------------------------------------------------------

create or replace function public.prune_search_history(p_owner uuid, p_keep integer default 200)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if p_keep < 1 then
    raise exception 'p_keep must be >= 1';
  end if;

  with doomed as (
    select id
    from public.search_history
    where owner_id = p_owner
    order by created_at desc
    offset p_keep
  )
  delete from public.search_history s
  using doomed d
  where s.id = d.id;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

comment on function public.prune_search_history(uuid, integer) is
  'Deletes all but the newest p_keep search_history rows for the caller. Runs as invoker, so RLS still applies. Call it after inserting a search, or from a cron job.';

-- ---------------------------------------------------------------------------
-- 15. Row Level Security
--     Enabled on every table. Policies are written for the `authenticated`
--     role only: the anon role has no access at all, and the service_role key
--     (server-side only) bypasses RLS by design.
-- ---------------------------------------------------------------------------

alter table public.profiles        enable row level security;
alter table public.regions         enable row level security;
alter table public.library_items   enable row level security;
alter table public.notes           enable row level security;
alter table public.summaries       enable row level security;
alter table public.flashcards      enable row level security;
alter table public.quiz_attempts   enable row level security;
alter table public.cases           enable row level security;
alter table public.case_attempts   enable row level security;
alter table public.search_history  enable row level security;

-- profiles: the row id IS the user id.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- regions
drop policy if exists regions_select_own on public.regions;
create policy regions_select_own on public.regions
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists regions_insert_own on public.regions;
create policy regions_insert_own on public.regions
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists regions_update_own on public.regions;
create policy regions_update_own on public.regions
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists regions_delete_own on public.regions;
create policy regions_delete_own on public.regions
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- library_items
drop policy if exists library_items_select_own on public.library_items;
create policy library_items_select_own on public.library_items
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists library_items_insert_own on public.library_items;
create policy library_items_insert_own on public.library_items
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists library_items_update_own on public.library_items;
create policy library_items_update_own on public.library_items
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists library_items_delete_own on public.library_items;
create policy library_items_delete_own on public.library_items
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- notes
drop policy if exists notes_select_own on public.notes;
create policy notes_select_own on public.notes
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists notes_insert_own on public.notes;
create policy notes_insert_own on public.notes
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists notes_update_own on public.notes;
create policy notes_update_own on public.notes
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists notes_delete_own on public.notes;
create policy notes_delete_own on public.notes
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- summaries
drop policy if exists summaries_select_own on public.summaries;
create policy summaries_select_own on public.summaries
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists summaries_insert_own on public.summaries;
create policy summaries_insert_own on public.summaries
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists summaries_update_own on public.summaries;
create policy summaries_update_own on public.summaries
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists summaries_delete_own on public.summaries;
create policy summaries_delete_own on public.summaries
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- flashcards
drop policy if exists flashcards_select_own on public.flashcards;
create policy flashcards_select_own on public.flashcards
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists flashcards_insert_own on public.flashcards;
create policy flashcards_insert_own on public.flashcards
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists flashcards_update_own on public.flashcards;
create policy flashcards_update_own on public.flashcards
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists flashcards_delete_own on public.flashcards;
create policy flashcards_delete_own on public.flashcards
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- quiz_attempts
drop policy if exists quiz_attempts_select_own on public.quiz_attempts;
create policy quiz_attempts_select_own on public.quiz_attempts
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists quiz_attempts_insert_own on public.quiz_attempts;
create policy quiz_attempts_insert_own on public.quiz_attempts
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists quiz_attempts_update_own on public.quiz_attempts;
create policy quiz_attempts_update_own on public.quiz_attempts
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists quiz_attempts_delete_own on public.quiz_attempts;
create policy quiz_attempts_delete_own on public.quiz_attempts
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- cases
drop policy if exists cases_select_own on public.cases;
create policy cases_select_own on public.cases
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists cases_insert_own on public.cases;
create policy cases_insert_own on public.cases
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists cases_update_own on public.cases;
create policy cases_update_own on public.cases
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists cases_delete_own on public.cases;
create policy cases_delete_own on public.cases
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- case_attempts
drop policy if exists case_attempts_select_own on public.case_attempts;
create policy case_attempts_select_own on public.case_attempts
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists case_attempts_insert_own on public.case_attempts;
create policy case_attempts_insert_own on public.case_attempts
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists case_attempts_update_own on public.case_attempts;
create policy case_attempts_update_own on public.case_attempts
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists case_attempts_delete_own on public.case_attempts;
create policy case_attempts_delete_own on public.case_attempts
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- search_history
drop policy if exists search_history_select_own on public.search_history;
create policy search_history_select_own on public.search_history
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists search_history_insert_own on public.search_history;
create policy search_history_insert_own on public.search_history
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists search_history_delete_own on public.search_history;
create policy search_history_delete_own on public.search_history
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- ---------------------------------------------------------------------------
-- 16. Privileges
--     Supabase grants broad table privileges to anon/authenticated by default.
--     RLS already stops the anon role (no policies target it), but revoke
--     explicitly so the intent is visible in the schema itself.
-- ---------------------------------------------------------------------------

revoke all on public.profiles       from anon;
revoke all on public.regions        from anon;
revoke all on public.library_items  from anon;
revoke all on public.notes          from anon;
revoke all on public.summaries      from anon;
revoke all on public.flashcards     from anon;
revoke all on public.quiz_attempts  from anon;
revoke all on public.cases          from anon;
revoke all on public.case_attempts  from anon;
revoke all on public.search_history from anon;

grant select, insert, update, delete on public.profiles       to authenticated;
grant select, insert, update, delete on public.regions        to authenticated;
grant select, insert, update, delete on public.library_items  to authenticated;
grant select, insert, update, delete on public.notes          to authenticated;
grant select, insert, update, delete on public.summaries      to authenticated;
grant select, insert, update, delete on public.flashcards     to authenticated;
grant select, insert, update, delete on public.quiz_attempts  to authenticated;
grant select, insert, update, delete on public.cases          to authenticated;
grant select, insert, update, delete on public.case_attempts  to authenticated;
grant select, insert, update, delete on public.search_history to authenticated;

grant execute on function public.prune_search_history(uuid, integer) to authenticated;

-- Trigger helpers run as the table owner. A signed-in client must not be able
-- to call seed_default_regions('<someone else''s uuid>') and write rows into
-- another account, so EXECUTE is revoked from everyone but the owner.
revoke all on function public.seed_default_regions(uuid) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 17. Storage: one private bucket, one folder per user
--     The bucket is private, so nothing is readable by URL. The app asks for a
--     short-lived signed URL instead (src/lib/storage.ts), and the policies
--     below make sure a user can only ever sign their own files.
--     Objects live at: <user-id>/<timestamp>-<filename>
-- ---------------------------------------------------------------------------

-- The storage schema belongs to Supabase Storage. On a bare Postgres it does not
-- exist yet: see supabase/tests/00_prelude.sql for the stand-ins the tests use.
-- Both statements below are wrapped so a permission quirk cannot abort the rest
-- of the script halfway through.
do $$
begin
  insert into storage.buckets (id, name, public)
  values ('hub-files', 'hub-files', false)
  on conflict (id) do update set public = false;
exception
  when insufficient_privilege then
    raise notice 'Could not create the hub-files bucket from SQL. Create it by hand: Storage -> New bucket, name hub-files, Public OFF. The policies below still apply.';
end $$;

do $$
begin
  alter table storage.objects enable row level security;
exception
  when insufficient_privilege then
    raise notice 'storage.objects is already RLS-protected and owned by Supabase Storage; continuing.';
end $$;

drop policy if exists hub_files_select_own on storage.objects;
create policy hub_files_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'hub-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists hub_files_insert_own on storage.objects;
create policy hub_files_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'hub-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists hub_files_update_own on storage.objects;
create policy hub_files_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'hub-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'hub-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists hub_files_delete_own on storage.objects;
create policy hub_files_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'hub-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

comment on policy hub_files_select_own on storage.objects is
  'A user may read only objects under <auth.uid()>/ in the private hub-files bucket. Signed URLs are the only way to serve them.';

-- ---------------------------------------------------------------------------
-- 18. Your data: export everything, delete the account
-- ---------------------------------------------------------------------------

-- export_my_data(): the caller's complete hub as one JSON document.
-- Runs as the invoker, so RLS does the scoping; the where clauses below just
-- make the intent readable.
create or replace function public.export_my_data()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'format', 'pt-clinical-hub/v1',
    'exported_at', now(),
    'user_id', auth.uid(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'regions', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort_order)
                         from public.regions r where r.owner_id = auth.uid()), '[]'::jsonb),
    'library_items', coalesce((select jsonb_agg(to_jsonb(i) order by i.created_at)
                               from public.library_items i where i.owner_id = auth.uid()), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at)
                       from public.notes n where n.owner_id = auth.uid()), '[]'::jsonb),
    'summaries', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at)
                           from public.summaries s where s.owner_id = auth.uid()), '[]'::jsonb),
    'flashcards', coalesce((select jsonb_agg(to_jsonb(f) order by f.created_at)
                            from public.flashcards f where f.owner_id = auth.uid()), '[]'::jsonb),
    'quiz_attempts', coalesce((select jsonb_agg(to_jsonb(q) order by q.taken_at)
                               from public.quiz_attempts q where q.owner_id = auth.uid()), '[]'::jsonb),
    'cases', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at)
                       from public.cases c where c.owner_id = auth.uid()), '[]'::jsonb),
    'case_attempts', coalesce((select jsonb_agg(to_jsonb(ca) order by ca.started_at)
                               from public.case_attempts ca where ca.owner_id = auth.uid()), '[]'::jsonb),
    'search_history', coalesce((select jsonb_agg(to_jsonb(h) order by h.created_at)
                                from public.search_history h where h.owner_id = auth.uid()), '[]'::jsonb)
  );
$$;

comment on function public.export_my_data() is
  'Returns every row the caller owns as one JSON document, for the app''s "Export my data" button. Storage objects are listed separately by the client (they are files, not rows).';

-- delete_my_account(): removes the caller's auth user, which cascades through
-- every table here, and deletes their files in the hub bucket.
-- Definer rights are needed because auth.users belongs to Supabase Auth. There
-- is no parameter on purpose: the only account this can ever delete is the
-- caller's own.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'delete_my_account requires a signed-in user' using errcode = '28000';
  end if;

  -- Delete by path, not by owner column: the storage schema has changed that
  -- column's name over time, but the <uid>/ folder convention is ours.
  delete from storage.objects
  where bucket_id = 'hub-files'
    and (storage.foldername(name))[1] = v_uid::text;

  delete from auth.users where id = v_uid;
end;
$$;

comment on function public.delete_my_account() is
  'Deletes the calling user: their auth row (cascading to every hub table) and their files in hub-files. Irreversible; the client should offer export first.';

-- ---------------------------------------------------------------------------
-- 19. Privileges for the account functions
--     export_my_data is invoker-rights and safe for any signed-in user.
--     delete_my_account is definer-rights, so it is granted explicitly and
--     never left callable by anon or by PUBLIC.
-- ---------------------------------------------------------------------------

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ============================================================================
--  End of schema.
-- ============================================================================
