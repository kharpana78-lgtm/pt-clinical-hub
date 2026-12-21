import type { Folder, KVRecord, Note, SavedItem } from './storage'

export const IMPORT_LIMITS = {
  rawBytes: 5_000_000,
  folders: 200,
  saved: 5_000,
  notes: 2_000,
  kv: 500,
  idLength: 120,
  nameLength: 200,
  titleLength: 500,
  bodyLength: 200_000,
  urlLength: 2_048,
  sourceLength: 80,
} as const

export interface ValidatedBundle {
  folders: Folder[]
  saved: SavedItem[]
  notes: Note[]
  kv: KVRecord[]
}

function fail(message: string): never {
  throw new Error(message)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, field: string, max: number, required = true): string {
  if (value === undefined || value === null) {
    if (required) fail(`missing ${field}`)
    return ''
  }
  if (typeof value !== 'string') fail(`${field} must be a string`)
  if (value.length > max) fail(`${field} exceeds ${max} characters`)
  if (required && value.trim() === '') fail(`${field} is empty`)
  return value
}

function optionalText(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined || value === null) return undefined
  return text(value, field, max, false) || undefined
}

function timestamp(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`${field} must be a finite number`)
  return value
}

function list(value: unknown, field: string, max: number): unknown[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) fail(`${field} must be an array`)
  if (value.length > max) fail(`${field} has more than ${max} entries`)
  return value
}

/**
 * Validate and cap an imported bundle before anything is written to storage.
 * Accepts the raw JSON string (so size is checked before parsing) or a parsed object.
 */
export function validateImportBundle(raw: unknown): ValidatedBundle {
  let data: unknown = raw
  if (typeof raw === 'string') {
    if (raw.length > IMPORT_LIMITS.rawBytes) fail('file is too large')
    try {
      data = JSON.parse(raw)
    } catch {
      fail('file is not valid JSON')
    }
  }
  if (!isRecord(data)) fail('bundle must be an object')
  if (data.app !== 'pt-clinical-hub') fail('not a hub export')
  if (data.version !== 1) fail('unsupported export version')

  const folders = list(data.folders, 'folders', IMPORT_LIMITS.folders).map((entry): Folder => {
    if (!isRecord(entry)) fail('folder must be an object')
    return {
      id: text(entry.id, 'folder.id', IMPORT_LIMITS.idLength),
      name: text(entry.name, 'folder.name', IMPORT_LIMITS.nameLength),
      createdAt: timestamp(entry.createdAt, 'folder.createdAt'),
    }
  })

  const saved = list(data.saved, 'saved', IMPORT_LIMITS.saved).map((entry): SavedItem => {
    if (!isRecord(entry)) fail('saved item must be an object')
    return {
      id: text(entry.id, 'saved.id', IMPORT_LIMITS.idLength),
      folderId: text(entry.folderId, 'saved.folderId', IMPORT_LIMITS.idLength),
      title: text(entry.title, 'saved.title', IMPORT_LIMITS.titleLength),
      source: text(entry.source, 'saved.source', IMPORT_LIMITS.sourceLength),
      year: optionalText(entry.year, 'saved.year', 12),
      url: optionalText(entry.url, 'saved.url', IMPORT_LIMITS.urlLength),
      kind: text(entry.kind, 'saved.kind', 32),
      createdAt: timestamp(entry.createdAt, 'saved.createdAt'),
    }
  })

  const notes = list(data.notes, 'notes', IMPORT_LIMITS.notes).map((entry): Note => {
    if (!isRecord(entry)) fail('note must be an object')
    return {
      id: text(entry.id, 'note.id', IMPORT_LIMITS.idLength),
      title: text(entry.title, 'note.title', IMPORT_LIMITS.nameLength),
      body: text(entry.body, 'note.body', IMPORT_LIMITS.bodyLength, false),
      updatedAt: timestamp(entry.updatedAt, 'note.updatedAt'),
    }
  })

  const kv = list(data.kv, 'kv', IMPORT_LIMITS.kv).map((entry): KVRecord => {
    if (!isRecord(entry)) fail('kv entry must be an object')
    const value = entry.value
    if (value !== undefined && JSON.stringify(value).length > IMPORT_LIMITS.bodyLength) {
      fail('kv value is too large')
    }
    return {
      key: text(entry.key, 'kv.key', IMPORT_LIMITS.idLength),
      value,
      updatedAt: timestamp(entry.updatedAt, 'kv.updatedAt'),
    }
  })

  return { folders, saved, notes, kv }
}
