/**
 * Supabase is optional and used through its REST (PostgREST) endpoint rather
 * than the JS SDK: no session handling in the client, a much smaller bundle, and
 * the only credential that can ever ship is the publishable (anon) key.
 *
 * Keys come from the environment at build time - never hardcoded.
 */
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '') ?? ''
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''

export const isSupabaseConfigured = Boolean(url && anonKey)

export const TABLES = {
  library: 'hub_library_items',
  notes: 'hub_notes',
  history: 'hub_history',
} as const

export const SUPABASE_SETUP = {
  envUrl: 'VITE_SUPABASE_URL',
  envKey: 'VITE_SUPABASE_ANON_KEY',
  schemaFile: 'supabase/schema.sql',
} as const

/** Minimal REST call. Throws on a non-2xx response. */
export async function restRequest(
  table: string,
  init: { method: 'POST' | 'GET'; body?: unknown; query?: string; prefer?: string },
): Promise<Response> {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured')
  const response = await fetch(`${url}/rest/v1/${table}${init.query ?? ''}`, {
    method: init.method,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  if (!response.ok) throw new Error(`Supabase ${table} ${response.status}`)
  return response
}
