# Optional modules

The hub runs on its own. The wider project keeps separate modules; they plug in
behind the interfaces in `src/lib/integrations.ts`, so a missing module is a null
provider rather than a broken build.

| Interface | Expected module | Path in the wider project |
| --- | --- | --- |
| `AccountProvider` | accounts | `src/lib/account.ts` |
| `SyncProvider` | cloud sync | `src/lib/sync.ts` |
| `RagProvider` | retrieval over lecture material | `src/rag/` |
| `ClinicalProvider` | test table and outcome measures | `src/clinical/` |
| `LocalIndexProvider` | offline index | `src/local/`, `src/lib/local-store.ts` |

## Wiring a module

1. Drop the module into `src/` (for example `src/rag/`).
2. Add a registration entry point, for example `src/integrations/rag.ts`:

   ```ts
   import { registerIntegration } from '../lib/integrations'
   import { createRag } from '../rag'

   registerIntegration('rag', createRag())
   ```

3. Import that entry point once from `src/main.tsx`. Nothing else changes: the UI
   checks `hasIntegration('rag')` and hides the affordance when it is null.

## Not present in this repository

`src/lib/supabase.ts`, `sync.ts` and `storage.ts` are the hub's own
implementations. The backend module's `account.ts`, `local-store.ts`,
`supabase/auth.md`, `supabase/tests/`, `src/router/` and the `docs/` from the
backend and security modules were not on disk when this was assembled, so they
are not merged. Add them at the paths above and register them; no component
imports them directly.
