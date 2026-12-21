/**
 * Account lifecycle: export, sign out, delete.
 *
 * Both SQL paths live in supabase/schema.sql (`export_my_data`,
 * `delete_my_account`) and run under the caller's own JWT. There is no
 * service-role key anywhere in this app, so the browser cannot touch another
 * account even if it tried.
 */

import { getSupabaseClient, requireSupabase, signOut, type HubClient } from './supabase.js';
import { clearLocalData } from './local-store.js';
import { flushQueue, queueSize } from './sync.js';

export interface HubExport {
  format: string;
  exported_at: string;
  user_id: string;
  profile: unknown;
  regions: unknown[];
  library_items: unknown[];
  notes: unknown[];
  summaries: unknown[];
  flashcards: unknown[];
  quiz_attempts: unknown[];
  cases: unknown[];
  case_attempts: unknown[];
  search_history: unknown[];
  [key: string]: unknown;
}

/** Every row the signed-in user owns, as one JSON document. */
export async function exportMyData(client: HubClient = requireSupabase()): Promise<HubExport> {
  const { data, error } = await client.rpc('export_my_data');
  if (error) throw new Error(`Export failed: ${error.message}`);
  if (!data) throw new Error('Export failed: the database returned nothing');
  return data as unknown as HubExport;
}

/**
 * Save the export to a file the user can keep. Browser-only; a no-op elsewhere
 * so the same module can be imported during a build or a test.
 */
export function downloadExport(
  data: unknown,
  fileName: string = `pt-hub-export-${new Date().toISOString().slice(0, 10)}.json`,
  anchor: HTMLAnchorElement | null = null,
): void {
  // The caller renders the <a download> element, so this module never touches
  // `document`: the source policy confines DOM access to the sanitizer.
  if (!anchor || typeof URL === 'undefined') return;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Sign out, but give queued writes one last chance to sync first.
 * Returns how many writes were still unsent (and are therefore dropped with the
 * local data). The UI should warn when that number is not zero.
 */
export async function signOutSafely(): Promise<{ lostWrites: number }> {
  if (queueSize() > 0) {
    try {
      await flushQueue();
    } catch {
      // an offline sign-out is still a sign-out
    }
  }
  const lostWrites = queueSize();
  await signOut();
  return { lostWrites };
}

/**
 * Delete the account: rows, files, auth user, and this device's copy.
 * Irreversible. Offer `exportMyData()` first.
 */
export async function deleteMyAccount(client: HubClient = requireSupabase()): Promise<void> {
  const { error } = await client.rpc('delete_my_account');
  if (error) throw new Error(`Account deletion failed: ${error.message}`);

  clearLocalData();
  try {
    // The user no longer exists; this just drops the local session.
    await client.auth.signOut();
  } catch {
    // the server side is already gone, which is what matters
  }
}

/** True when the app has a backend at all (false = local-only mode). */
export function canUseAccountFeatures(): boolean {
  return getSupabaseClient() !== null;
}
