/**
 * Device-side storage for the hub: the read cache and the outbound sync queue.
 *
 * Everything here is best-effort. Browsers can refuse localStorage (Safari
 * private mode, "block all cookies", a full quota), so the module falls back to
 * an in-memory store: the app keeps working for the session, it just will not
 * survive a reload. Nothing here throws.
 */

const CACHE_PREFIX = 'hub.cache.v1.';
const PENDING_PREFIX = 'hub.pending.v1.';
const QUEUE_KEY = 'hub.queue.v1';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

const memoryStore = new Map<string, string>();

const memoryAdapter: KeyValueStore = {
  getItem: (key) => memoryStore.get(key) ?? null,
  setItem: (key, value) => {
    memoryStore.set(key, value);
  },
  removeItem: (key) => {
    memoryStore.delete(key);
  },
  key: (index) => [...memoryStore.keys()][index] ?? null,
  get length() {
    return memoryStore.size;
  },
};

function detectStore(): KeyValueStore {
  try {
    if (typeof localStorage !== 'undefined') {
      const probe = '__hub_probe__';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      // key()/length are what clearLocalData needs to enumerate and wipe the
      // device. A partial shim without them is worse than no storage at all.
      if (typeof localStorage.key === 'function' && typeof localStorage.length === 'number') {
        return localStorage;
      }
    }
  } catch {
    // fall through to memory
  }
  return memoryAdapter;
}

export const store: KeyValueStore = detectStore();

/** True when writes will survive a reload. */
export const isPersistentStorage = store !== memoryAdapter;

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = store.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Read cache: last known copy of each row, per table
// ---------------------------------------------------------------------------

export type CacheRow = { id: string } & Record<string, unknown>;
export type CacheTable = Record<string, CacheRow>;

export function readCache(table: string): CacheTable {
  return readJson<CacheTable>(`${CACHE_PREFIX}${table}`, {});
}

export function writeCache(table: string, rows: CacheTable): void {
  writeJson(`${CACHE_PREFIX}${table}`, rows);
}

export function upsertCacheRow(table: string, row: CacheRow): void {
  const cache = readCache(table);
  cache[row.id] = row;
  writeCache(table, cache);
}

export function removeCacheRow(table: string, id: string): void {
  const cache = readCache(table);
  if (id in cache) {
    delete cache[id];
    writeCache(table, cache);
  }
}

// ---------------------------------------------------------------------------
// Pending set: rows that exist locally but not (yet) on the server
// ---------------------------------------------------------------------------

export function readPending(table: string): Set<string> {
  return new Set(readJson<string[]>(`${PENDING_PREFIX}${table}`, []));
}

function writePending(table: string, ids: Set<string>): void {
  writeJson(`${PENDING_PREFIX}${table}`, [...ids]);
}

export function markPending(table: string, id: string): void {
  const ids = readPending(table);
  ids.add(id);
  writePending(table, ids);
}

export function markSynced(table: string, id: string): void {
  const ids = readPending(table);
  if (ids.delete(id)) writePending(table, ids);
}

// ---------------------------------------------------------------------------
// Outbound queue
// ---------------------------------------------------------------------------

export type QueueOp = 'upsert' | 'delete';

export interface QueueEntry {
  /** Queue entry id (not the row id). */
  id: string;
  /** Target table. */
  table: string;
  op: QueueOp;
  /** Row id the operation applies to. */
  row_id: string;
  /** Upsert payload (row-shaped, without owner_id: the database fills that). */
  payload: Record<string, unknown>;
  created_at: string;
  attempts: number;
  /** Epoch ms before which this entry should not be retried. */
  next_attempt_at: number;
  last_error?: string;
}

export function readQueue(): QueueEntry[] {
  const queue = readJson<QueueEntry[]>(QUEUE_KEY, []);
  return Array.isArray(queue) ? queue : [];
}

export function writeQueue(queue: QueueEntry[]): void {
  writeJson(QUEUE_KEY, queue);
}

export function enqueue(entry: QueueEntry): void {
  const queue = readQueue();
  // One entry per row: a later write to the same row replaces the earlier one.
  const next = queue.filter((item) => !(item.table === entry.table && item.row_id === entry.row_id));
  next.push(entry);
  writeQueue(next);
}

export function dequeue(entryId: string): void {
  writeQueue(readQueue().filter((item) => item.id !== entryId));
}

export function clearQueue(): void {
  writeQueue([]);
}

/**
 * Remove everything this app stored on the device: the row caches, the pending
 * flags and (unless asked to keep it) the outbound queue.
 *
 * Called on sign-out and account deletion. `keepQueue: true` is for the case
 * where the same user signs straight back in and should not lose queued edits;
 * the default is a full wipe, so nothing of the previous user's stays readable
 * on a shared device.
 */
export function clearLocalData(options: { keepQueue?: boolean } = {}): void {
  const doomed: string[] = [];
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (!key || !key.startsWith('hub.')) continue;
    if (options.keepQueue && key === QUEUE_KEY) continue;
    doomed.push(key);
  }
  for (const key of doomed) store.removeItem(key);
}
