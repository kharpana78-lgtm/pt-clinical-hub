# Security layer for the PT Clinical Hub

Everything in this folder is drop-in for the hub repository: headers, sanitizer, schemas, rate limiting, the search proxy, the import endpoint, RLS, CI and the tests that prove the controls work.

Verified on 21 December 2026: **132 tests in 12 files pass** (`npm test`), the header files are generated from one source, the source scan finds no literal keys, and the dependency policy passes on this tree.

## Where each file goes

| This folder | Hub path | What it is |
| --- | --- | --- |
| `docs/security/*.md` | `docs/security/` | Threat model, OWASP 2025 map, CWE and ASVS coverage, pentest checklist, account protection, this file |
| `public/_headers` | `public/_headers` | Cloudflare Pages headers, generated from `security/csp.mjs` |
| `public/csp-meta.html` | `public/` | Meta-tag CSP fallback for hosts that cannot set headers |
| `security/csp.mjs` | `security/csp.mjs` | Single source of truth for the CSP and the header set |
| `src/security/sanitize.ts` | `src/security/` | The only HTML sanitizer, used on write and on render |
| `src/security/schemas.ts` | `src/security/` | zod schemas for note, import, search and upload |
| `src/security/redirect.ts` | `src/security/` | Open-redirect guard for the auth callback |
| `src/security/csv.ts` | `src/security/` | CSV export with formula-injection escaping |
| `src/security/paths.ts` | `src/security/` | Filename sanitising, storage keys, zip-slip guard |
| `src/server/*.ts` | `src/server/` | Handlers: search proxy, import, rate limiting, JWT verification, logging |
| `functions/` | `functions/` | Cloudflare Pages Functions wiring (middleware, `/api/search`, `/api/import`, `/api/csp-report`) |
| `supabase/migrations/0001_rls.sql` | `supabase/migrations/` | Tables, RLS policies, storage policies, `updated_at` trigger |
| `.github/workflows/security.yml` | same | CI jobs: audit, dependency review, gitleaks, source scan, tests, dist scan, CodeQL |
| `.gitleaks.toml`, `.npmrc`, `.deps-allowlist.json` | same | Secret scanning rules, install policy, dependency allowlist |
| `scripts/*.mjs` | `scripts/` | Header generation, dist secret scan, source secret scan, dependency policy, sync into the hub tree |
| `tests/security/*.test.ts` | `tests/security/` | The proving tests |

## Wiring it into the app

1. **Headers.** Copy `public/_headers`. Never edit it by hand: change `security/csp.mjs`, then run `node scripts/gen-headers.mjs`. If a new origin is needed (an image CDN, a second API), add it to the right directive and re-run the tests.
2. **No inline script in `index.html`.** `script-src 'self'` blocks it. Vite's module script tag is fine; a hand-written `<script>...</script>` block is not.
3. **Notes.** Sanitize on save and again on render:
   ```ts
   import { sanitizeNoteHtml, sanitizePlainText } from '../security/sanitize';
   const bodyHtml = sanitizeNoteHtml(draft);      // before insert/update
   const title = sanitizePlainText(rawTitle);     // titles are text, never HTML
   // on render: dangerouslySetInnerHTML is banned; use one wrapper component that
   // calls sanitizeNoteHtml on the way in, so an old row is safe too.
   ```
4. **Every boundary.** Parse with the schema before using the value: `noteInputSchema`, `importPayloadSchema`, `searchQuerySchema`, `uploadMetaSchema`. `strictObject` is deliberate: a client that sends `owner_id` gets a 400.
5. **Search.** The browser calls `POST /api/search` with the Supabase access token in `Authorization`. It never calls NCBI or EBI directly; `connect-src` in the CSP would block it anyway.
6. **Supabase client.** Only the publishable key, from `import.meta.env`, never the service key. Apply `supabase/migrations/0001_rls.sql`, create the private `hub-uploads` bucket, and confirm RLS with the query in `account-protection.md` section 3.6.
7. **Worker configuration.** `SUPABASE_URL` is required (the endpoint returns 503 without it). Optional: a `RATE_LIMIT_KV` binding for a shared limiter. Secrets go in the Cloudflare dashboard, never in the repo.
8. **Dependencies for the tests.** The hub `package.json` needs `zod`, `dompurify`, `jsdom`, `vitest` and `@types/node` as dev dependencies, and its vitest config needs `include: ['tests/security/**/*.test.ts']`. Then `npm test` runs the same 132 tests inside the app repo.
9. **Allowlist.** Once the real `package.json` exists, run `node scripts/check-deps.mjs --write-allowlist`, review the diff, and commit it. The list in this folder is a starter.

## Rate limits

| Endpoint | Per user | Extra | Store |
| --- | --- | --- | --- |
| `/api/search` | 30/min, 600/hour | 100/min per IP before auth | memory per isolate, or KV if bound |
| `/api/import` | 5/min, 60/hour | same IP gate | memory per isolate, or KV |
| upload pre-flight | 10/min, 120/hour | same IP gate | memory per isolate, or KV |
| `/api/csp-report` | 60/min per IP | writes nothing to the database | memory per isolate |
| Supabase Auth (magic link) | provider limits per email and IP | not app-controlled | Supabase |

429 responses carry `Retry-After`. The in-memory store is per isolate, so the documented limit is a floor rather than a hard global cap; a Cloudflare zone rate limiting rule on `/api/*` and `/rest/v1/*` is the recommended addition.

## What each test proves

| File | Proves |
| --- | --- |
| `csp.test.ts` | The shipped headers match the source module; no inline or eval script; dangerous directives locked; meta fallback drops what meta cannot enforce; HSTS, nosniff, referrer, permissions, cache policy |
| `sanitize.test.ts` | Script tags, event handlers, `javascript:` and `data:text/html`, iframe/object/embed/form, SVG and MathML payloads, a mutation-XSS nesting, style and srcset stripping, rel rewriting, image allowlist, size cap, text extraction |
| `schemas.test.ts` | Caps on title, body, tags, query, pagination, import items and total size; 50 MB upload rejected; path tricks rejected; mass assignment rejected; prototype pollution rejected without polluting `Object.prototype` |
| `import.test.ts` | 401, 415, 400 (malformed and schema), 422 (active markup), 413 on a declared 50 MB body and on a streamed 50 MB body, 429, 405, `no-store` |
| `search.test.ts` | 401, allowlisted upstream only, four SSRF attempts, query validation, per-user 429 with `Retry-After`, upstream 500 and thrown error leak nothing, PEDro returns a link instead of a scrape, 405, parameter pollution |
| `rate-limit.test.ts` | Limit, remaining, window reset, identifier isolation, tightest rule, KV store, documented limit table |
| `guards.test.ts` | 11 open-redirect attempts, CSV formula escaping, filename sanitising, storage keys, zip-slip, log redaction, control-character stripping, ReDoS timing |
| `rls.test.ts` | Every table has RLS enabled and forced; every policy checks `auth.uid()`; no `anon` policy; no `using (true)`; insert and update have `WITH CHECK`; storage policies check the folder; anon revoked; `search_path` pinned |
| `source-policy.test.ts` | No process execution, no `eval`, no `innerHTML` outside the sanitizer, no `dangerouslySetInnerHTML`, no SQL concatenation, no `http://`, no disabled TLS, no `Math.random()` |
| `source-secrets.test.ts` | Literal keys fail in `src/router`, `src/rag`, `src/local` and any other module folder; env-only reads pass; placeholders ignored |
| `dist-secrets.test.ts` | Allowlisted publishable key passes; unlisted JWT fails; `service_role` JWT fails even if allowlisted; `sb_secret_`, `sk-`, GitHub tokens and database URLs fail; source maps flagged; missing build output fails loudly |
| `deps-policy.test.ts` | Unlisted package, floating or non-registry range, missing lockfile and install script each fail; this repo passes |

## Verifying by hand, in five minutes

```
npm test
node scripts/gen-headers.mjs && git diff --exit-code public/_headers   # headers in sync
node scripts/check-source-secrets.mjs
node scripts/check-deps.mjs
node scripts/check-dist-secrets.mjs --dir dist                          # after a build
```

## Honest limits

The app is not unhackable and this folder does not claim it is. Read `threat-model.md` section 7 before promising anyone anything: a compromised device, a malicious extension, a provider breach, or an attacker who controls the email inbox all defeat these controls. `cwe-coverage.md` Part 4 lists the twelve open items in priority order; the first three are worth doing before the app holds anything he would mind losing.
