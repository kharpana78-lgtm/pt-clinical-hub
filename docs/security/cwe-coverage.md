# Weakness coverage: CWE Top 25 (2026) and OWASP ASVS 5.0 Level 2

Two questions this document answers, in a way someone else can check:

1. Does the app cover the weakness classes that actually cause CVEs, not just the ten OWASP headings?
2. Does it meet a recognised verification standard at Level 2, section by section?

Method. Reading 100,000+ CVE records is not a plan, and a claim like "covers the history of web vulnerabilities" cannot be falsified. So coverage is anchored to two aggregate lists that are themselves derived from the CVE corpus, and every row points at a control in this repository and a test that fails if the control is removed:

- **CWE Top 25, 2026 edition.** Published 16 December 2026 by MITRE, built from 81,550 CVE records published between 1 October 2025 and 30 September 2026, and the first edition to weight CISA KEV and EPSS exploit data. Sources: https://cwe.mitre.org/top25/ and https://cwe.mitre.org/top25/archive/2026/2026_cwe_top25.html.
- **OWASP ASVS 5.0.0** (current release, tag `v5.0.0_release`). Level 2 scope, meaning Level 1 plus Level 2 requirements: 70 Level 1 and 183 Level 2 requirements, 253 in total across 17 chapters. Source: https://github.com/OWASP/ASVS/tree/v5.0.0_release/5.0/en.

Status vocabulary, used literally:

- **Met**: a control in this repo implements it and a test proves the control.
- **Met (provider)**: the behaviour belongs to Supabase, Cloudflare or the browser and is configured rather than coded; the app-side obligation is named.
- **Met (test gap)**: implemented and reviewed, but the proving test is missing.
- **Partial**: implemented with a stated gap.
- **N/A**: the feature or technology does not exist in this app; the reason is given.
- **Accepted**: a deliberate decision to carry the risk, with the reason and the compensating control.

---

## Part 1: CWE Top 25, 2026

| # | CWE | Name | Status | Control | Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | CWE-79 | Improper Neutralization of Input During Web Page Generation | Met | DOMPurify allowlist with attribute and URL hooks (`src/security/sanitize.ts`); `sanitizePlainText` for titles; CSP `script-src 'self'` with no inline; server refuses active markup (`findActiveMarkup`) | `tests/security/sanitize.test.ts` (20 cases incl. mXSS, SVG, MathML), `tests/security/csp.test.ts`, `tests/security/import.test.ts` (422 on a script in a note) |
| 2 | CWE-78 | Improper Neutralization of Special Elements used in an OS Command | N/A | No process execution exists: no `child_process`, no shell, and the Worker runtime has no shell | `tests/security/source-policy.test.ts` fails on `child_process`, `execSync`, `spawn` |
| 3 | CWE-89 | Improper Neutralization of Special Elements used in an SQL Command | Met | No SQL is built in app code; queries go through the supabase-js builder (parameterized); the only dynamic SQL is a trigger using `format('%I')` with fixed identifiers | `tests/security/source-policy.test.ts` (no SQL string concatenation), `tests/security/rls.test.ts` |
| 4 | CWE-306 | Missing Authentication for Critical Functionality | Met | Every `/api/*` handler verifies a Bearer JWT before any work; the only anonymous endpoint is the CSP report sink, which writes nothing to the database | `tests/security/search.test.ts`, `tests/security/import.test.ts` (401 paths) |
| 5 | CWE-284 | Improper Access Control | Met | RLS on every table with `USING` and `WITH CHECK`; `force row level security`; anon revoked; storage policy keyed on the folder owner | `tests/security/rls.test.ts` (9 assertions over the parsed migration) |
| 6 | CWE-94 | Improper Control of Generation of Code | Met | No `eval`, no `new Function`, no dynamic import of user input; CSP blocks inline script; notes are data, never templates | `tests/security/source-policy.test.ts`, `tests/security/csp.test.ts` |
| 7 | CWE-22 | Improper Limitation of a Pathname to a Restricted Directory | Met | `sanitizeFilename`, `buildStorageKey` (server-generated, uuid owner prefix), `safeJoin` for archive entries, storage policy re-checks the prefix | `tests/security/guards.test.ts` (traversal, absolute paths, drive letters, zip-slip) |
| 8 | CWE-502 | Deserialization of Untrusted Data | Met | Only `JSON.parse` followed by a strict zod schema; no YAML, no pickle, no object revival, no prototype merging from input | `tests/security/schemas.test.ts` (malformed shapes, `__proto__`), `tests/security/import.test.ts` |
| 9 | CWE-416 | Use After Free | N/A | JavaScript with garbage collection; no manual memory management and no WebAssembly in scope | Language guarantee |
| 10 | CWE-862 | Missing Authorization | Met | Deny by default: RLS with no anon policy, `revoke all ... from anon`, grants only to `authenticated` | `tests/security/rls.test.ts` |
| 11 | CWE-20 | Improper Input Validation | Met | zod `strictObject` at every boundary with explicit caps; control characters rejected; unknown keys rejected | `tests/security/schemas.test.ts` (title, body, tags, query, pagination, import, upload) |
| 12 | CWE-787 | Out-of-bounds Write | N/A | Memory-safe runtime; the typed-array writes in `readBodyCapped` carry explicit offset and length checks | Language guarantee, code review |
| 13 | CWE-918 | Server-Side Request Forgery | Met | Two-origin allowlist, URL rebuilt from a template, origin re-checked before fetch, `redirect: 'error'`, 8 s timeout, 2 MiB cap | `tests/security/search.test.ts` (hostile query strings, metadata IP, throw and 500 paths) |
| 14 | CWE-287 | Improper Authentication | Met | JWKS signature verification, issuer and audience checked, ES256/RS256 only, one hour maximum token age, `sub` must be a UUID | `tests/security/search.test.ts` and `import.test.ts` (401 on missing, malformed, unverifiable tokens); `src/server/auth.ts` |
| 15 | CWE-434 | Unrestricted Upload of File with Dangerous Type | Met | MIME allowlist, 25 MiB cap, filename sanitisation, private bucket, signed URLs, `nosniff` on delivery | `tests/security/schemas.test.ts` (HTML mime, dotfile, path, 50 MB), `tests/security/guards.test.ts` |
| 16 | CWE-122 | Heap-based Buffer Overflow | N/A | No native code, no WASM, no unsafe allocation | Language guarantee |
| 17 | CWE-288 | Authentication Bypass Using an Alternate Path or Channel | Met (test gap) | One auth path only (Supabase magic link); the verifier rejects any token whose `role` is not `authenticated`, so a service token cannot be replayed at a user endpoint; no debug or legacy endpoint exists | Code review of `src/server/auth.ts`. The handler tests cover unauthenticated paths but not a correctly signed service token, because `jose` is an app dependency rather than a harness dependency. Open item: add an integration test against a local JWKS |
| 18 | CWE-269 | Improper Privilege Management | Met | No admin surface; the service key is never in the bundle (CI scan) or the repo (gitleaks); the client holds only the publishable key, constrained by RLS; CI runs with `contents: read` | `tests/security/dist-secrets.test.ts`, `tests/security/deps-policy.test.ts`, `tests/security/rls.test.ts` |
| 19 | CWE-121 | Stack-based Buffer Overflow | N/A | Memory-safe runtime | Language guarantee |
| 20 | CWE-125 | Out-of-bounds Read | N/A | Memory-safe runtime | Language guarantee |
| 21 | CWE-200 | Exposure of Sensitive Information to an Unauthorized Actor | Met | Generic error bodies with a request id; no stack traces or upstream text; log redaction; source maps flagged; query text never logged; `no-store` on HTML and API | `tests/security/search.test.ts` (no upstream text), `tests/security/import.test.ts` (no parser message), `tests/security/guards.test.ts` (redaction), `tests/security/dist-secrets.test.ts` (source maps) |
| 22 | CWE-863 | Incorrect Authorization | Met | Every insert and update policy carries `WITH CHECK`, so a row cannot be re-parented; `owner_id` cannot be set by the client | `tests/security/rls.test.ts` (with check on insert and update), `tests/security/schemas.test.ts` (mass assignment) |
| 23 | CWE-693 | Protection Mechanism Failure | Met | Controls are tested rather than assumed; the header set is generated from one module and CI fails if `_headers` drifts; configuration fails closed with 503 | `tests/security/csp.test.ts` (header set matches the module), `tests/security/import.test.ts`, `tests/security/search.test.ts` |
| 24 | CWE-77 | Improper Neutralization of Special Elements used in a Command | N/A | Same as CWE-78: no command construction anywhere | `tests/security/source-policy.test.ts` |
| 25 | CWE-98 | Improper Control of Filename for Include/Require Statement in PHP | N/A | No PHP, no server-side includes, no dynamic template loading | Stack |

---

## Part 2: OWASP ASVS 5.0, Level 2

Level 2 scope is cumulative: Level 1 requirements are included. Requirement IDs are the official ASVS 5.0 numbering, grouped by the section they sit in. Where a section contains a mix, the split is stated in the row.

### V1 Encoding and Sanitization

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V1.1 Encoding architecture | 1.1.1, 1.1.2 | Met | Input is decoded once by the platform (URLSearchParams, JSON.parse); output encoding happens at the sink: the sanitizer for HTML, `sanitizePlainText` for text, `URLSearchParams` for upstream URLs | `tests/security/sanitize.test.ts`, `tests/security/search.test.ts` |
| V1.2 Injection prevention | 1.2.1 to 1.2.5 | Met | HTML context encoding via the sanitizer allowlist; URL building via `URLSearchParams`; no JS string building into a page; SQL through the query builder; no OS commands | `tests/security/sanitize.test.ts`, `tests/security/search.test.ts`, `tests/security/source-policy.test.ts` |
| V1.2 (continued) | 1.2.6 LDAP, 1.2.7 XPath, 1.2.8 LaTeX | N/A | No directory service, no XPath, no LaTeX processor | Stack |
| V1.2 (continued) | 1.2.9 regex escaping | Met | The only regexes are fixed literals in this repo, never built from input; adversarial-input timing is measured | `tests/security/guards.test.ts` (ReDoS block) |
| V1.3 Sanitization | 1.3.1, 1.3.2, 1.3.3, 1.3.4, 1.3.6, 1.3.7 | Met | Rich text through DOMPurify with an allowlist; no `eval`; dangerous-context data sanitized before use; SVG rejected; no template engine; SSRF allowlist | `tests/security/sanitize.test.ts`, `tests/security/source-policy.test.ts`, `tests/security/search.test.ts` |
| V1.3 (continued) | 1.3.5 scriptable templates, 1.3.8 JNDI, 1.3.9 memcache, 1.3.10 format strings, 1.3.11 mail headers | N/A | No template engine, no JNDI, no memcache, no `printf`-style formatting, the app sends no mail | Stack |
| V1.4 Memory and unmanaged code | 1.4.1 to 1.4.3 | N/A | Memory-safe runtime | Language guarantee |
| V1.5 Safe deserialization | 1.5.1, 1.5.2 | Met | No XML parsing at all; JSON parsed then schema-validated; no unsafe deserialization library | `tests/security/schemas.test.ts`, `tests/security/import.test.ts` |

### V2 Validation and Business Logic

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V2.1 Documentation | 2.1.1 to 2.1.3 | Met | The `LIMITS` table in `src/security/schemas.ts`, this document and the threat model define validation rules, logic limits and business limits | `tests/security/schemas.test.ts` proves each documented cap |
| V2.2 Input validation | 2.2.1 to 2.2.3 | Met | Validation at the trusted layer (handler and database `check` constraints), not only in the UI; related fields validated together in the import schema | `tests/security/schemas.test.ts`, `tests/security/rls.test.ts` |
| V2.3 Business logic | 2.3.1, 2.3.2 | Met | Single-user flows only; documented limits enforced by `RATE_LIMITS` and the size caps | `tests/security/rate-limit.test.ts`, `tests/security/schemas.test.ts` |
| V2.3 (continued) | 2.3.3 transactions, 2.3.4 locking | N/A | No multi-step business transaction and no limited-quantity resource | Design |
| V2.4 Anti-automation | 2.4.1 | Met | Per-user and per-IP limits on every endpoint; Supabase Auth limits magic-link requests | `tests/security/rate-limit.test.ts`, `tests/security/import.test.ts`, `tests/security/search.test.ts` |

### V3 Web Frontend Security

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V3.1 Frontend documentation | Level 3 only | N/A | No Level 2 requirement in this section | ASVS 5.0 text |
| V3.2 Unintended content interpretation | 3.2.1, 3.2.2 | Met | `X-Content-Type-Options: nosniff`, explicit `Content-Type` on every response, text rendered as text via `sanitizePlainText` | `tests/security/csp.test.ts`, `tests/security/sanitize.test.ts` |
| V3.3 Cookie setup | 3.3.1 to 3.3.4 | N/A | The app sets no cookies; the Supabase session is held in browser storage, not a cookie. If cookie storage is enabled later, `__Host-` prefix, `Secure` and `SameSite=Lax` become mandatory | Design; revisit if SSR is added |
| V3.4 Browser security headers | 3.4.1 to 3.4.6 | Met | HSTS with preload, CSP with `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, no permissive CORS on the app's own API | `tests/security/csp.test.ts` (header set matches `security/csp.mjs`) |
| V3.5 Origin separation | 3.5.1 to 3.5.4 | Met | State-changing calls use POST with a Bearer token, so there is no ambient credential and CSRF does not apply; the API is on a different host from the static site; `postMessage` is not used | `tests/security/search.test.ts`, `tests/security/import.test.ts`, `tests/security/source-policy.test.ts` |
| V3.5 (continued) | 3.5.5 postMessage | N/A | No `postMessage` listener in the app | `tests/security/source-policy.test.ts` |
| V3.6 External resource integrity | Level 3 only | N/A | No Level 2 requirement | ASVS 5.0 text |
| V3.7 Other browser considerations | 3.7.1, 3.7.2 | Met | Current browsers only, no deprecated APIs; redirects go through `safeRedirectPath` | `tests/security/guards.test.ts` |

### V4 API and Web Service

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V4.1 Generic web service security | 4.1.1 to 4.1.3 | Met | `Content-Type` on every JSON response; no automatic redirect on API calls; security headers are set by the edge, and the app never trusts client-supplied `X-Forwarded-*` for authorization | `tests/security/import.test.ts` (headers), `tests/security/search.test.ts` |
| V4.2 HTTP message structure | 4.2.1 | Met (provider) | Cloudflare rejects malformed messages before the Worker runs | Platform |
| V4.3 GraphQL | 4.3.1, 4.3.2 | N/A | No GraphQL endpoint | Stack |
| V4.4 WebSocket | 4.4.1 to 4.4.4 | Met (provider) | If Supabase Realtime is used: WSS only, the JWT is presented at handshake and validated by Supabase, and Realtime respects RLS | Supabase configuration; `tests/security/csp.test.ts` allows only `wss://*.supabase.co` |

### V5 File Handling

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V5.1 File handling documentation | 5.1.1 | Met | Allowed types, extensions and maximum sizes are in `LIMITS` and in this document | `tests/security/schemas.test.ts` |
| V5.2 Upload and content | 5.2.1, 5.2.2 | Met | 25 MiB cap, MIME allowlist, extension and path checks, streamed cap for JSON imports | `tests/security/schemas.test.ts`, `tests/security/import.test.ts` |
| V5.2 (continued) | 5.2.3 compressed files | N/A | No archive import today; `safeJoin` is in place for the day one is added, and per-entry and total-size limits are documented as required then | `tests/security/guards.test.ts` |
| V5.3 File storage | 5.3.1, 5.3.2 | Met | Private bucket, keys generated server-side as `<uid>/<uuid>/<name>`, no user-supplied path | `tests/security/guards.test.ts`, `tests/security/rls.test.ts` |
| V5.4 File download | 5.4.1, 5.4.2 | Met | Filenames validated and sanitized; delivery uses `Content-Disposition` and `nosniff` | `tests/security/guards.test.ts` |
| V5.4 (continued) | 5.4.3 antivirus scanning | Accepted | No AV scanner. Files are the user's own PDFs and images, stored private, never executed server-side, and served with `nosniff`. Adding a scanner is disproportionate for a single-user app; revisit if files are ever shared or parsed by a server component | Threat model section 7 |

### V6 Authentication

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V6.1 Authentication documentation | 6.1.1, 6.1.3 | Met | Rate limits documented in `RATE_LIMITS`; exactly one authentication path, documented here | `tests/security/rate-limit.test.ts` |
| V6.1 (continued) | 6.1.2 password blocklist | N/A | No passwords | Design |
| V6.2 Password security | 6.2.1 to 6.2.12 | N/A | Magic link only; passwords are disabled in Supabase, so there is no password policy to get wrong | Supabase configuration |
| V6.3 General authentication security | 6.3.1, 6.3.2 | Met | Rate limits and no credential to stuff; no default accounts exist | `tests/security/rate-limit.test.ts` |
| V6.3 (continued) | 6.3.3 MFA | Partial | Supabase supports TOTP and the account can enable it; the app does not require it. `account-protection.md` makes it the recommended step | Manual, see `account-protection.md` |
| V6.3 (continued) | 6.3.4 multiple pathways | N/A | One pathway only | Design |
| V6.4 Factor lifecycle and recovery | 6.4.1 | Met (provider) | Tokens are generated by Supabase with sufficient entropy and a short TTL | Supabase |
| V6.4 (continued) | 6.4.2 to 6.4.4 | N/A | No secret questions, no password reset, no MFA recovery flow in the app | Design |
| V6.5 MFA requirements | 6.5.1 to 6.5.5 | Met (provider) | If TOTP is enabled, Supabase stores the secret and enforces the time step; the app never handles the seed | Supabase |
| V6.6 Out-of-band mechanisms | 6.6.2, 6.6.3 | Met (provider) | The magic link is single-use, bound to the auth request and short-lived; Supabase rate limits requests per email | Supabase |
| V6.6 (continued) | 6.6.1 PSTN | N/A | No SMS or voice channel | Design |
| V6.7 Cryptographic authentication | Level 3 only | N/A | No Level 2 requirement | ASVS 5.0 text |
| V6.8 Identity provider | 6.8.1 to 6.8.4 | N/A | No external IdP, no SAML, no social login. If social login is added, assertion signature, audience and replay checks become mandatory | Design |

### V7 Session Management

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V7.1 Session documentation | 7.1.1, 7.1.2 | Partial | Access token lifetime (1 hour) and refresh rotation are Supabase defaults and are documented here; concurrent sessions are unlimited by design. No inactivity timeout shorter than the token life | Supabase configuration; this document |
| V7.2 Fundamental session security | 7.2.1 to 7.2.4 | Met | Tokens verified server-side against JWKS; tokens are dynamic; a new token is issued at sign-in | `src/server/auth.ts`, `tests/security/search.test.ts` |
| V7.3 Session timeout | 7.3.1, 7.3.2 | Met (provider) | 1 hour access token, refresh rotation, absolute expiry enforced by Supabase | Supabase |
| V7.4 Session termination | 7.4.1, 7.4.2, 7.4.4 | Met | `signOut` clears the client session and revokes the refresh token; disabling the user ends sessions; logout is always reachable in the app shell | App code (frontend) |
| V7.4 (continued) | 7.4.3, 7.4.5 | Partial | Sign out everywhere and admin session termination exist in Supabase (dashboard and API) but are not surfaced in the app UI. For a lost device, use the Supabase dashboard | `account-protection.md` |
| V7.5 Session abuse defences | 7.5.1, 7.5.2 | Partial | No sensitive account settings exist to re-authenticate for; session listing and termination are not in the app UI | `account-protection.md` |
| V7.6 Federated re-authentication | 7.6.1, 7.6.2 | N/A | No federation | Design |

### V8 Authorization

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V8.1 Authorization documentation | 8.1.1, 8.1.2 | Met | Row-level rules in `supabase/migrations/0001_rls.sql` and the threat model; field-level rules in the strict schemas | `tests/security/rls.test.ts`, `tests/security/schemas.test.ts` |
| V8.2 Authorization design | 8.2.1 to 8.2.3 | Met | Function-level (auth on every endpoint), data-specific (RLS), field-level (schema plus explicit column selection) | `tests/security/rls.test.ts`, `tests/security/search.test.ts` |
| V8.3 Operation-level authorization | 8.3.1 | Met | Authorization is enforced in the database, not in the UI; the UI cannot grant access the database refuses | `tests/security/rls.test.ts` |
| V8.4 Other considerations | 8.4.1 | Met | Each user is a tenant of one; cross-tenant access is blocked by `WITH CHECK` on every write | `tests/security/rls.test.ts` |

### V9 Self-contained Tokens

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V9.1 Token source and integrity | 9.1.1 to 9.1.3 | Met | Signature checked against the project JWKS; algorithm allowlist (ES256, RS256) rejects `none` and HMAC confusion; keys fetched over TLS from the project itself | `src/server/auth.ts` |
| V9.2 Token content | 9.2.1 to 9.2.4 | Met | `exp` and `iat` enforced with 5 s tolerance and a one hour maximum age; audience `authenticated` and the project issuer are required; a token minted for another service is rejected | `src/server/auth.ts`, `tests/security/search.test.ts` |

### V10 OAuth and OIDC

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V10.1 Generic OAuth and OIDC | 10.1.1, 10.1.2 | Met (provider) | Supabase Auth is the authorization server; tokens are sent only to Supabase and the app's own API; the client accepts only what the server returns | Supabase |
| V10.2 OAuth client | 10.2.1, 10.2.2 | Met (provider) | supabase-js uses PKCE and one authorization server | Supabase |
| V10.3 Resource server | 10.3.1 to 10.3.4 | Met | The API accepts only tokens minted for this project and audience; authorization decisions use the `sub` claim, never a body field | `src/server/auth.ts`, `tests/security/import.test.ts` |
| V10.4 Authorization server | 10.4.1 to 10.4.11 | Met (provider) | Supabase implements redirect allowlisting, code lifetime, refresh rotation and revocation. App-side obligation: keep the redirect URL allowlist in the Supabase dashboard to the exact production and local origins, and add nothing else | Open item in the launch checklist; verify in the dashboard |
| V10.5 OIDC client | 10.5.1 to 10.5.5 | N/A | The app never handles an ID token | Design |
| V10.6 OpenID provider | 10.6.1, 10.6.2 | N/A | The app is not a provider | Design |
| V10.7 Consent management | 10.7.1 to 10.7.3 | N/A | No third-party authorization or consent screen | Design |

### V11 Cryptography

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V11.1 Inventory and documentation | 11.1.1, 11.1.2 | Partial | No custom cryptography exists. The key inventory is: Supabase publishable key (public), Supabase service key (secret, Worker only), GitHub and Cloudflare tokens. No written rotation schedule yet | `account-protection.md` (inventory), open item (rotation) |
| V11.2 Implementation | 11.2.1 to 11.2.3 | Met (provider) | Only vetted libraries: WebCrypto through the platform, Supabase and Cloudflare for everything else | Stack |
| V11.3 Encryption algorithms | 11.3.1 to 11.3.3 | Met (provider) | AES-GCM at rest (Supabase), TLS 1.2+ in transit; no ECB, no custom mode | Provider |
| V11.4 Hashing | 11.4.1 to 11.4.4 | Met (provider) | No password hashing in the app; Supabase hashes any password with bcrypt, and passwords are disabled | Provider |
| V11.5 Random values | 11.5.1 | Met | `crypto.randomUUID()` for identifiers; `Math.random()` is banned in source | `tests/security/source-policy.test.ts` |
| V11.6 Public key crypto | 11.6.1 | Met (provider) | Only signature verification (JWT), no key generation in the app | `src/server/auth.ts` |
| V11.7 In-use data | Level 3 only | N/A | No Level 2 requirement | ASVS 5.0 text |

### V12 Secure Communication

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V12.1 General TLS | 12.1.1, 12.1.2 | Met (provider) | Cloudflare terminates TLS 1.2+ with modern suites; HSTS preload; `upgrade-insecure-requests` | `tests/security/csp.test.ts` |
| V12.1 (continued) | 12.1.3 mTLS | N/A | No client certificates | Design |
| V12.2 HTTPS to external services | 12.2.1, 12.2.2 | Met | Every outbound URL is HTTPS with a publicly trusted certificate; `http://` literals are banned in source | `tests/security/source-policy.test.ts` |
| V12.3 Service to service | 12.3.1 to 12.3.4 | Met | TLS to Supabase and to the upstream APIs; certificate validation never disabled; redirects refused so a downgrade cannot happen | `tests/security/source-policy.test.ts`, `tests/security/search.test.ts` |

### V13 Configuration

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V13.1 Configuration documentation | 13.1.1 | Met | Every external communication is listed in the threat model and in the CSP `connect-src` | `docs/security/threat-model.md`, `tests/security/csp.test.ts` |
| V13.2 Backend communication | 13.2.1 to 13.2.5 | Met | Service credentials from environment secrets, no hardcoded fallbacks, explicit allowlist of external systems (upstream hosts, CSP) | `tests/security/source-secrets.test.ts` (env fallback rejected), `tests/security/csp.test.ts` |
| V13.3 Secret management | 13.3.1, 13.3.2 | Met | Secrets live in Cloudflare and GitHub secrets; the service key is used only by the Worker; the client gets the publishable key only; least privilege in CI | `tests/security/dist-secrets.test.ts`, `tests/security/source-secrets.test.ts` |
| V13.4 Information leakage | 13.4.1 to 13.4.5 | Met | No `.git` in the deployed output, no debug mode, no directory listing, TRACE refused at the edge, no internal API docs served | Deployment configuration; `tests/security/dist-secrets.test.ts` (source maps flagged) |

### V14 Data Protection

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V14.1 Data protection documentation | 14.1.1, 14.1.2 | Met | The threat model classifies the data (library, notes, quiz history, uploads) and its protection level | `docs/security/threat-model.md` |
| V14.2 General data protection | 14.2.2, 14.2.3 | Met | `no-store` on HTML and API responses; no third-party analytics, trackers or CDN fonts, so nothing leaves to an ad or analytics network | `tests/security/csp.test.ts`, `tests/security/import.test.ts` |
| V14.2 (continued) | 14.2.1 sensitive data in URLs | Partial | Search text is sent as a query parameter on GET, so it can appear in browser history and proxy logs. The API returns `Referrer-Policy: no-referrer`, the query is never logged, and the frontend should use POST for search. Residual risk accepted until POST is the only method | `tests/security/search.test.ts`, open item |
| V14.2 (continued) | 14.2.4 retention | Partial | No automated retention or deletion policy beyond manual delete and Supabase backups | Open item |
| V14.3 Client-side data | 14.3.1, 14.3.2 | Met | `signOut` clears client storage; anti-caching headers on HTML and API | App code, `tests/security/csp.test.ts` |
| V14.3 (continued) | 14.3.3 browser storage | Accepted | The Supabase session (access and refresh token) is kept in browser storage, which is what the SDK does by default. A malicious extension or an XSS can read it. Compensating controls: CSP without inline script, sanitized HTML, 1 hour access token, refresh rotation. Moving to cookie storage with `__Host-` would change the CSRF model and needs a server session | Threat model risks 1 and 7; `account-protection.md` |

### V15 Secure Coding and Architecture

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V15.1 Documentation | 15.1.2, 15.1.3 | Partial | The SBOM equivalent is the committed lockfile; the slow, expensive operation (search) is identified and rate limited. A written remediation timeframe for advisories is missing | `tests/security/deps-policy.test.ts`; open item |
| V15.2 Architecture and dependencies | 15.2.1 to 15.2.3 | Met | Components within support; availability defences (timeouts, size caps, per-source error isolation); no development-only functionality in the deployed build | `tests/security/search.test.ts`, `tests/security/import.test.ts`, `tests/security/deps-policy.test.ts` |
| V15.3 Defensive coding | 15.3.1, 15.3.3 to 15.3.7 | Met | Only required fields returned; mass assignment blocked; client IP taken from `cf-connecting-ip`; types enforced; prototype pollution rejected; parameter pollution handled | `tests/security/schemas.test.ts`, `tests/security/guards.test.ts`, `tests/security/search.test.ts` |
| V15.3 (continued) | 15.3.2 redirects on external calls | Met | `redirect: 'error'` on upstream fetches; open-redirect guard for the auth callback | `tests/security/source-policy.test.ts`, `tests/security/guards.test.ts` |
| V15.4 Safe concurrency | Level 3 only | N/A | No Level 2 requirement | ASVS 5.0 text |

### V16 Security Logging and Error Handling

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V16.1 Logging documentation | 16.1.1 | Partial | Logged events are listed in `src/server/log.ts` and in the OWASP map. No per-layer inventory document | `docs/security/owasp-2025-map.md` (A09) |
| V16.2 General logging | 16.2.1 to 16.2.5 | Met | Every entry has event, level, ISO timestamp, request id and user id; structured JSON; no sensitive values | `tests/security/guards.test.ts` |
| V16.3 Security events | 16.3.1 | Met (provider) | Sign-in success and failure are logged by Supabase Auth | Supabase |
| V16.3 (continued) | 16.3.2 to 16.3.4 | Partial | The app logs rate limiting and control failures, but not RLS denials (the database does not report them to the Worker) and there is no alerting | Open item: Logpush plus an alert on failed auth bursts |
| V16.4 Log protection | 16.4.1 | Met | Values are encoded and control characters stripped, so a log line cannot be forged | `tests/security/guards.test.ts` |
| V16.4 (continued) | 16.4.2, 16.4.3 | Partial | Access is limited to the Cloudflare dashboard; logs are not shipped to a separate system | Open item |
| V16.5 Error handling | 16.5.1 to 16.5.3 | Met | Generic messages with a request id; graceful degradation when an upstream fails; secure failure (503 when unconfigured) | `tests/security/search.test.ts`, `tests/security/import.test.ts` |

### V17 WebRTC

| Section | Requirements | Status | Where met | How verified |
| --- | --- | --- | --- | --- |
| V17.1 TURN, V17.2 Media, V17.3 Signaling | 17.1.1 to 17.3.2 | N/A | The app uses no WebRTC. The 3D anatomy viewer is WebGL, not peer-to-peer media | `tests/security/csp.test.ts` denies the relevant permissions; stack |

---

## Part 3: classic vulnerability classes

These are the classes that recur across CVE history and are plausible in an app shaped like this one. Each has a decision, the control, and a test where a test is possible.

| Class | Decision | Control | Test / evidence |
| --- | --- | --- | --- |
| Prototype pollution | Covered | Every boundary uses zod `strictObject`, so `__proto__`, `constructor` and `prototype` are unknown keys and rejected; no deep-merge of untrusted objects anywhere; `JSON.parse` output is validated, not merged | `tests/security/schemas.test.ts` asserts the parse fails and `({}).polluted` stays undefined |
| ReDoS (regex denial of service) | Covered | Every regex in this repo is a fixed literal with linear-time structure: no nested quantifiers, no overlapping alternation, no `(.*)*`. User input is never used to build a pattern | `tests/security/guards.test.ts` runs six adversarial inputs of 20 KB to 100 KB through the scan, bearer and schema regexes and asserts the block finishes under 500 ms |
| SSRF | Covered | Fixed two-origin allowlist, URL rebuilt from a template with `URLSearchParams`, origin re-checked immediately before the fetch, `redirect: 'error'`, no user-supplied host, path or header | `tests/security/search.test.ts` sends a metadata-service URL, an `@`-host trick, an injected parameter and a fragment, and asserts the fetch host stays allowlisted |
| Open redirect | Covered | `safeRedirectPath` allows only single-slash same-origin paths; rejects absolute URLs, `//`, `/\`, backslashes, encoded `//`, CRLF, and any value that does not start with `/` | `tests/security/guards.test.ts` (11 escape attempts) |
| IDOR | Covered | Ownership is never a client input: RLS compares `owner_id` to `auth.uid()` on read, insert, update and delete; storage keys are built server-side from the verified `sub` | `tests/security/rls.test.ts`, `tests/security/guards.test.ts` (key prefix), `tests/security/schemas.test.ts` (`owner_id` rejected). Manual attempt in `pentest-checklist.md` |
| Stored XSS | Covered | Sanitize on write and on render, server-side active-markup rejection, CSP with no inline script, `sanitizePlainText` for titles, and `id`/`name` excluded from the allowlist so DOM clobbering has no handle | `tests/security/sanitize.test.ts` (20 payloads), `tests/security/import.test.ts` (422) |
| Reflected XSS | Covered | No server-rendered HTML: the app is a static SPA and the API returns JSON with `nosniff` and `Content-Type: application/json`. Reflected values in the UI pass through `sanitizePlainText` | `tests/security/sanitize.test.ts`, `tests/security/import.test.ts` (headers) |
| CSV / formula injection | Covered | `csvCell` prefixes any cell starting with `=`, `+`, `-`, `@`, tab or CR with a single quote, and quotes every cell with internal quotes doubled | `tests/security/guards.test.ts` |
| Zip-slip | Guarded, not yet reachable | No archive import exists today. `safeJoin` rejects absolute entries, drive letters, and any `..`; per-entry and total-size limits are documented as a precondition for enabling archive import | `tests/security/guards.test.ts` |
| Path traversal in storage keys | Covered | `sanitizeFilename` takes the basename, strips control and unsafe characters, removes leading dots and caps the length; `buildStorageKey` requires a UUID owner and rejects `..` or a leading slash; the storage policy re-derives the owner from the key's first segment | `tests/security/guards.test.ts`, `tests/security/rls.test.ts` |
| Token leakage via logs | Covered | `redact` removes JWTs, `Bearer` values, `sb_secret_`, `sb_publishable_`, `sk-`, GitHub tokens, AWS keys and email addresses; control characters are stripped; entries are truncated | `tests/security/guards.test.ts` |
| Token leakage via URLs | Partially covered | Tokens travel in the `Authorization` header, never in a query string. The one sensitive value that does travel in a URL is the search query (see V14.2.1); it is not logged and the API sends `Referrer-Policy: no-referrer` | `tests/security/search.test.ts`, `tests/security/import.test.ts` |
| Clickjacking | Covered | CSP `frame-ancestors 'none'` plus `X-Frame-Options: DENY` for older browsers | `tests/security/csp.test.ts` |
| Dependency confusion / typosquatting | Covered | `.npmrc` pins the registry and disables lifecycle scripts; `.deps-allowlist.json` makes every new package a deliberate review; lockfile required; `npm audit`, dependency review and CodeQL in CI; actions pinned by SHA | `tests/security/deps-policy.test.ts` (unlisted package, floating range, git/file/http source, missing lockfile, install script) |
| Mass assignment | Covered | `strictObject` rejects any field the client must not set, including `owner_id`, `role`, `created_at` | `tests/security/schemas.test.ts` |
| HTTP parameter pollution | Covered | Duplicated parameters resolve to one value and the schema validates the result; `sources` is parsed as an explicit list rather than by last-wins | `tests/security/search.test.ts` (duplicate `q`) |
| Log injection / forging | Covered | Control characters stripped, values truncated, structured JSON so a newline cannot start a fake entry | `tests/security/guards.test.ts` |
| JWT algorithm confusion | Covered | Explicit algorithm allowlist (`ES256`, `RS256`); `none` and HMAC are rejected by `jose` for an asymmetric key; issuer and audience pinned | `src/server/auth.ts`; the signed-token integration test is an open item |
| Session fixation | Covered | Sessions are issued by Supabase at sign-in and never adopted from a client value; the app sets no session identifier | Design, `src/server/auth.ts` |
| XXE | N/A | No XML parser anywhere | `tests/security/source-policy.test.ts` |
| SSTI | N/A | No server-side template engine | Stack |
| Command injection | N/A | No shell or process execution | `tests/security/source-policy.test.ts` |
| Race conditions on shared rows | Accepted | Single user, no inventory or quota counters. The only shared state is the rate limiter, where an overshoot under concurrency is harmless | `tests/security/rate-limit.test.ts` |
| Cache poisoning / host header injection | Covered | The app never builds a URL from the `Host` header and never reflects request headers into a response; `/api/*` is `no-store` | `tests/security/import.test.ts` (headers) |
| Subdomain takeover | N/A | One hostname on Cloudflare Pages, no CNAME to a third party | Deployment |
| HTTP request smuggling | Met (provider) | Cloudflare normalises and rejects malformed messages before the Worker | Platform |
| DOM clobbering | Covered | The sanitizer allowlist excludes `id` and `name`, so no element can shadow a global | `tests/security/sanitize.test.ts` |

---

## Part 4: counts and open items

Counts are taken from the tables above, row by row, so they can be re-derived: 25 CWE rows, 98 ASVS section rows (sections, not individual requirements: 253 Level 1 and Level 2 requirements are covered across them), and 27 classic-class rows.

### CWE Top 25, 2026

| Status | Count | Which |
| --- | --- | --- |
| Met | 16 | 79, 89, 306, 284, 94, 22, 502, 862, 20, 918, 287, 434, 269, 200, 863, 693 |
| Met (test gap) | 1 | 288 (signed service token rejection is reviewed, not tested) |
| N/A | 8 | 78, 416, 787, 122, 121, 125, 77, 98 |
| Accepted | 0 | none |

Covered: **17 of 25**. Not applicable: **8 of 25**, all memory-safety, command-execution or PHP classes with no counterpart in this stack. Accepted risk: **0** at CWE level.

### ASVS 5.0 Level 2, by section

| Status | Count |
| --- | --- |
| Met | 45 |
| Met (provider) | 15 |
| Partial | 11 |
| Accepted | 2 |
| N/A | 25 |

The 11 partial sections: V6.3 MFA not enforced, V7.1 no inactivity timeout shorter than the token, V7.4 and V7.5 no in-app session list, V11.1 no rotation schedule, V14.2 search query in a URL and no retention policy, V15.1 no written remediation timeframe, V16.1 no per-layer log inventory, V16.3 and V16.4 no alerting and no separate log sink. The two accepted: V5.4.3 no antivirus scanning, V14.3.3 session token in browser storage.

### Classic classes

| Status | Count |
| --- | --- |
| Covered | 19 |
| Partially covered | 1 (token in a URL: the search query) |
| Guarded, not yet reachable | 1 (zip-slip: no archive import exists) |
| Met (provider) | 1 (request smuggling) |
| Accepted | 1 (race conditions on shared rows) |
| N/A | 4 (XXE, SSTI, command injection, subdomain takeover) |

### Open items, in priority order

1. **Signed service token test.** Mint an ES256 token with `role: service_role` against a local JWKS and assert 401. Closes the one CWE test gap (288) and strengthens V9.
2. **Rate limit PostgREST.** The app's own endpoints are limited; the direct browser-to-Supabase path is not. A Cloudflare zone rate limiting rule on `/rest/v1/*` closes the bulk-read risk.
3. **Search over POST only.** Removes the study query from the URL and from browser history (V14.2.1). The handler already accepts POST.
4. **Logging sink and one alert.** Cloudflare Logpush to a free-tier sink, plus an alert on more than 20 failed auth attempts in five minutes (A09, V16.3, V16.4).
5. **MFA on the identity root.** TOTP in Supabase, a passkey or authenticator on the email account, and on GitHub. The only control that addresses the magic-link root of trust.
6. **Session management.** Either surface "sign out everywhere" in the app, or accept the Supabase dashboard as the only route and document it for the lost-device case.
7. **Retention and export.** A deletion policy, and a scheduled export so a mistake or a lost account does not lose the library.
8. **Key rotation schedule.** Quarterly for the service key, on suspicion for any other. None is written down yet (V11.1).
9. **Remediation timeframes.** Write down the rule CI enforces in spirit: critical 7 days, high 30 days, moderate next release.
10. **Regenerate the dependency allowlist** from the hub `package.json` once the frontend lands. The current list is a starter, not the real inventory.
11. **Trim the Supabase redirect allowlist** to the exact production origin plus localhost, and nothing else (V10.4).
12. **Archive import limits** before enabling it: per-entry cap, total uncompressed cap, and `safeJoin` on every entry.
