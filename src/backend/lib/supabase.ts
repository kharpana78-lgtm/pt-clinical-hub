/**
 * Typed Supabase client for the PT Clinical Hub.
 *
 * The hub is a static site: everything here runs in the browser, with the
 * public anon key. That is safe only because every table is protected by Row
 * Level Security (see supabase/schema.sql) - the anon key identifies the
 * project, not a user; the signed-in user's JWT decides which rows exist for
 * it.
 *
 * If the two env vars are missing, `supabase` is null and the app runs
 * local-only (see sync.ts). That keeps `npm run dev` and a bare `dist/`
 * working with no backend at all.
 */

import {
  createClient,
  type Session,
  type SupabaseClient,
  type User,
} from '@supabase/supabase-js';
import type { Database } from './database.types.js';
import { clearLocalData } from './local-store.js';

export type HubClient = SupabaseClient<Database>;
export type HubSession = Session;
export type HubUser = User;

type EnvBag = Record<string, string | undefined>;

/**
 * Read configuration from the bundler, and allow a runtime override so the
 * same build can be pointed at another project without rebuilding:
 *   window.__HUB_ENV__ = { VITE_SUPABASE_URL: '...', VITE_SUPABASE_ANON_KEY: '...' }
 */
function readEnv(): EnvBag {
  const fromBundler = (import.meta as ImportMeta & { env?: EnvBag }).env;
  const fromRuntime = (globalThis as { __HUB_ENV__?: EnvBag }).__HUB_ENV__;
  return { ...(fromRuntime ?? {}), ...(fromBundler ?? {}) };
}

const env = readEnv();

export const SUPABASE_URL = (env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY ?? '').trim();

/**
 * True when both values look usable. An anon key is a JWT (~200+ chars), so a
 * short string means someone pasted a placeholder.
 */
export const isSupabaseConfigured =
  /^https?:\/\/[^\s]+$/.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 40;

function createHubClient(): HubClient | null {
  if (!isSupabaseConfigured) return null;

  return createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,      // session survives a reload (localStorage)
      autoRefreshToken: true,    // access token refreshed in the background
      detectSessionInUrl: true,  // picks up the magic-link / OAuth redirect
      flowType: 'pkce',          // the flow that works on a static host
    },
    global: {
      headers: { 'x-hub-client': 'pt-clinical-hub/1.0' },
    },
  });
}

/** The client, or null when the build has no Supabase configuration. */
export const supabase: HubClient | null = createHubClient();

/** Same as `supabase`, but throws a clear error when it is not configured. */
export function requireSupabase(): HubClient {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY ' +
        '(see docs/deploy.md), or keep working local-only.',
    );
  }
  return supabase;
}

/** The client the app should use right now (may be null = local-only). */
export function getSupabaseClient(): HubClient | null {
  return supabase;
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

/** Where Supabase should send the user back after a magic link or OAuth. */
export function defaultRedirectTo(): string {
  if (typeof window === 'undefined') return '';
  const base = env.BASE_URL && env.BASE_URL !== '' ? env.BASE_URL : '/';
  return `${window.location.origin}${base}`.replace(/\/+$/, '/');
}

/**
 * Email a magic link. No password, no sign-up form: the first link creates the
 * account (Supabase "signups" are on by default for email OTP).
 */
export async function signInWithMagicLink(
  email: string,
  redirectTo: string = defaultRedirectTo(),
): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: redirectTo },
  });
  if (error) throw new Error(`Magic link failed: ${error.message}`);
}

/** Start Google OAuth. The browser navigates away and comes back signed in. */
export async function signInWithGoogle(redirectTo: string = defaultRedirectTo()): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw new Error(`Google sign-in failed: ${error.message}`);
}

/**
 * Sign out and wipe this device's copy of the data.
 *
 * The row caches, pending flags and the outbound queue are cleared in a
 * `finally`, so a failed network sign-out still leaves nothing readable on the
 * device. Call `signOutSafely()` from `account.ts` when queued writes should get
 * one last chance to reach the server first.
 */
export async function signOut(options: { keepQueue?: boolean } = {}): Promise<void> {
  const client = getSupabaseClient();
  try {
    if (client) {
      const { error } = await client.auth.signOut();
      if (error) throw new Error(`Sign-out failed: ${error.message}`);
    }
  } finally {
    clearLocalData({ keepQueue: options.keepQueue });
  }
}

/** The current session, read from storage (works offline). */
export async function getSession(): Promise<HubSession | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error) return null;
  return data.session ?? null;
}

/** The signed-in user's id, or null. Used to stamp rows written offline. */
export async function getCurrentUserId(): Promise<string | null> {
  const session = await getSession();
  return session?.user?.id ?? null;
}

/** Subscribe to sign-in / sign-out / token refresh. Returns an unsubscribe fn. */
export function onAuthStateChange(
  callback: (session: HubSession | null) => void,
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}
