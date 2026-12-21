# Security note

Short version: the anon key in the browser is normal and safe. The service key in
the browser would be a breach. Row Level Security is what makes the first
sentence true.

## The two keys

| Key | Where it lives | What it can do |
| --- | --- | --- |
| `anon` (public) | Shipped in the JS bundle, visible to anyone | Everything the policies allow for the *signed-in user*. Anonymous requests get nothing: no policy targets the `anon` role. |
| `service_role` (secret) | Only on a server, edge function or CI secret | Bypasses RLS completely. Reads and writes every row of every user. |

The anon key is not a password. It identifies the Supabase project, nothing more.
Authorization comes from the user's JWT, and the JWT only ever reaches data
through RLS policies.

**Rules that keep this true:**

- Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` go into the build. A
  `VITE_` prefix means "this string ships to the browser", so a service key named
  `VITE_SERVICE_KEY` is a leaked key.
- The service key never goes in the repo, in `.env.local` committed by accident,
  in a screenshot, or in a chat.
- If it leaks: Supabase -> Settings -> API -> **Reset** the service key, then
  update whatever server-side job used it. Resetting the anon key too is cheap.

## What RLS does protect

Every table in `supabase/schema.sql` has `enable row level security` and four
policies (select, insert, update, delete) of the shape:

```sql
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id)
```

That gives you:

- **Row isolation.** A signed-in user reading `library_items` gets only their own
  rows, even if they call the REST API directly with the anon key and their own
  token, bypassing the app entirely. `supabase/tests/03_user_b_isolation.sql`
  proves this: user B sees 0 of user A's rows and cannot fetch one by id.
- **No owner spoofing.** Inserting a row with someone else's `owner_id` fails the
  `with check` clause (SQLSTATE 42501). Reassigning `owner_id` on an existing row
  fails the same way.
- **No anonymous access.** No policy is granted to `anon`, and table privileges
  are revoked from it, so an unauthenticated request is refused before any row is
  considered.
- **Cascade safety.** Deleting the auth user deletes their rows, so nothing is
  orphaned in a shared table.
- **Trigger helpers are not callable by clients.** `seed_default_regions()` runs
  `security definer`; EXECUTE is revoked from `anon` and `authenticated`, so a
  client cannot call it with someone else's user id.

## Proof: an anonymous request returns zero rows

`supabase/tests/07_anon_zero_rows.sql` grants the anon role the same SELECT
privilege Supabase grants by default, then counts every table as anon:

```sql
grant select on all tables in schema public to anon;   -- what Supabase grants by default
set role anon;
select count(*) from public.profiles;        -- 0
select count(*) from public.regions;         -- 0
select count(*) from public.library_items;   -- 0
select count(*) from public.notes;           -- 0
select count(*) from public.summaries;       -- 0
select count(*) from public.flashcards;      -- 0
select count(*) from public.quiz_attempts;   -- 0
select count(*) from public.cases;           -- 0
select count(*) from public.case_attempts;   -- 0
select count(*) from public.search_history;  -- 0
```

The test loops over `pg_tables` and fails if any table returns a row. It passes:
every count is 0. That is RLS doing the work, not a missing grant, which is why
the check is worth running rather than assuming.

The same request over HTTP, with only the public key and no user token:

```bash
curl "https://<project-ref>.supabase.co/rest/v1/library_items?select=*" \
  -H "apikey: <anon-key>"
# this schema also revokes the privilege, so the answer is
#   401 {"message":"permission denied for table library_items"}
# with the privilege left in place, RLS would answer
#   200 []
```

Either way: no rows. Two independent layers, and the test pins the inner one.

## What RLS does not protect

Be clear-eyed about the boundary:

1. **It does not stop a user from changing their own data.** Deleting the whole
   library is allowed; it is their library. Undo has to come from a backup, not
   from the database.
2. **It does not hide the schema.** Table names, column names and function
   signatures are discoverable from the REST API. Nothing secret should be in a
   column name.
3. **It does not survive a stolen session.** Anyone holding the user's JWT is
   that user until the token expires or the session is revoked. This is why the
   iPad should have a passcode, and why signing out matters on a shared device.
4. **It does not rate limit.** A signed-in user can run expensive queries. Project
   quotas protect Supabase, not the app's fairness.
5. **It does not cover Storage or Realtime automatically.** If PDFs are added
   later, the storage bucket needs its own policies, usually a path convention of
   `<user-id>/<file>` plus a policy on `storage.objects` matching
   `auth.uid()::text = (storage.foldername(name))[1]`. Realtime broadcasts need
   their own check too. Neither is in this schema yet.
6. **It does not stop a malicious page.** If the app ever renders untrusted HTML
   with `dangerouslySetInnerHTML`, script on the page can use the session. Keep
   that off, or sanitise.
7. **It does not protect data from the project owner.** Supabase staff and anyone
   with the service key or the database password can read everything. RLS is an
   application-level rule, not encryption.

## Files in Storage are private

The schema creates one bucket, `hub-files`, with `public = false`, and four
policies on `storage.objects`, one per operation:

```sql
bucket_id = 'hub-files'
and (storage.foldername(name))[1] = (select auth.uid())::text
```

Objects live at `<user-id>/<timestamp>-<filename>`. That prefix is the whole
access model:

- A user can insert, read, update and delete only objects whose first folder is
  their own user id. `supabase/tests/08_storage_policies.sql` proves it: user A
  cannot write into user B's folder (RLS rejects it), and user B sees zero
  objects and cannot fetch A's file even knowing its exact path.
- Nothing is public. The app calls `createSignedUrl()` (`src/lib/storage.ts`) and
  gets a URL valid for 15 minutes by default. The URL is a bearer token: anyone
  holding it can read that one object until it expires, so do not log it, paste
  it into chat, or store it in a row. Ask for a fresh one instead.
- A signed URL keeps working until it expires, even after sign-out. That is how
  signed URLs work; keep the TTL short for anything sensitive.
- The bucket has a 1 GB cap on the free plan. PDFs of lectures add up; the export
  path below does not include the files themselves, only their rows.

## Export, deletion, sign-out

Three paths, all running under the caller's own JWT. No service key, no admin
API, nothing the browser can point at another account.

| What | SQL | Client |
| --- | --- | --- |
| Export everything | `select public.export_my_data();` | `exportMyData()`, then `downloadExport()` |
| Delete the account | `select public.delete_my_account();` | `deleteMyAccount()` |
| Sign out | `auth.signOut()` | `signOutSafely()` or `signOut()` |

**Export.** `export_my_data()` is invoker-rights and `stable`; RLS scopes it, and
it returns one JSON document with the profile, regions, library items, notes,
summaries, flashcards, quiz and case attempts, cases and search history, plus a
`format` and `exported_at` stamp. The tests check that it contains the caller's
rows and that another user's export is empty of them. It does not contain the
files in Storage: list them with `listMyFiles()` and download what matters.

**Deletion.** `delete_my_account()` takes no arguments on purpose, so the only
account it can delete is the caller's. It removes the `auth.users` row (which
cascades through every hub table), then the caller's objects in `hub-files`, then
the device copy via `clearLocalData()`. Irreversible. Three honest caveats: on a
paid plan the deleted rows can still exist in Supabase's own daily backups for
the retention window; an already-issued JWT stays valid until it expires (1 hour
by default), though with the rows gone it has nothing to read; and there is no
undo. Offer the export first.

**Sign-out.** `signOut()` clears the row caches, the pending flags and the
outbound queue in a `finally`, so a failed network call still leaves nothing of
the previous session readable on the device. `signOutSafely()` flushes the queue
first and returns how many writes were lost; the UI should warn when that number
is not zero.

## Data you should not put in it

This is a study hub on a free tier, with no data processing agreement. Do not
store identifiable patient information: no names, hospital numbers, dates of
birth or photos of real patients. Write clinical cases as de-identified teaching
scenarios. That keeps the hub useful and keeps it out of health-data compliance
territory.

## Backups

Supabase does not back up Free plan projects and does not offer downloadable
backups there (see `docs/deploy.md` for the full picture and the free workaround
with `supabase db dump`). The app should therefore offer a
**Backup** button that exports the user's tables as JSON and a **Restore** that
upserts them back; `src/lib/sync.ts` writes plain rows, so the export is a
`select('*')` per table. Do not rely on the database as the only copy of months
of notes.

## Check before shipping a change

- `npm run test:schema` passes (RLS, storage policies, constraints, privileges,
  export and deletion).
- `npm test` passes (the sync queue and the account functions).
- `npm run check:secrets` passes: it fails on the string `service_role` in
  `src/`, `public/` or `.github/`, on any JWT whose payload says
  `"role": "service_role"`, and on a committed `.env`.
- No new table without `enable row level security` and all four policies.
- No new `security definer` function with EXECUTE left to `public`.
- No secret with a `VITE_` prefix.
