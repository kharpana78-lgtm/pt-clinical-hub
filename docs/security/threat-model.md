# Threat model: PT Clinical Hub

Written 21 December 2026. Scope: the personal clinical study app (React static frontend, Supabase Postgres and Storage, Cloudflare Pages Functions for the search proxy, the import endpoint and the CSP report sink), its build pipeline and the accounts that run it.

This is a single-owner app that is designed to hold one person's clinical notes, saved literature, quiz history and lecture files. Treat the content as personal data: it shows what he studies, what he gets wrong, and (in case notes) what he thinks about patient scenarios. It is not regulated health data today, but it should be handled as if it were.

## 1. Assets

| Asset | Why it matters | Where it lives | Who can reach it |
| --- | --- | --- | --- |
| Library content (notes, summaries, flashcards, case sessions, quiz history) | Personal study record; losing it or leaking it is the worst outcome for the user | Supabase Postgres, RLS by `owner_id` | The owner, and anyone who obtains his session |
| Uploaded files (lecture PDFs, images, audio) | Same, plus copyright and size | Supabase Storage bucket `hub-uploads`, private, path `<uid>/<uuid>/<name>` | The owner only, via signed URLs |
| Session tokens (Supabase access + refresh JWT) | Full access to the above | Browser storage managed by supabase-js | The browser, and anything running in it |
| Publishable (anon) key | Legitimate, public by design | Shipped in the JS bundle | Everyone. RLS is the only protection |
| Service role key | Bypasses RLS entirely | Cloudflare/GitHub secrets, local `.env` (never committed) | The owner and the CI runner |
| Upstream API access (NCBI, Europe PMC) | Quota, and the app's ability to search | Server-side only, from the Worker | The Worker's egress IP |
| The GitHub repository and CI | Code integrity; a poisoned workflow can deploy anything | GitHub | The owner, and anyone with a stolen token |
| The domain and DNS | Phishing surface, cookie/HSTS scope | Cloudflare | The owner |
| The user's email inbox | Magic-link delivery: whoever reads it can sign in | Provider | The user, and anyone who compromises the email account |

## 2. Actors

| Actor | Capability | Motivation | Position |
| --- | --- | --- | --- |
| Owner (Medo) | Full legitimate access | Study | Signs in from iPad, iPhone, desktop |
| Curious classmate with the URL | Sees the login page; can try default creds, can try IDOR by hand | Curiosity, wanting the notes | Internet, no account |
| Opportunistic scanner / bot | Automated probes for exposed Supabase tables, `.env`, `/api/*` without auth | Mass exploitation | Internet |
| Credential-stuffing bot | Tries leaked email/password pairs against the sign-in form | Account takeover | Internet |
| Targeted attacker who knows the app | Phishing the magic link, XSS payload in a shared import, dependency attack | Notes, or a foothold | Internet or a shared document |
| Malicious browser extension | Reads DOM, localStorage, network responses | Data collection | Inside the user's browser |
| Compromised dependency | Runs at build time or in the browser with full page privileges | Supply chain | npm registry |
| Hosting/provider insider or breach | Access to Supabase/Cloudflare infrastructure | Varies | Provider side |
| Network attacker on public Wi-Fi | Intercepts plaintext | Credential/token theft | Local network |

## 3. Trust boundaries

1. **Browser to Cloudflare edge.** Untrusted input crosses here: every query string, body, header and file. All of it is attacker-controlled, including the `Authorization` header until the signature is verified.
2. **Edge to the Worker (Functions).** The Worker holds the service credentials and the upstream allowlist. Nothing from the request may influence which host it fetches, which SQL it runs, or which storage key it writes.
3. **Worker to Supabase.** Service-role or user-scoped calls. The boundary where RLS applies (user-scoped) or does not (service role). Service role must never be used for a request path that carries user input without its own authorization check.
4. **Browser to Supabase directly.** supabase-js talks to PostgREST and Storage with the user's JWT. RLS is the only control on this path; there is no application code in between.
5. **Supabase to upstream (NCBI, Europe PMC).** Outbound egress from the Worker. Allowlisted hosts only; the response is untrusted data.
6. **Build pipeline to registry and to production.** `npm ci` and the deploy step. A malicious package or action runs with deploy rights.
7. **User's email inbox.** The identity root for magic-link sign-in. Anything that reads the inbox can sign in.
8. **User's device.** Outside the app's control. A compromised device or a malicious extension defeats every control in this repository.

## 4. STRIDE by flow

### 4.1 Magic-link sign-in

`email -> Supabase Auth -> magic link -> /auth/callback -> session JWT -> app`

| Threat | Concrete risk | Control | Residual |
| --- | --- | --- | --- |
| Spoofing | Attacker requests a link for their own account and gets the user to open it (login CSRF), so the user works inside the attacker's account | The app never links accounts automatically; the user types their own email; an unexpected signed-in identity is a visible, reportable state | Low |
| Tampering | Link token modified, replayed, or used after expiry | Supabase signs and single-uses the token with a short TTL; HTTPS only; HSTS with preload | Low |
| Repudiation | User denies requesting a link | Supabase auth logs record the request and the IP | Accepted |
| Information disclosure | Link leaks via the `Referer` header, a shared screenshot, or email forwarding | `Referrer-Policy: strict-origin-when-cross-origin`; no third-party scripts on the auth page; short TTL; the link is consumed on first open | Medium: a forwarded email is still a valid link until it expires |
| Denial of service | Link-bombing the inbox | Supabase Auth rate limits per email and per IP; `/api/*` has an IP gate | Low |
| Elevation of privilege | Attacker controls the email inbox and signs in as the user | This is the root of trust. Mitigate outside the app: passkey or authenticator on the email account, and a second factor on Supabase (see `account-protection.md`) | High if email is compromised; not fixable in app code |

### 4.2 Library sync (client to Postgres)

| Threat | Concrete risk | Control | Residual |
| --- | --- | --- | --- |
| Spoofing | Forged or stolen JWT used against PostgREST | JWKS signature verification in the Worker (`src/server/auth.ts`); PostgREST verifies the JWT itself; short token life with refresh rotation | Medium if the token is stolen from the browser |
| Tampering | Client sends another user's `owner_id`, or edits a row it does not own | RLS `USING` plus `WITH CHECK` on every table; zod `strictObject` rejects `owner_id` from the client; the server sets the owner from the verified token | Low |
| Repudiation | User denies creating or deleting a row | `created_at`/`updated_at` only. No per-row audit trail | Accepted (single user) |
| Information disclosure | One user reads another's rows | RLS on every table, `force row level security`, `revoke all ... from anon`, no policy for `anon` | Low |
| Denial of service | Bulk scraping or bulk writes through the API | Rate limits on `/api/*`; PostgREST itself is not rate limited by the app (see gaps) | Medium: add a Cloudflare rate limiting rule on `/rest/v1/*` |
| Elevation of privilege | Reaching `service_role` | The key is never in the bundle (CI scan), never in the repo (gitleaks), and the Worker rejects any token whose `role` is not `authenticated` | Low |

### 4.3 Note editing (rich text)

| Threat | Concrete risk | Control | Residual |
| --- | --- | --- | --- |
| Spoofing | Note appears authored by someone else | Single-owner rows; if sharing is added later, add an author column and do not trust a client-supplied name | Not applicable today |
| Tampering | Note body replaced by a script | Sanitize on write and on render (`src/security/sanitize.ts`), server rejects active markup in imports (`findActiveMarkup`), CSP blocks inline script | Low |
| Repudiation | Disputed edit | Timestamps only | Accepted |
| Information disclosure | Note body leaks through cache, logs, or a shared link | `Cache-Control: no-store`, no note bodies in logs, private storage, no public share links | Low |
| Denial of service | A 200 KB note or a paste bomb freezes the editor | 200,000 character cap in schema and in the database `check` | Low |
| Elevation of privilege | Stored XSS steals the session | Sanitizer plus CSP plus `script-src-attr 'none'`. Tokens sit in browser storage, so a successful XSS is still serious: the CSP is the backstop, not a guarantee | Medium |

### 4.4 Search proxy

`browser -> /api/search -> PubMed / Europe PMC -> browser`

| Threat | Concrete risk | Control | Residual |
| --- | --- | --- | --- |
| Spoofing | Unauthenticated use of the proxy to burn NCBI quota or use the app as a free API | Bearer token verified server-side before any fetch; per-user limit of 30/min and 600/hour | Low |
| Tampering | User input changes the upstream host, path, or parameters | URL rebuilt from a template (`buildUpstreamUrl`); user text only ever lands in one encoded parameter; origin re-checked before fetch | Low |
| Repudiation | User denies a search | Logs record user id, sources, outcome and a request id. Query text is deliberately not logged | Accepted |
| Information disclosure | The query reveals what the user studies; the user's IP is exposed to NCBI | The proxy hides the user's IP (NCBI sees the Worker). Query text is not logged server-side. NCBI and EBI still see the query from the Worker | Medium, inherent to any search |
| Denial of service | Upstream slow or hostile response stalls the Worker | 8 s timeout, 2 MiB response cap, `redirect: 'error'`, per-source error isolation | Low |
| Elevation of privilege | SSRF to cloud metadata or an internal service | Fixed allowlist of two origins; no user-supplied URL is ever fetched | Low |

### 4.5 File import and upload

| Threat | Concrete risk | Control | Residual |
| --- | --- | --- | --- |
| Spoofing | Upload into another user's folder | Key built as `<verified uid>/<uuid>/<safe name>` (`buildStorageKey`); storage policy re-derives the owner from the first path segment | Low |
| Tampering | Malicious JSON or HTML in an import | zod `strictObject` schema, item and total size caps, active-markup rejection, MIME allowlist | Low |
| Repudiation | Disputed import | Log entry with counts and request id | Accepted |
| Information disclosure | Another user downloads a file | Private bucket, signed URLs with short TTL, `storage.foldername` policy | Low |
| Denial of service | A 50 MB body, or a zip bomb if archive import is added | Streaming cap at 10 MiB for JSON (tested with a 50 MB stream), 25 MiB for uploads, `safeJoin` for archive entries | Low |
| Elevation of privilege | Path traversal in a filename writes outside the user's prefix | `sanitizeFilename` plus `buildStorageKey` plus the storage policy | Low |

## 5. Ranked risk register

Ranked by expected harm to this user, not by theoretical severity.

| # | Risk | Likelihood | Impact | Controls in place | Residual |
| --- | --- | --- | --- | --- | --- |
| 1 | Compromised device or malicious browser extension reads the session and the library | Medium | High | None that hold inside a compromised browser. CSP limits injected script, not extension script | Accepted; mitigated by passkeys, session review, short token life |
| 2 | Email account takeover leads to sign-in (magic link is the identity root) | Low to medium | High | Supabase token TTL, rate limits, no password to reuse | Needs the account hardening in `account-protection.md` |
| 3 | Stored XSS in a note steals the session | Medium without controls | High | Sanitizer on write and render, server-side active-markup rejection, CSP with no inline script | Low |
| 4 | A new table or column ships without RLS | Medium (it is one migration away) | High | `tests/rls.test.ts` fails the build; migration checklist | Low, if the test is kept |
| 5 | Service role key leaks into the bundle, repo, or a log | Low | High | `check-dist-secrets.mjs` in CI, gitleaks, redaction in logs, key only in Cloudflare secrets | Low |
| 6 | Malicious dependency or GitHub Action | Low | High | Dependency allowlist, lockfile, `ignore-scripts`, SHA-pinned actions, dependency review, `npm audit` | Low to medium |
| 7 | Token theft from browser storage (XSS or extension) | Low after CSP | High | No control beyond CSP; `no-store` on HTML and API | Medium, accepted |
| 8 | Search proxy abused for quota or as a free API | Medium without limits | Low | Auth, 30/min and 600/hour per user, IP gate | Low |
| 9 | Bulk read of the whole library through PostgREST by a stolen token | Low | Medium | RLS still scopes it to one user; no app-level limit on `rest/v1` | Medium: add a Cloudflare rate rule |
| 10 | Account enumeration at sign-up (does this email have an account?) | Medium | Low | Magic-link flow returns the same response either way when configured; Supabase does not expose a user list | Low |
| 11 | Loss of the library through a mistake or a deleted project | Medium | High (not a security risk but the same outcome for the user) | Exports, Supabase backups on paid plans | Needs a scheduled export (open item) |
| 12 | Provider-side breach at Supabase or Cloudflare | Very low | High | Encryption at rest, TLS in transit, least privilege | Out of scope, documented |

## 6. Assumptions

- The app stays single-owner. Multi-user sharing, public share links and collaborator invites would invalidate parts of this model: they add an authorization matrix that RLS alone does not cover.
- Supabase Auth is the only identity provider, magic link is the only method, and passwords stay disabled.
- The Worker uses the publishable key plus the caller's JWT for user-scoped work, and the service key only for operations that carry no user input.
- Deployment is Cloudflare Pages, which sets the full header set. GitHub Pages alone cannot (see `public/csp-meta.html`).
- The upstream sources stay PubMed and Europe PMC over HTTPS. Adding a scraper, a book source, or a PDF mirror changes both the legal and the SSRF picture.
- The browser is current: Chrome, Safari or Firefox from the last year.

## 7. What this design cannot defend against

Say these out loud rather than implying the app is safe from everything.

- **A compromised device.** Malware with the user's privileges reads the database through the signed-in browser, screenshots the screen, and reads the keychain. No web control changes that.
- **A malicious or over-privileged browser extension.** Extensions run outside the page's CSP. One with `tabs`/`scripting`/`cookies` permission can read the session and every note.
- **A provider-side breach.** If Supabase or Cloudflare is breached at the infrastructure level, RLS and CSP do not apply.
- **Someone who controls the email inbox.** The magic link is only as strong as the inbox.
- **Phishing of the link itself.** A user who pastes a magic link into a look-alike site hands over a valid session.
- **A determined attacker with the user's unlocked, signed-in device.**
- **Browser or runtime zero-days,** including a CSP bypass in the rendering engine.
- **Legal and ethical exposure** from storing copyrighted lecture material. That is a licensing question, not a security one, and this design does not answer it.
- **Availability.** RLS and CSP protect confidentiality and integrity. Neither keeps the app up if the provider has an outage or the free tier quota runs out.

## 8. Keeping this current

Revisit this document when any of these happen: a new table or endpoint, a new upstream data source, sharing or collaboration is added, the sign-in method changes, a dependency is added that runs in the browser, or a penetration test finding is accepted. The controls it references are tested in `tests/`; if a test is deleted, the corresponding row here is no longer true.
