# Deploy: empty GitHub account to a live hub

This walks from nothing to a working site with a database, no credit card at any
step. GitHub Pages and Supabase both have free tiers that fit one person.

Placeholders used below:

| Placeholder | Replace with |
| --- | --- |
| `<gh-user>` | your GitHub username |
| `<repo>` | the repository name, e.g. `pt-clinical-hub` |
| `<project-ref>` | the Supabase project ref, e.g. `abcdefghijklmnop` |

---

## Step 1. Supabase project (free, no card)

1. Create an account at supabase.com and click **New project**.
2. Name it `pt-clinical-hub`, choose the region closest to you (for Egypt,
   `eu-central-1` Frankfurt or `eu-west-2` London), set a database password and
   store it in a password manager. You will not need it for the app, only for
   direct database access.
3. Wait for provisioning (about two minutes).
4. **Settings -> API**. Copy two values:
   - **Project URL**: `https://<project-ref>.supabase.co`
   - **anon public** key (a long JWT starting with `eyJ`)
   Never copy the `service_role` key into the site. See `docs/security.md`.

### What the free plan actually gives you

Confirmed on Supabase's pricing page and backup docs, December 2026:

| Limit | Free plan |
| --- | --- |
| Projects | 2 active |
| Database size | 500 MB |
| File storage | 1 GB |
| Egress | 5 GB (+5 GB cached) |
| Monthly active users | 50,000 |
| API requests | unlimited |
| Compute | shared CPU, 500 MB RAM |
| Inactivity | project paused after 1 week idle |
| Automatic backups | **not included** |
| Point-in-time recovery | **not included** |
| Support | community |

500 MB of text is a lot of notes: a library item with a summary is a few KB, so
this lasts years. The 1 GB file storage is the limit to watch if lecture PDFs are
uploaded.

A paused project returns connection errors until you click **Restore** in the
dashboard; the data is kept. Daily use, or use every few days, avoids it.

See the next section for what to do about backups.


## Step 2. Create the schema

1. Supabase dashboard -> **SQL Editor** -> **New query**.
2. Paste the whole of `supabase/schema.sql` and click **Run**.
3. It should finish with "Success. No rows returned". The script is idempotent,
   so if something looks off you can run it again.
4. Check **Table Editor**: ten tables (profiles, regions, library_items, notes,
   summaries, flashcards, quiz_attempts, cases, case_attempts, search_history).
   Each one shows a red "RLS enabled" badge. If a table shows "Unrestricted",
   stop and re-run the schema.
5. Check **Storage**: one bucket, `hub-files`, and its **Public** toggle is off.
   If it says public, run the schema again: the bucket insert is
   `on conflict do update set public = false`.

Optional but recommended: `python3 supabase/tests/run.py` runs the schema and
its RLS tests on a throwaway local Postgres, with no Supabase project needed.
It is the fastest way to confirm the SQL is healthy after any edit.

## Step 3. Create the repository

```bash
# from the folder that holds the frontend project
git init
git add .
git commit -m "PT Clinical Hub: first commit"
git branch -M main
git remote add origin https://github.com/<gh-user>/<repo>.git
git push -u origin main
```

If `git push` asks for a password, use a **personal access token**
(GitHub -> Settings -> Developer settings -> Tokens (classic) -> `repo` scope),
not the account password.

## Step 4. Point the build at the sub-path

GitHub Pages serves a project site at `https://<gh-user>.github.io/<repo>/`, so
every asset URL needs that prefix. In `vite.config.ts`:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages project sites live under /<repo>/; a custom domain or
// Cloudflare Pages serves from /.
const base = process.env.GITHUB_ACTIONS ? '/<repo>/' : '/';

export default defineConfig({
  base,
  plugins: [react()],
  build: { outDir: 'dist' },
});
```

Forgetting this is the number one cause of a blank white page: the HTML loads,
then every `/assets/*.js` request 404s.

## Step 5. Build secrets

Repo -> **Settings -> Secrets and variables -> Actions -> New repository secret**:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the anon public key |

These two end up inside the JavaScript bundle. That is expected and safe for the
anon key (see `docs/security.md`). It is exactly why the `service_role` key must
never be added here: it would be readable by anyone who opens the site.

For local development, create `.env.local` in the project root (it is in
`.gitignore`):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

Without these two files the app still runs, local-only.

## Step 6. GitHub Actions workflow

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - run: npm ci

      - name: Build
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
        run: npm run build

      # GitHub Pages has no SPA fallback: a deep link like /library/abc would
      # 404. Serving index.html as the 404 page makes the router take over.
      - name: SPA fallback
        run: cp dist/index.html dist/404.html

      - uses: actions/configure-pages@v5

      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

Then repo -> **Settings -> Pages -> Build and deployment -> Source: GitHub
Actions**. Push to `main`; the Actions tab shows the build, and the run summary
prints the live URL.

### Client-side routing, the two honest options

1. **Hash routing** (`/#/library/abc`). Zero configuration, works on any static
   host, survives refreshes. Slightly uglier URLs.
2. **Browser routing with the 404 fallback** (the `cp` step above). Clean URLs;
   GitHub Pages returns `404.html`, which is the app, and the router renders the
   right route. The catch: the first paint is a 404 status, which is invisible to
   a human and irrelevant for a personal app, but breaks SEO. A personal hub does
   not care.

Do not use browser routing without one of these. On Pages, a refresh on a deep
link gives a GitHub 404 page.

## Step 7. Cloudflare Pages (alternative host)

Same repo, no workflow file needed:

1. Cloudflare dashboard -> **Workers & Pages -> Create -> Pages -> Connect to Git**.
2. Build command `npm run build`, output directory `dist`.
3. **Settings -> Environment variables** (Production and Preview):
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
4. Add a file `public/_redirects` containing one line:
   ```
   /*  /index.html  200
   ```
   That is the SPA fallback; no 404 copy needed.
5. `base` in `vite.config.ts` must be `/` for Cloudflare (no `GITHUB_ACTIONS`
   variable there, so the config above already does the right thing).

Cloudflare Pages has no build-minute limit on the free plan and serves from a
global CDN, which is faster from Egypt than GitHub Pages. Either host works; the
app does not know the difference.

## Step 8. First-run verification

1. Open the live URL. The app loads with no console errors.
2. Sign in with Google (see `supabase/auth.md` for the Google client setup).
3. Create one library item, one note, run one quiz.
4. Supabase -> **Table Editor -> library_items**: one row, `owner_id` equal to
   your user id from **Authentication -> Users**.
5. Hard refresh the site (or open it on the iPad). The item is still there. That
   is the whole point: the data lives in Postgres, not in the browser.
6. Turn on airplane mode, add a note, turn airplane mode off, wait 30 seconds.
   The note appears in the table. That is the offline queue draining.

## Step 9. Custom domain (optional)

Repo -> Settings -> Pages -> Custom domain, then a `CNAME` record at your DNS
provider pointing the domain at `<gh-user>.github.io`. Tick **Enforce HTTPS**
once the certificate is issued (minutes). Add `https://your-domain/**` to the
Supabase redirect allow list and change the Site URL, or magic links will keep
landing on the old host.

---

## Backups: what is possible on the free tier

Short answer: there is no backup switch on the free tier, and no way to download
one. Supabase backs up **Pro, Team and Enterprise** projects automatically
(daily; 7 days of retention on Pro, 14 on Team, 30 on Enterprise, with
point-in-time recovery as a paid add-on). Free projects are not backed up, and
Supabase's own guidance for them is to export regularly with `supabase db dump`
and keep the files somewhere else.

Two ways to get a real backup for $0, plus the paid option.

### Option A: a nightly dump from GitHub Actions (recommended)

1. Dashboard -> **Connect** (top bar) -> **Connection string -> URI**. Copy it;
   it contains the database password. Use the **Session pooler** URI if your
   network is IPv4-only.
2. Repo -> Settings -> Secrets and variables -> Actions -> new secret
   `SUPABASE_DB_URL` with that URI. Never put it in a file in the repo.
3. Add `.github/workflows/backup.yml`:

```yaml
name: Nightly database backup

on:
  schedule:
    - cron: '17 2 * * *'      # 02:17 UTC daily
  workflow_dispatch:

jobs:
  dump:
    runs-on: ubuntu-latest
    steps:
      - uses: supabase/setup-cli@v1
        with:
          version: latest

      - name: Dump schema and data
        env:
          SUPABASE_DB_URL: ${{ secrets.SUPABASE_DB_URL }}
        run: |
          supabase db dump --db-url "$SUPABASE_DB_URL" -f schema.sql
          supabase db dump --db-url "$SUPABASE_DB_URL" --data-only -f data.sql

      - uses: actions/upload-artifact@v4
        with:
          name: hub-backup-${{ github.run_id }}
          path: |
            schema.sql
            data.sql
          retention-days: 30
```

Artifacts are downloadable from the run page for 30 days. For longer retention,
add a step that commits the dump to a **private** repo, or push it to any storage
you control. Check `supabase db dump --help` before changing the flags; they have
moved between CLI versions.

Note what this does and does not cover: it is the database (rows and schema). It
does not include the files in the `hub-files` storage bucket. Those are
regenerable from the originals, or downloadable one by one with a signed URL.

### Option B: the app's own export

`export_my_data()` returns everything as JSON, and the hub should expose it as a
**Export my data** button (`exportMyData()` + `downloadExport()` in
`src/lib/account.ts`). That is a per-user backup and the thing to click before
deleting the account. It does not include storage files.

### Option C: pay for backups

Pro is $25/month and turns on daily backups with 7 days of retention plus the
option of PITR. Worth it only if the hub ever holds something you could not
rebuild from notes and PDFs you still have.

## Failures and fixes

| Symptom | Cause | Fix |
| --- | --- | --- |
| Blank white page after deploy | Asset paths wrong | `base: '/<repo>/'` in `vite.config.ts` |
| Works locally, 404 on deep link | No SPA fallback | `404.html` copy or hash routing |
| `Failed to fetch` on every call | Wrong project URL, or project paused | Check Settings -> API, restore the project |
| `Invalid API key` | Placeholder or wrong key | Re-copy the anon key, no spaces |
| Data disappears after reload | Not signed in, RLS hides rows | Sign in; check `Authentication -> Users` |
| Insert fails with `42501` | Session expired or missing | Sign in again; `getSession()` should be non-null |
| Build passes, site shows "Supabase is not configured" | Secrets not set for the workflow | Add both repository secrets, re-run the job |
| Magic link opens localhost | Site URL not updated | Supabase -> Authentication -> URL Configuration |
| Uploads fail with `new row violates row-level security policy` | Object path does not start with the user id | Use `buildObjectPath()` from `src/lib/storage.ts` |
| Signed URLs return 400 after a while | The 15 minute TTL expired | Ask for a fresh signed URL |
| Project unreachable after a holiday | Free project paused | Dashboard -> Restore |
