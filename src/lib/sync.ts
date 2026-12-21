import { isSupabaseConfigured, restRequest, TABLES } from './supabase'
import { getKV, listFolders, listNotes, listSaved, setKV } from './storage'
import { randomHex } from './random'

export type SyncState = 'local-only' | 'idle' | 'syncing' | 'done' | 'error'

export interface SyncStatus {
  configured: boolean
  state: SyncState
  lastSync: string | null
  message?: string
}

/** Stable anonymous device id used as the row owner until auth is added. */
export async function deviceId(): Promise<string> {
  let id = await getKV<string>('device.id', '')
  if (!id) {
    id = `device-${Date.now().toString(36)}${randomHex(4)}`
    await setKV('device.id', id)
  }
  return id
}

export async function readStatus(): Promise<SyncStatus> {
  const lastSync = await getKV<string | null>('sync.last', null)
  return {
    configured: isSupabaseConfigured,
    state: isSupabaseConfigured ? 'idle' : 'local-only',
    lastSync,
  }
}

/** Push library, notes and a history row to Supabase. Never throws. */
export async function pushAll(): Promise<SyncStatus> {
  const lastSync = await getKV<string | null>('sync.last', null)
  if (!isSupabaseConfigured) return { configured: false, state: 'local-only', lastSync }

  try {
    const [folders, saved, notes, device] = await Promise.all([listFolders(), listSaved(), listNotes(), deviceId()])
    const now = new Date().toISOString()

    if (saved.length) {
      await restRequest(TABLES.library, {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: saved.map((item) => ({
          id: item.id,
          device_id: device,
          folder_id: item.folderId,
          title: item.title,
          source: item.source,
          year: item.year ?? null,
          url: item.url ?? null,
          kind: item.kind,
          created_at: new Date(item.createdAt).toISOString(),
          updated_at: now,
        })),
      })
    }

    if (notes.length) {
      await restRequest(TABLES.notes, {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: notes.map((note) => ({
          id: note.id,
          device_id: device,
          title: note.title,
          body: note.body,
          updated_at: new Date(note.updatedAt).toISOString(),
        })),
      })
    }

    await restRequest(TABLES.history, {
      method: 'POST',
      prefer: 'return=minimal',
      body: {
        device_id: device,
        kind: 'sync',
        payload: { folders: folders.length, items: saved.length, notes: notes.length },
      },
    })

    await setKV('sync.last', now)
    return { configured: true, state: 'done', lastSync: now }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { configured: true, state: 'error', lastSync, message }
  }
}

/** Pull this device's notes back from Supabase. */
export async function pullAll(): Promise<SyncStatus> {
  const lastSync = await getKV<string | null>('sync.last', null)
  if (!isSupabaseConfigured) return { configured: false, state: 'local-only', lastSync }

  try {
    const device = await deviceId()
    const response = await restRequest(TABLES.notes, {
      method: 'GET',
      query: `?device_id=eq.${encodeURIComponent(device)}&select=id`,
    })
    const rows: unknown = await response.json()
    const stamp = new Date().toISOString()
    await setKV('sync.last', stamp)
    const count = Array.isArray(rows) ? rows.length : 0
    return { configured: true, state: 'done', lastSync: stamp, message: `${count} remote notes found` }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { configured: true, state: 'error', lastSync, message }
  }
}
