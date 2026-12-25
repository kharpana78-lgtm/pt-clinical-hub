import { isSupabaseConfigured, restRequest, TABLES } from './supabase'
import { applySyncRecords, getKV, setKV, snapshotRecords } from './storage'
import { mergeRecords, type SyncRecord } from './merge'
import { randomHex } from './random'

export type SyncState = 'local-only' | 'idle' | 'syncing' | 'done' | 'error'

export interface SyncStatus {
  configured: boolean
  hasCode: boolean
  state: SyncState
  lastSync: string | null
  pushed: number
  pulled: number
  message?: string
}

const CODE_KEY = 'sync.code'
const LAST_KEY = 'sync.last'
const CODE_LENGTH = 32
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

/** A copyable secret: ~150 bits from the browser's CSPRNG, no lookalike characters. */
export function generateSyncCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < CODE_LENGTH; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length]
  return out.replace(/(.{4})(?=.)/g, '$1-')
}

export function normalizeCode(code: string): string {
  return code.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Only the hash is ever sent, and the row policy compares it with the header. */
export async function hashCode(code: string): Promise<string> {
  const normalized = normalizeCode(code)
  const data = new TextEncoder().encode(`pt-hub-sync:${normalized}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function readSyncCode(): Promise<string> {
  return getKV<string>(CODE_KEY, '')
}

export async function ensureSyncCode(): Promise<string> {
  const existing = await readSyncCode()
  if (existing) return existing
  const created = generateSyncCode()
  await setKV(CODE_KEY, created)
  return created
}

export async function setSyncCode(code: string): Promise<string> {
  const normalized = normalizeCode(code)
  await setKV(CODE_KEY, normalized)
  return normalized
}

export async function readStatus(): Promise<SyncStatus> {
  const [lastSync, code] = await Promise.all([getKV<string | null>(LAST_KEY, null), readSyncCode()])
  const configured = isSupabaseConfigured
  return {
    configured,
    hasCode: Boolean(code),
    state: configured ? 'idle' : 'local-only',
    lastSync,
    pushed: 0,
    pulled: 0,
  }
}

interface RemoteRow {
  id: string
  kind: SyncRecord['kind']
  deleted: boolean
  payload: unknown
  updated_at: string
}

function toRecord(row: RemoteRow): SyncRecord {
  return {
    id: row.id,
    kind: row.kind,
    updatedAt: Date.parse(row.updated_at) || 0,
    deleted: row.deleted,
    payload: row.payload,
  }
}

async function pull(key: string): Promise<SyncRecord[]> {
  const response = await restRequest(TABLES.sync, {
    method: 'GET',
    query: '?select=id,kind,deleted,payload,updated_at&limit=5000',
    syncKey: key,
  })
  const rows = (await response.json()) as RemoteRow[]
  const prefix = `${key.slice(0, 12)}:`
  return rows.map((row) => toRecord({ ...row, id: row.id.startsWith(prefix) ? row.id.slice(prefix.length) : row.id }))
}

async function push(key: string, records: SyncRecord[]): Promise<void> {
  if (!records.length) return
  // Row ids are namespaced by the sync key. Without this, two devices with
  // different codes that happen to save the same item id collide, and the second
  // one hits the other's row and is refused by the row policy.
  const prefix = `${key.slice(0, 12)}:`
  const rows = records.map((record) => ({
    id: `${prefix}${record.id}`,
    kind: record.kind,
    deleted: Boolean(record.deleted),
    payload: record.deleted ? null : record.payload,
    updated_at: new Date(record.updatedAt || Date.now()).toISOString(),
    sync_key: key,
  }))
  for (let i = 0; i < rows.length; i += 200) {
    await restRequest(TABLES.sync, {
      method: 'POST',
      query: '?on_conflict=id',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: rows.slice(i, i + 200),
      syncKey: key,
    })
  }
}

/** Two-way sync. Never throws: the caller shows the message. */
export async function syncNow(): Promise<SyncStatus> {
  const status = await readStatus()
  if (!status.configured) return { ...status, state: 'local-only' }
  const code = await readSyncCode()
  if (!code) return { ...status, state: 'idle', message: 'no-sync-code' }

  const key = await hashCode(code)
  try {
    const local = await snapshotRecords()
    const remote = await pull(key)
    const { toLocal, toRemote } = mergeRecords(local, remote)
    if (toLocal.length) await applySyncRecords(toLocal)
    if (toRemote.length) await push(key, toRemote)
    const now = new Date().toISOString()
    await setKV(LAST_KEY, now)
    return { ...status, state: 'done', lastSync: now, pushed: toRemote.length, pulled: toLocal.length }
  } catch (error) {
    return {
      ...status,
      state: 'error',
      message:
        error instanceof TypeError || /fetch|network/i.test(String(error))
          ? 'network'
          : error instanceof Error
            ? error.message
            : 'sync failed',
    }
  }
}

export { randomHex }
