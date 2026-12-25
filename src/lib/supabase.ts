/**
 * Supabase is reached through its REST (PostgREST) endpoint rather than the JS
 * SDK: no session handling in the client, a much smaller bundle, and the only
 * credential that can ever ship is the publishable (anon) key.
 *
 * Keys come from the environment at build time - never hardcoded.
 *
 * There is no login. A device proves it owns a row with a sync code: a random
 * secret generated on the first device and copied to the others. Only its
 * SHA-256 hash leaves the device, and the row policy compares that hash with
 * the `x-sync-key` header. Anyone without the code sees nothing.
 */
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '') ?? ''
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''

export const isSupabaseConfigured = Boolean(url && anonKey)
export const supabaseUrl = url
export const supabaseAnonKey = anonKey

export const TABLES = {
  sync: 'hub_sync',
} as const

export const SUPABASE_SETUP = {
  envUrl: 'VITE_SUPABASE_URL',
  envKey: 'VITE_SUPABASE_ANON_KEY',
  schemaFile: 'supabase/setup.sql',
} as const

/** Minimal REST call. Throws on a non-2xx response, with the server's own message. */
export async function restRequest(
  table: string,
  init: { method: 'GET' | 'POST'; body?: unknown; query?: string; prefer?: string; syncKey?: string },
): Promise<Response> {
  if (!isSupabaseConfigured) throw new Error('Cloud sync is not configured for this build')
  const response = await fetch(`${url}/rest/v1/${table}${init.query ?? ''}`, {
    method: init.method,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
      ...(init.syncKey ? { 'x-sync-key': init.syncKey } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  if (!response.ok) {
    let detail = ''
    try {
      const parsed = (await response.json()) as { message?: string; hint?: string; code?: string }
      detail = [parsed.code, parsed.message, parsed.hint].filter(Boolean).join(' - ')
    } catch {
      /* body was not JSON */
    }
    throw new Error(detail || `Cloud sync failed (HTTP ${response.status})`)
  }
  return response
}
