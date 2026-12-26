import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { SearchResult } from '../types'
import { validateImportBundle } from './import-schema'
import { randomHex } from './random'
import type { SyncRecord } from './merge'

export interface Folder {
  id: string
  name: string
  createdAt: number
}

export interface SavedItem {
  id: string
  folderId: string
  title: string
  source: string
  year?: string
  url?: string
  kind: string
  createdAt: number
}

export interface Note {
  id: string
  title: string
  body: string
  updatedAt: number
}

export interface KVRecord {
  key: string
  value: unknown
  updatedAt: number
}

export interface CachedSearch {
  query: string
  results: SearchResult[]
  savedAt: string
}

export type StoreName = 'folders' | 'saved' | 'notes' | 'kv'
export type BackendKind = 'indexeddb' | 'localstorage'

interface HubSchema extends DBSchema {
  folders: { key: string; value: Folder }
  saved: { key: string; value: SavedItem }
  notes: { key: string; value: Note }
  kv: { key: string; value: KVRecord }
}

interface Backend {
  kind: BackendKind
  getAll(store: StoreName): Promise<unknown[]>
  put(store: StoreName, value: unknown): Promise<void>
  delete(store: StoreName, key: string): Promise<void>
  clear(store: StoreName): Promise<void>
}

export interface StorageConfig {
  dbName?: string
  backend?: 'auto' | BackendKind
  storage?: Storage
}

let config: StorageConfig = { dbName: 'pt-clinical-hub', backend: 'auto' }
let backendPromise: Promise<Backend> | null = null
let activeKind: BackendKind = 'indexeddb'

/** Swap backend or database name. Used by tests and by alternate profiles. */
export function configureStorage(next: StorageConfig): void {
  config = { ...config, ...next }
  backendPromise = null
}

export function storageKind(): BackendKind {
  return activeKind
}

function createIdbBackend(dbName: string): Backend {
  let dbPromise: Promise<IDBPDatabase<HubSchema>> | null = null
  const open = (): Promise<IDBPDatabase<HubSchema>> => {
    if (!dbPromise) {
      dbPromise = openDB<HubSchema>(dbName, 1, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' })
          if (!db.objectStoreNames.contains('saved')) db.createObjectStore('saved', { keyPath: 'id' })
          if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' })
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' })
        },
      })
    }
    return dbPromise
  }

  return {
    kind: 'indexeddb',
    async getAll(store) {
      const db = await open()
      switch (store) {
        case 'folders':
          return await db.getAll('folders')
        case 'saved':
          return await db.getAll('saved')
        case 'notes':
          return await db.getAll('notes')
        case 'kv':
          return await db.getAll('kv')
      }
    },
    async put(store, value) {
      const db = await open()
      switch (store) {
        case 'folders':
          await db.put('folders', value as Folder)
          return
        case 'saved':
          await db.put('saved', value as SavedItem)
          return
        case 'notes':
          await db.put('notes', value as Note)
          return
        case 'kv':
          await db.put('kv', value as KVRecord)
          return
      }
    },
    async delete(store, key) {
      const db = await open()
      switch (store) {
        case 'folders':
          await db.delete('folders', key)
          return
        case 'saved':
          await db.delete('saved', key)
          return
        case 'notes':
          await db.delete('notes', key)
          return
        case 'kv':
          await db.delete('kv', key)
          return
      }
    },
    async clear(store) {
      const db = await open()
      await db.clear(store)
    },
  }
}

function createLocalStorageBackend(prefix: string, storage: Storage): Backend {
  const read = (store: StoreName): unknown[] => {
    try {
      const raw = storage.getItem(`${prefix}.${store}`)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  const write = (store: StoreName, rows: unknown[]): void => {
    storage.setItem(`${prefix}.${store}`, JSON.stringify(rows))
  }
  const recordKey = (store: StoreName, value: unknown): string =>
    store === 'kv' ? String((value as KVRecord).key) : String((value as { id: string }).id)

  return {
    kind: 'localstorage',
    async getAll(store) {
      return read(store)
    },
    async put(store, value) {
      const rows = read(store)
      const key = recordKey(store, value)
      const index = rows.findIndex((row) => recordKey(store, row) === key)
      if (index >= 0) rows[index] = value
      else rows.push(value)
      write(store, rows)
    },
    async delete(store, key) {
      write(
        store,
        read(store).filter((row) => recordKey(store, row) !== key),
      )
    },
    async clear(store) {
      write(store, [])
    },
  }
}

async function getBackend(): Promise<Backend> {
  if (!backendPromise) {
    backendPromise = (async (): Promise<Backend> => {
      const dbName = config.dbName ?? 'pt-clinical-hub'
      const storage = config.storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)

      if (config.backend === 'localstorage' && storage) {
        activeKind = 'localstorage'
        return createLocalStorageBackend('hub.v1', storage)
      }
      if (config.backend !== 'localstorage' && typeof indexedDB !== 'undefined') {
        try {
          const candidate = createIdbBackend(dbName)
          await candidate.getAll('kv')
          activeKind = 'indexeddb'
          return candidate
        } catch {
          /* fall through to localStorage */
        }
      }
      if (!storage) throw new Error('No storage backend available')
      activeKind = 'localstorage'
      return createLocalStorageBackend('hub.v1', storage)
    })()
  }
  return backendPromise
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${randomHex(5)}`
}

const listeners = new Set<() => void>()

export function onLibraryChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify(): void {
  listeners.forEach((listener) => listener())
}

export async function listFolders(): Promise<Folder[]> {
  const backend = await getBackend()
  const rows = (await backend.getAll('folders')) as Folder[]
  return rows.sort((a, b) => a.createdAt - b.createdAt)
}

export async function createFolder(name: string): Promise<Folder> {
  const backend = await getBackend()
  const folder: Folder = { id: uid('folder'), name: name.trim() || 'Folder', createdAt: Date.now() }
  await backend.put('folders', folder)
  notify()
  return folder
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const backend = await getBackend()
  const rows = (await backend.getAll('folders')) as Folder[]
  const existing = rows.find((folder) => folder.id === id)
  if (!existing) return
  await backend.put('folders', { ...existing, name: name.trim() || existing.name })
  notify()
}

export async function deleteFolder(id: string): Promise<void> {
  const backend = await getBackend()
  const items = (await backend.getAll('saved')) as SavedItem[]
  for (const item of items.filter((entry) => entry.folderId === id)) {
    await backend.delete('saved', item.id)
  }
  await backend.delete('folders', id)
  notify()
}

export async function listSaved(folderId?: string): Promise<SavedItem[]> {
  const backend = await getBackend()
  const items = (await backend.getAll('saved')) as SavedItem[]
  const filtered = folderId ? items.filter((item) => item.folderId === folderId) : items
  return filtered.sort((a, b) => b.createdAt - a.createdAt)
}

export async function saveItem(item: Omit<SavedItem, 'id' | 'createdAt'> & { id?: string }): Promise<SavedItem> {
  const backend = await getBackend()
  const record: SavedItem = {
    id: item.id ?? uid('saved'),
    folderId: item.folderId,
    title: item.title,
    source: item.source,
    year: item.year,
    url: item.url,
    kind: item.kind,
    createdAt: Date.now(),
  }
  await backend.put('saved', record)
  notify()
  return record
}

export async function deleteSaved(id: string): Promise<void> {
  const backend = await getBackend()
  await backend.delete('saved', id)
  const now = Date.now()
  await backend.put('kv', { key: `tomb:saved:${id}`, value: now, updatedAt: now })
  notify()
}

export async function listNotes(): Promise<Note[]> {
  const backend = await getBackend()
  const notes = (await backend.getAll('notes')) as Note[]
  return notes.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function upsertNote(note: Note): Promise<void> {
  const backend = await getBackend()
  await backend.put('notes', note)
  notify()
}

export async function deleteNote(id: string): Promise<void> {
  const backend = await getBackend()
  await backend.delete('notes', id)
  const now = Date.now()
  await backend.put('kv', { key: `tomb:notes:${id}`, value: now, updatedAt: now })
  notify()
}

export async function getKV<T>(key: string, fallback: T): Promise<T> {
  const backend = await getBackend()
  const rows = (await backend.getAll('kv')) as KVRecord[]
  const record = rows.find((row) => row.key === key)
  return record ? (record.value as T) : fallback
}

export async function setKV(key: string, value: unknown): Promise<void> {
  const backend = await getBackend()
  await backend.put('kv', { key, value, updatedAt: Date.now() })
}

/**
 * Removes a record and leaves a tombstone so the deletion travels to the other
 * devices instead of the record being pulled back on the next sync.
 */
export async function deleteKV(key: string): Promise<void> {
  const backend = await getBackend()
  const now = Date.now()
  await backend.delete('kv', key)
  await backend.put('kv', { key: `${TOMB_PREFIX}kv:${key}`, value: now, updatedAt: now })
  notify()
}

const SEARCH_CACHE_KEY = 'search.cache'
const SEARCH_CACHE_LIMIT = 12

interface SearchCacheMap {
  [normalizedQuery: string]: CachedSearch
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ')
}

export async function cacheSearch(query: string, results: SearchResult[]): Promise<void> {
  const key = normalizeQuery(query)
  if (!key) return
  const map = await getKV<SearchCacheMap>(SEARCH_CACHE_KEY, {})
  map[key] = { query: query.trim(), results, savedAt: new Date().toISOString() }
  const keys = Object.keys(map)
  if (keys.length > SEARCH_CACHE_LIMIT) {
    keys
      .sort((a, b) => (map[a].savedAt < map[b].savedAt ? -1 : 1))
      .slice(0, keys.length - SEARCH_CACHE_LIMIT)
      .forEach((stale) => {
        delete map[stale]
      })
  }
  await setKV(SEARCH_CACHE_KEY, map)
}

export async function readCachedSearch(query: string): Promise<CachedSearch | null> {
  const map = await getKV<SearchCacheMap>(SEARCH_CACHE_KEY, {})
  return map[normalizeQuery(query)] ?? null
}

export async function readLastCachedSearch(): Promise<CachedSearch | null> {
  const map = await getKV<SearchCacheMap>(SEARCH_CACHE_KEY, {})
  const entries = Object.values(map)
  if (!entries.length) return null
  return entries.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))[0]
}

export interface ExportBundle {
  app: 'pt-clinical-hub'
  version: 1
  exportedAt: string
  folders: Folder[]
  saved: SavedItem[]
  notes: Note[]
  kv: KVRecord[]
}

export async function exportAll(): Promise<ExportBundle> {
  const backend = await getBackend()
  return {
    app: 'pt-clinical-hub',
    version: 1,
    exportedAt: new Date().toISOString(),
    folders: (await backend.getAll('folders')) as Folder[],
    saved: (await backend.getAll('saved')) as SavedItem[],
    notes: (await backend.getAll('notes')) as Note[],
    kv: (await backend.getAll('kv')) as KVRecord[],
  }
}

export async function importAll(bundle: unknown): Promise<{ folders: number; saved: number; notes: number }> {
  const validated = validateImportBundle(bundle)
  const backend = await getBackend()
  for (const folder of validated.folders) await backend.put('folders', folder)
  for (const item of validated.saved) await backend.put('saved', item)
  for (const note of validated.notes) await backend.put('notes', note)
  for (const record of validated.kv) await backend.put('kv', record)
  notify()
  return { folders: validated.folders.length, saved: validated.saved.length, notes: validated.notes.length }
}

export async function seedIfEmpty(): Promise<void> {
  const backend = await getBackend()
  const kv = (await backend.getAll('kv')) as KVRecord[]
  if (kv.some((row) => row.key === 'seeded')) return

  const now = Date.now()
  const folders: Folder[] = [
    { id: 'folder-shoulder', name: 'Shoulder', createdAt: now },
    { id: 'folder-exam', name: 'Exam prep', createdAt: now + 1 },
  ]
  for (const folder of folders) await backend.put('folders', folder)

  await backend.put('saved', {
    id: 'saved-welcome',
    folderId: 'folder-shoulder',
    title: 'Neer and Hawkins-Kennedy tests: diagnostic accuracy (sample record)',
    source: 'Europe PMC',
    year: '2019',
    kind: 'article',
    url: 'https://europepmc.org/search?query=Neer%20test',
    createdAt: now,
  } satisfies SavedItem)

  await backend.put('notes', {
    id: 'note-welcome',
    title: 'First note',
    body: 'Notes are stored on this device.\n\nExample: after the Hawkins-Kennedy test, check the Neer test and compare with the Rotator cuff strength findings.',
    updatedAt: now,
  } satisfies Note)

  await backend.put('kv', { key: 'seeded', value: true, updatedAt: now } satisfies KVRecord)
  notify()
}


/* ------------------------------------------------------------------ sync */

const TOMB_PREFIX = 'tomb:'

/** Every local record in the shape the sync layer moves around. */
export async function snapshotRecords(): Promise<SyncRecord[]> {
  const backend = await getBackend()
  const [folders, saved, notes, kv] = await Promise.all([
    backend.getAll('folders') as Promise<Folder[]>,
    backend.getAll('saved') as Promise<SavedItem[]>,
    backend.getAll('notes') as Promise<Note[]>,
    backend.getAll('kv') as Promise<KVRecord[]>,
  ])

  const records: SyncRecord[] = []
  for (const folder of folders) {
    records.push({ id: `folders:${folder.id}`, kind: 'folders', updatedAt: folder.createdAt, payload: folder })
  }
  for (const item of saved) {
    records.push({ id: `saved:${item.id}`, kind: 'saved', updatedAt: item.createdAt, payload: item })
  }
  for (const note of notes) {
    records.push({ id: `notes:${note.id}`, kind: 'notes', updatedAt: note.updatedAt, payload: note })
  }
  for (const record of kv) {
    if (record.key.startsWith(TOMB_PREFIX)) {
      const [, kind, ...rest] = record.key.split(':')
      records.push({
        id: `${kind}:${rest.join(':')}`,
        kind: kind as SyncRecord['kind'],
        updatedAt: Number(record.value) || record.updatedAt,
        deleted: true,
        payload: null,
      })
      continue
    }
    if (record.key === 'search.cache') continue
    records.push({ id: `kv:${record.key}`, kind: 'kv', updatedAt: record.updatedAt, payload: record })
  }
  return records
}

/** Apply records pulled from the cloud. Tombstones delete; everything else upserts. */
export async function applySyncRecords(records: SyncRecord[]): Promise<void> {
  const backend = await getBackend()
  for (const record of records) {
    const localId = record.id.slice(record.id.indexOf(':') + 1)
    if (record.deleted) {
      if (record.kind !== 'kv') await backend.delete(record.kind, localId)
      else await backend.delete('kv', localId)
      await backend.put('kv', { key: `${TOMB_PREFIX}${record.id}`, value: record.updatedAt, updatedAt: record.updatedAt })
      continue
    }
    if (record.kind === 'kv') {
      await backend.put('kv', record.payload as KVRecord)
      continue
    }
    await backend.put(record.kind, record.payload)
  }
  notify()
}
