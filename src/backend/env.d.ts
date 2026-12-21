/**
 * Environment variables the hub reads at build time.
 *
 * Vite (and therefore GitHub Pages / Cloudflare Pages builds) replaces
 * `import.meta.env.*` with string literals. Only `VITE_`-prefixed variables
 * reach the browser bundle, which is exactly why the service-role key must
 * never be named VITE_*.
 */
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly BASE_URL?: string;
  readonly MODE?: string;
  readonly DEV?: boolean;
  readonly PROD?: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
