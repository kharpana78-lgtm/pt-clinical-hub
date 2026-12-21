# PT Clinical Hub

iPad-first clinical reference for physical therapy: regional pages, evidence search
(Europe PMC + PubMed), study tools, a case demo, and a personal library that survives
a reload. React + Vite + TypeScript (strict) + Tailwind, no UI framework.

## Run

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # tsc --noEmit + vite build -> dist/
npm run preview    # serve dist/ on :4173
```

Quality gates: `npm run lint`, `npm run typecheck`, `npm test` (Vitest, 34 tests),
`npm run build:single`, `npm run check:bundle`. CI runs all of them on every push.

## Single file build (iPad, no server)

```bash
npm run build:single   # -> dist-single/index.html
```

One HTML file with every script and style inlined. Open it from the Files app in
Safari; it works from a `file://` URL with no server and no account. Seed data is
bundled, so no local JSON is fetched. The build injects a CSP meta tag that allows
only the two research APIs and no `unsafe-eval`.

## Architecture

```
src/
  App.tsx                 shell: routing, theme, command palette, seed
  components/             views and UI (no business logic)
    TopBar LeftRail RightPanel CommandPalette SyncBanner
    RegionView SearchView FlashcardsView QuizView LibraryView CaseView
    CitationChip ui
  lib/                    pure logic + services
    search-client.ts      Europe PMC / PubMed clients, parsers, merge, ranking
    storage.ts            storage adapter: IndexedDB, localStorage fallback
    import-schema.ts      size caps + schema validation for imports
    term-lock.ts          medical term dictionary and splitter
    quiz.ts               quiz scoring
    summarize.ts          four summary modes from an abstract
    assistant.ts          local rule-based assistant
    study-guide.ts        study guide generation
    sources.ts router.ts panel.tsx online.ts
    sanitize.ts supabase.ts sync.ts
  i18n/                   string dictionary, language provider, LockedText
  data/                   regions, sources, flashcards, quiz, cases, books, models
```

Data flows one way: `data/` -> `lib/` -> components. Components never parse API
payloads or touch IndexedDB directly; they call the modules, which are unit tested.

State lives in three places: React state for the current view, IndexedDB (or
localStorage) for anything that must survive a reload, and the URL hash for
navigation (`#/region/shoulder/tests`, `#/search?q=neuer`). Every view is
addressable, so a reload lands back where you were.

## Real vs placeholder

**Real:** Europe PMC and PubMed search with the four summary modes (generated from
the abstract text by heuristics, labelled as such), IndexedDB persistence with
export/import, flashcards, quiz scoring, the five-step case with per-option
evidence, library, notes, language toggle with the term lock, command palette,
offline cache, red-flag banners, test tables.

**Placeholder:** every clinical block and test-table number is seeded content marked
"Placeholder" and is not clinically validated. PEDro has no public API, so it is
linked, not queried. The 3D viewer is a data slot with no WebGL yet. The assistant
is rule-based and says so; no model is connected. Supabase sync is coded but
unconfigured, and its tables have RLS on with no policy until auth exists.

## Security

- No secret in the bundle: only `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are
  read at build time, and `check:bundle` fails CI if a service key or a non-anon JWT
  appears in `dist/` or `dist-single/`.
- Every user, import or API string is sanitized with DOMPurify before it reaches the
  DOM, and links pass through `safeUrl` (http/https only). No `dangerouslySetInnerHTML`.
- Imports are capped at 5 MB, validated field by field, and count-limited before a
  single write.
- CSP on the single-file build; no analytics, no remote fonts, system font stack.

## Language and medical terms

`src/i18n/strings.ts` holds every UI string in English and Arabic. The Arabic mode
flips the document to RTL and runs every rendered string through `LockedText`, which
splits out terms from `src/lib/term-lock.ts` and renders them as Latin-script
isolates. The dictionary lives in one place, not scattered through the markup.
