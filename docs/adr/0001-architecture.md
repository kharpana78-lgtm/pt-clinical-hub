# ADR 0001: PT Clinical Hub architecture

## Context

A single user (a physical therapy student) needs a clinical reference that works on
an iPad, online and offline, in English and Arabic, with no account and no server.
It has to be good enough to replace scattered notes and PDFs, and it must not lie
about what it does not have.

## Decisions

**1. React + Vite + TypeScript strict, Tailwind, no UI kit.**
The screen is dense and custom (split view, RTL, term lock). A component library
would fight the layout and the RTL flip. Tailwind with CSS variables gives a calm
palette and dark mode without a theme dependency.

**2. Storage behind an adapter: IndexedDB, localStorage fallback.**
IndexedDB is the right home for library, notes, progress and the search cache.
But `file://` in some browsers throws on `indexedDB.open`, and the single-file build
must not break. `storage.ts` probes IndexedDB once and falls back to a
localStorage-backed implementation of the same interface. The library screen shows
which backend is live.

**3. Search returns a discriminated result, not a promise of an array.**
`SearchResponse` is `ok | partial | demo`. A partial result names the source that
failed; a demo result names why (`offline`, `unreachable`, `empty-query`). The UI can
then badge honestly instead of pretending sample records are citations. Parsing is
separated from fetching so the parsers are testable without a network.

**4. Demo records are labelled twice.**
Every fallback record carries `isDemo`, and the results header shows a "Demo data"
badge. Sample citations are deliberately not plausible-looking real papers.

**5. Term lock at render, not in the content.**
Arabic PT teaching keeps muscle and test names in English. A single dictionary plus
`LockedText` applies that rule to every string, including API titles. Content files
stay clean and translatable.

**6. Offline-first cache, not a service worker.**
The single-file build cannot use a service worker from `file://`, and a service
worker would add a second caching layer to reason about. Successful searches are
cached in IndexedDB and replayed with a "cached results" badge when the network is
gone. The library is local by definition.

**7. Assistant is local and says so.**
A rule-based responder pulls sections from the open region and starts searches. It
is labelled "local rules" in every message. Wiring a model later means replacing
`buildReply` with a server call; the UI does not change.

**8. Optional Supabase, anon key only, RLS on with no policy.**
Sync code exists and is inert until env vars are set. The schema enables RLS with no
policy so a misconfigured deploy cannot leak rows to the internet. Only a publishable
key is read at build time; CI greps the bundle for service keys and non-anon JWTs.

**9. Security is enforced at the edges.**
DOMPurify on every rendered external string, `safeUrl` for links, capped and
schema-validated imports, CSP on the single-file build, no analytics, system fonts.

## Consequences

- Two storage backends to keep honest; covered by tests on both paths.
- Search quality depends on two public APIs; the demo path keeps the screen useful.
- Clinical content is placeholder until a reviewer signs off; the UI never hides that.
- No auth means sync is single-device until Supabase Auth is added.
