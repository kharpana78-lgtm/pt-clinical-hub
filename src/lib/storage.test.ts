import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  cacheSearch,
  configureStorage,
  createFolder,
  deleteFolder,
  exportAll,
  importAll,
  listFolders,
  listNotes,
  listSaved,
  readCachedSearch,
  renameFolder,
  saveItem,
  seedIfEmpty,
  upsertNote,
  storageKind,
  type StorageConfig,
} from './storage'

class MemoryStorage {
  private data = new Map<string, string>()
  get length(): number {
    return this.data.size
  }
  clear(): void {
    this.data.clear()
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null
  }
  removeItem(key: string): void {
    this.data.delete(key)
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
}

let sequence = 0

function fresh(config: Partial<StorageConfig> = {}): void {
  sequence += 1
  configureStorage({
    dbName: `hub-test-${sequence}`,
    backend: 'indexeddb',
    ...config,
  })
}

describe('storage layer', () => {
  beforeEach(() => {
    fresh()
  })

  it('seeds once and stays idempotent', async () => {
    await seedIfEmpty()
    await seedIfEmpty()
    const folders = await listFolders()
    const notes = await listNotes()
    expect(folders.map((folder) => folder.name)).toEqual(['Shoulder', 'Exam prep'])
    expect(notes).toHaveLength(1)
    expect(storageKind()).toBe('indexeddb')
  })

  it('creates, renames and deletes folders with their items', async () => {
    const folder = await createFolder('Knee')
    await renameFolder(folder.id, 'Knee rehab')
    await saveItem({ folderId: folder.id, title: 'McMurray test', source: 'PEDro', kind: 'article' })
    expect((await listSaved(folder.id)).length).toBe(1)

    await deleteFolder(folder.id)
    const remaining = await listFolders()
    expect(remaining.find((entry) => entry.id === folder.id)).toBeUndefined()
    expect(await listSaved(folder.id)).toHaveLength(0)
  })

  it('saves notes and lists newest first', async () => {
    await upsertNote({ id: 'n1', title: 'One', body: 'a', updatedAt: 1 })
    await upsertNote({ id: 'n2', title: 'Two', body: 'b', updatedAt: 2 })
    const notes = await listNotes()
    expect(notes[0].id).toBe('n2')
  })

  it('caches search results per query', async () => {
    await cacheSearch('Rotator Cuff', [
      { id: 'x', kind: 'article', title: 'A record', source: 'PubMed' },
    ])
    const cached = await readCachedSearch(' rotator   cuff ')
    expect(cached?.results).toHaveLength(1)
    expect(cached?.query).toBe('Rotator Cuff')
  })

  it('round-trips an export through import', async () => {
    await seedIfEmpty()
    const bundle = await exportAll()
    expect(bundle.app).toBe('pt-clinical-hub')

    fresh()
    const result = await importAll(JSON.parse(JSON.stringify(bundle)))
    expect(result.folders).toBe(2)
    expect(result.saved).toBe(1)
    expect(result.notes).toBe(1)
  })

  it('rejects a bundle that is not a hub export', async () => {
    await expect(importAll({ app: 'something-else' })).rejects.toThrow(/not a hub export/)
  })

  it('works on the localStorage backend when IndexedDB is unavailable', async () => {
    const storage = new MemoryStorage() as unknown as Storage
    fresh({ backend: 'localstorage', storage })
    await seedIfEmpty()
    expect(storageKind()).toBe('localstorage')
    expect((await listFolders()).length).toBe(2)
    await createFolder('Hip')
    expect((await listFolders()).length).toBe(3)
    const cached = await readCachedSearch('knee')
    expect(cached).toBeNull()
  })
})
