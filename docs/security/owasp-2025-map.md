# OWASP Top 10:2025 map

Reference: the OWASP Top 10:2025 release (owasp.org/Top10/2025). Categories below use the published wording. For each one: what it means for this app, the control that implements it, and the test that proves it. Where a control is only partial, that is stated rather than implied.

Summary:

| Category | Status | Proving test |
| --- | --- | --- |
| A01 Broken Access Control | Covered | `tests/rls.test.ts`, `tests/schemas.test.ts`, `tests/search.test.ts`, `tests/import.test.ts` |
| A02 Security Misconfiguration | Covered | `tests/csp.test.ts` |
| A03 Software Supply Chain Failures | Covered | `tests/deps-policy.test.ts`, `.github/workflows/security.yml` |
| A04 Cryptographic Failures | Covered (delegated to Supabase and Cloudflare) | `tests/source-policy.test.ts`, `tests/guards.test.ts` |
| A05 Injection | Covered | `tests/sanitize.test.ts`, `tests/search.test.ts`, `tests/import.test.ts` |
| A06 Insecure Design | Covered | `tests/rate-limit.test.ts`, `tests/import.test.ts`, threat model |
| A07 Authentication Failures | Covered, with a documented root of trust | `tests/search.test.ts`, `tests/import.test.ts`, `src/server/auth.ts` |
| A08 Software and Data Integrity Failures | Covered | `tests/csp.test.ts`, `.github/workflows/security.yml`, `tests/schemas.test.ts` |
| A09 Security Logging and Alerting Failures | Partially covered | `tests/guards.test.ts` |
| A10 Mishandling of Exceptional Conditions | Covered | `tests/search.test.ts`, `tests/import.test.ts` |

---

## A01 Broken Access Control

**What it means here.** Every row belongs to one user. The publishable key is public, so anything the app forgets to authorize is readable by anyone who signs up.

**Controls.**
- RLS on every table with `USING` and `WITH CHECK` bound to `(select auth.uid())`, `force row level security`, `revoke all ... from anon` (`supabase/migrations/0001_rls.sql`).
- Storage policy re-derives the owner from the first path segment of the object key, so a client cannot name someone else's folder.
- Keys are built server-side from the verified token (`buildStorageKey` in `src/security/paths.ts`); the client never supplies a path.
- Every API handler verifies the JWT before it looks at the request body, and the token verifier rejects any role other than `authenticated`, so a service token cannot be replayed at a user endpoint (`src/server/auth.ts`).
- Zod `strictObject` on every boundary: a client that sends `owner_id`, `role` or `id` where it should not is rejected rather than silently accepted (`src/security/schemas.ts`).

**Tests.** `tests/rls.test.ts` parses the migration and fails if a table lacks RLS, a policy lacks the uid check, a policy opens to `anon`, an insert or update policy lacks `WITH CHECK`, or a storage policy stops checking the folder. `tests/schemas.test.ts` proves mass-assignment fields are rejected. `tests/search.test.ts` and `tests/import.test.ts` prove 401 without a valid token.

**Residual.** PostgREST is not rate limited by the app. A stolen token can still read that one user's library in bulk. Add a Cloudflare rate limiting rule on `/rest/v1/*`.

## A02 Security Misconfiguration

**What it means here.** A static site plus a hosted database. The misconfiguration risks are missing headers, a leaked build artefact, a debug surface, and permissive defaults.

**Controls.**
- One source of truth for headers (`security/csp.mjs`), generated into `public/_headers` for Cloudflare Pages and into `public/csp-meta.html` for hosts that cannot set headers. The Worker middleware applies the same set to dynamic responses.
- CSP with `default-src 'none'`, `script-src 'self'` (no inline, no eval), `script-src-attr 'none'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, `upgrade-insecure-requests`, and `report-uri /api/csp-report`.
- HSTS with preload, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, COOP and CORP `same-origin`, `X-Permitted-Cross-Domain-Policies: none`, `X-XSS-Protection: 0`, a Permissions-Policy that denies every feature except the microphone and autoplay.
- `Cache-Control: no-store` on HTML and on `/api/*`; immutable caching only for fingerprinted assets.
- `style-src 'unsafe-inline'` is the one concession, needed for style attributes set by the UI and animation libraries. It is a much weaker primitive than script injection. The upgrade path is a nonce or hash based style policy once the component library allows it.
- Source maps are flagged by the dist scan; turn them off for production.
- Fail closed: the API returns 503 rather than running half-configured when `SUPABASE_URL` is missing.

**Tests.** `tests/csp.test.ts` (13 assertions) checks the shipped `_headers` matches the module, that script-src has no inline or eval, that the dangerous directives are locked, that connect-src allows only self, Supabase HTTPS and Supabase WSS, and that the meta fallback drops the directives a meta tag cannot enforce.

**Residual.** A host that cannot set headers (GitHub Pages) loses HSTS, frame protection and reporting. Use Cloudflare Pages.

## A03 Software Supply Chain Failures

**What it means here.** The app is mostly other people's code: React, Supabase client, the 3D viewer, the UI kit. A compromised package or a moved GitHub Action tag is the shortest path to a malicious deploy.

**Controls.**
- `.npmrc` sets `save-exact`, `ignore-scripts`, and pins the registry.
- `.deps-allowlist.json` plus `scripts/check-deps.mjs`: any dependency not deliberately listed fails the build, which is the practical defence against a typosquat (`react-domm`, `zod-utils`) or a dependency-confusion package.
- `package-lock.json` committed; CI uses `npm ci --ignore-scripts`.
- Every GitHub Action pinned to a commit SHA with a version comment, `persist-credentials: false` on checkout, `permissions: contents: read` by default.
- `npm audit --audit-level=high` blocks the build; `dependency-review-action` blocks a pull request that adds a high severity advisory.
- `gitleaks` with Supabase-specific rules and a narrow allowlist.
- CodeQL `security-extended` on every push.

**Tests.** `tests/deps-policy.test.ts` runs the policy script against fixtures: an unlisted package, a `*`/`latest`/git/file range, a missing lockfile, and an install script each fail, and the repository itself passes.

**Residual.** `npm audit` sees advisories, not malware. A malicious but non-vulnerable package that is on the allowlist would still install. Review the allowlist diff on every change.

## A04 Cryptographic Failures

**What it means here.** The app writes no cryptography of its own. The risks are transport, key handling, and inventing something.

**Controls.**
- No custom crypto: no hashing, no encryption, no key derivation in the app code. Tokens are Supabase's; TLS is Cloudflare's.
- HTTPS everywhere with HSTS preload; `upgrade-insecure-requests`; every outbound URL in the code is `https://` (enforced by the source policy test).
- TLS verification is never disabled, and upstream calls use `redirect: 'error'` so a redirect cannot downgrade to plaintext.
- The service key lives only in Cloudflare secrets and never reaches the client; the publishable key is the only key in the bundle, and the dist scan enforces that.
- Randomness comes from `crypto.randomUUID()` (a CSPRNG), never `Math.random()`.

**Tests.** `tests/source-policy.test.ts` bans `http://` literals and TLS-verification overrides and asserts the upstream call refuses redirects. `tests/dist-secrets.test.ts` proves no secret-shaped string reaches the bundle. `tests/guards.test.ts` proves the redaction of tokens in logs.

**Residual.** Data at rest is encrypted by Supabase. Whether that is customer-managed is a plan question, not an app control. If the user later stores anything truly regulated, revisit this.

## A05 Injection

**What it means here.** Four injection surfaces: HTML in notes, the search query that becomes an upstream URL, the JSON import, and SQL.

**Controls.**
- HTML: DOMPurify with an allowlist of tags and attributes, `on*` attributes removed by hook as well as by the library, `href` restricted to http/https/mailto/`#`, `img` restricted to https or same-origin, `style` and `srcset` stripped, `rel="noopener noreferrer nofollow"` forced on new-tab links (`src/security/sanitize.ts`). Applied on write and again on render.
- The server has no DOM, so it refuses active markup rather than rewriting it: `findActiveMarkup` rejects script, iframe, object, embed, base, meta, link, `on*=` attributes, `javascript:`, `vbscript:`, `data:text/html` and CSS `expression(` (`src/server/http.ts`), used by the import handler.
- Search: the upstream URL is rebuilt from a template with `URLSearchParams`; user text only lands in one encoded parameter; the origin is re-checked before the fetch.
- SQL: no SQL is built in application code. Queries go through the supabase-js builder, which parameterizes, and the only dynamic SQL in the database is a trigger using `format('%I')` with fixed identifiers.
- Title and other reflected values go through `sanitizePlainText`, which strips markup rather than escaping it, so a title can never render as HTML.

**Tests.** `tests/sanitize.test.ts` covers script tags, event handlers, `javascript:` and mixed-case variants, `data:text/html`, iframe/object/embed/form, SVG and MathML payloads, a mutation-XSS nesting case, `style` and `srcset` stripping, the rel rewrite, the image allowlist, and the size cap. `tests/search.test.ts` proves hostile query strings cannot change the upstream host. `tests/import.test.ts` proves a note containing a script tag is rejected with 422. `tests/guards.test.ts` proves the regexes stay linear on adversarial input.

**Residual.** `style-src 'unsafe-inline'` means a CSS injection could still deface the page or exfiltrate through a background image if the sanitizer were bypassed. CSP `img-src` limits where that image could go.

## A06 Insecure Design

**What it means here.** Limits that belong in the design, not in a patch: how big an import may be, how many searches a person can make, who owns a row, what happens when the database is down.

**Controls.**
- Documented limits in one table (`RATE_LIMITS` in `src/server/rate-limit.ts`): search 30/min and 600/hour per user, import 5/min and 60/hour, upload 10/min and 120/hour, CSP reports 60/min, unauthenticated IP gate 100/min.
- Size caps at the design level: 10 MiB for a JSON import, 25 MiB for an upload, 200,000 characters for a note body, 300 characters for a query, 5,000 items and 5,000,000 characters total per import.
- The threat model is written before the code and lists what is out of scope (section 7), so the limits are a decision rather than an accident.
- Fail closed on missing configuration, and fail gracefully on upstream failure: a search returns partial results with an `errors` array rather than a 500.
- The single-owner assumption is explicit. Sharing is out of scope until the authorization model is redesigned.

**Tests.** `tests/rate-limit.test.ts` proves the limits, window reset, identifier isolation and the tightest-rule behaviour. `tests/import.test.ts` proves the 10 MiB cap and the streaming abort. `tests/schemas.test.ts` proves every cap.

**Residual.** The in-memory limiter is per isolate. A determined attacker across many isolates can exceed the documented limit. A KV store narrows the gap; a Cloudflare zone rate limit closes it.

## A07 Authentication Failures

**What it means here.** Supabase magic link, no passwords, no social login. The app's own job is to verify tokens correctly on the server and never to invent an auth path.

**Controls.**
- `createSupabaseVerifier` (`src/server/auth.ts`): JWKS from the project's own endpoint, issuer and audience checked, algorithms restricted to ES256 and RS256 (no `none`, no HMAC confusion), 5 s clock tolerance, one hour maximum token age, `sub` must be a UUID, and any role other than `authenticated` is rejected.
- No password storage, no password reset flow, no secret questions, nothing to stuff or brute force.
- Per-IP gate before token work, per-user limits after, so a token-guessing loop is expensive.
- Session lifetime and refresh rotation are Supabase's defaults (1 hour access token).

**Tests.** `tests/search.test.ts` and `tests/import.test.ts` prove a missing, malformed or unverifiable token gets 401 before any work happens. `tests/guards.test.ts` proves an over-long bearer token is rejected rather than parsed.

**Residual.** There is no automated test for the role rejection or the algorithm allowlist because `jose` is a runtime dependency of the app, not of this harness. That path is code-reviewed and should get an integration test against a local JWKS. The root of trust is the email inbox, which no app code can strengthen.

## A08 Software and Data Integrity Failures

**What it means here.** Two parts: code that runs in the browser must be the code that was built, and data that comes back from the database must not be trusted as markup.

**Controls.**
- CSP with no inline script, so injected markup cannot execute.
- Pinned GitHub Actions by SHA, `npm ci` against a lockfile, `ignore-scripts`.
- Notes are treated as untrusted on read even though they were sanitized on write: the render path always sanitizes, so a row written by an older client, an import, or a manual edit is still safe.
- Imports are validated against a versioned schema (`schemaVersion: 1`) with strict keys, so a future format cannot be smuggled in as the current one.
- No `dangerouslySetInnerHTML` anywhere in the source (enforced by the source policy test); HTML goes through one wrapper.

**Tests.** `tests/csp.test.ts`, `tests/schemas.test.ts` (schema version and shape), `tests/source-policy.test.ts` (no `innerHTML`, no `eval`, no `dangerouslySetInnerHTML`), `tests/deps-policy.test.ts`.

**Residual.** Subresource Integrity is not used because every asset is same-origin and fingerprinted. If a CDN is added later, add SRI.

## A09 Security Logging and Alerting Failures

**What it means here.** A personal app still needs to answer "was I breached?" and "what happened at 14:02".

**Controls.**
- Structured JSON logs with an event name, level, ISO timestamp, request id, and the user id (a UUID, not an email) (`src/server/log.ts`).
- Redaction before anything is written: JWTs, `Bearer` values, `sb_secret_`, `sk-`, GitHub tokens, AWS keys and email addresses are replaced; control characters are stripped so a value cannot forge a log line; entries are truncated.
- Search queries are deliberately not logged, only the sources and the outcome, so the log does not become a record of what the user studies.
- CSP violation reports are collected at `/api/csp-report`, rate limited, size capped, and reduced to the directive and the blocked URI.
- Generic error bodies carry a request id, so a user-visible failure can be matched to a server line without exposing internals.

**Tests.** `tests/guards.test.ts` proves the redaction, the control-character stripping and the structured shape. `tests/search.test.ts` and `tests/import.test.ts` prove no upstream text or stack trace reaches the client.

**Residual and gaps.** This is the weakest area. Logs go to the Cloudflare dashboard with a short retention window, there is no alerting on repeated 401s or 429s, and no external sink. A single-owner app can live with that, but it is a real gap: enable Cloudflare Logpush to a free-tier sink (Axiom, Better Stack) and add one alert on "more than 20 failed auth attempts in 5 minutes".

## A10 Mishandling of Exceptional Conditions

**What it means here.** What the app does when a dependency is down, a payload is hostile, or a promise rejects.

**Controls.**
- Every handler wraps token verification and upstream fetch in `try/catch` and returns a defined status: 401, 400, 413, 415, 422, 429, 502 as appropriate, never a 500 with a stack.
- `readBodyCapped` throws a typed `PayloadTooLargeError` and the handler maps it to 413; the stream is cancelled so the Worker stops reading.
- Upstream failures are isolated per source: one bad source returns an entry in `errors` while the other still returns results.
- Response size and time are bounded (2 MiB, 8 s) so a hostile upstream cannot exhaust the Worker.
- JSON parsing is wrapped; a parse failure is a 400 with a fixed message, not a parser string.
- Missing configuration returns 503 rather than a partially working endpoint.

**Tests.** `tests/import.test.ts` covers malformed JSON, wrong content type, oversized declared body, oversized streamed body, schema failure and active markup. `tests/search.test.ts` covers an upstream 500 and an upstream that throws, asserting the response contains no upstream text or internal host.

**Residual.** There is no global `unhandledrejection` handler documented for the browser bundle; add one that reports to `/api/csp-report` style sink without leaking data. The Worker has no circuit breaker on a persistently failing upstream.
