/**
 * Adapters that expose the optional backend module (src/backend) through the
 * interfaces in src/lib/integrations.ts.
 *
 * Import this file only when the cloud backend is part of the build: it pulls in
 * @supabase/supabase-js, which the local-only app does not need. Nothing else in
 * the app imports it, so the single-file build stays self-contained.
 */
import { registerIntegration } from '../lib/integrations'
import type { AccountProvider, SyncProvider } from '../lib/integrations'
import { canUseAccountFeatures, signOutSafely } from '../backend/lib/account'
import { flushQueue, syncMode } from '../backend/lib/sync'

const account: AccountProvider = {
  async getState() {
    return { signedIn: canUseAccountFeatures() }
  },
  async signOut() {
    await signOutSafely()
  },
}

const sync: SyncProvider = {
  configured: syncMode() === 'cloud',
  async push() {
    try {
      await flushQueue()
      return { ok: true }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  },
  async pull() {
    try {
      await flushQueue()
      return { ok: true }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  },
}

export function registerBackend(): void {
  registerIntegration('account', account)
  registerIntegration('sync', sync)
}
