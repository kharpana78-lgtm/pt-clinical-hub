/**
 * Pure merge rules for device <-> cloud sync.
 *
 * Kept free of storage and network so the behaviour can be unit tested: the
 * network layer only moves records, this file decides which copy wins.
 */

export type SyncKind = 'folders' | 'saved' | 'notes' | 'kv'

export interface SyncRecord {
  /** `${kind}:${recordId}` - stable across devices. */
  id: string
  kind: SyncKind
  updatedAt: number
  /** Deleted records keep their id and timestamp so the delete propagates. */
  deleted?: boolean
  payload: unknown
}

export interface MergeResult {
  /** Records the cloud has and this device should take. */
  toLocal: SyncRecord[]
  /** Records this device has and the cloud should take. */
  toRemote: SyncRecord[]
  /** Ids where both sides changed and the newer copy won. */
  conflicts: string[]
}

export function recordId(kind: SyncKind, id: string): string {
  return `${kind}:${id}`
}

export function mergeRecords(local: SyncRecord[], remote: SyncRecord[]): MergeResult {
  const localById = new Map(local.map((r) => [r.id, r]))
  const remoteById = new Map(remote.map((r) => [r.id, r]))
  const toLocal: SyncRecord[] = []
  const toRemote: SyncRecord[] = []
  const conflicts: string[] = []

  for (const record of local) {
    const other = remoteById.get(record.id)
    if (!other) {
      toRemote.push(record)
      continue
    }
    if (other.updatedAt > record.updatedAt) {
      toLocal.push(other)
      conflicts.push(record.id)
    } else if (record.updatedAt > other.updatedAt) {
      toRemote.push(record)
      conflicts.push(record.id)
    }
  }

  for (const record of remote) {
    if (!localById.has(record.id)) toLocal.push(record)
  }

  return { toLocal, toRemote, conflicts }
}
