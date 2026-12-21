/**
 * Sync service for the PT Clinical Hub.
 *
 * Shape of every write:
 *   1. write the row to the device cache (so the UI updates immediately);
 *   2. try Supabase;
 *   3. if the network, the session or the config is missing, park the write in
 *      a persistent queue and retry it later (on `online`, on tab focus, and
 *      every 30 s while something is waiting).
 *
 * Every write is an upsert keyed by a client-generated UUID, so replaying a
 * queued write is harmless: the same row is written twice, not duplicated.
 *
 * With no Supabase env vars at all (`supabase === null`) this module is a
 * working local store: reads come from the cache, writes stay on the device,
 * and `syncMode()` reports 'local'.
 */

import { getCurrentUserId, getSupabaseClient, type HubClient } from './supabase.js';
import {
  dequeue,
  enqueue,
  markPending,
  markSynced,
  readCache,
  readPending,
  readQueue,
  removeCacheRow,
  upsertCacheRow,
  writeCache,
  writeQueue,
  type CacheRow,
  type QueueEntry,
} from './local-store.js';
import type {
  CaseDifficulty,
  CaseSource,
  InsertOf,
  ItemType,
  Json,
  RowOf,
  SummaryMode,
  TableName,
} from './database.types.js';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export type LibraryItem = RowOf<'library_items'>;
export type Note = RowOf<'notes'>;
export type Summary = RowOf<'summaries'>;
export type Flashcard = RowOf<'flashcards'>;
export type QuizAttempt = RowOf<'quiz_attempts'>;
export type CaseRow = RowOf<'cases'>;
export type CaseAttempt = RowOf<'case_attempts'>;
export type SearchHit = RowOf<'search_history'>;

export type ItemInput = InsertOf<'library_items'>;
export type NoteInput = InsertOf<'notes'>;
export type SummaryInput = InsertOf<'summaries'>;
export type FlashcardInput = InsertOf<'flashcards'>;
export type CaseInput = InsertOf<'cases'>;
export type QuizAttemptInput = InsertOf<'quiz_attempts'>;
export type CaseAttemptInput = InsertOf<'case_attempts'>;
export type SearchHitInput = InsertOf<'search_history'>;

export type AttemptKind = 'quiz' | 'case';

export type SyncState = 'local-only' | 'syncing' | 'synced' | 'error';

/** How a single write ended up. */
export interface SaveResult<T> {
  /** The row as stored on the device. */
  row: T;
  /** True when Supabase acknowledged the write. */
  synced: boolean;
  /** True when the write is waiting in the retry queue. */
  queued: boolean;
  /** Why it did not reach Supabase (undefined when it did). */
  error?: string;
}

export interface FlushSummary {
  flushed: number;
  remaining: number;
  /** True when nothing was attempted (offline, local-only, or empty queue). */
  skipped: boolean;
}

export interface ListItemsOptions {
  regionId?: string | null;
  folder?: string;
  type?: ItemType;
  /** Free text over title / folder / blurb / citation. */
  search?: string;
  limit?: number;
}

export interface ListNotesOptions {
  itemId?: string | null;
  search?: string;
  limit?: number;
}

export interface ListAttemptsOptions {
  itemId?: string | null;
  caseId?: string | null;
  limit?: number;
}

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

const TABLES_WITH_UPDATED_AT = new Set<string>([
  'profiles',
  'regions',
  'library_items',
  'notes',
  'summaries',
  'flashcards',
  'cases',
]);

/** Retries stop after this many attempts; the row stays on the device. */
const MAX_ATTEMPTS = 8;
const QUEUE_POLL_MS = 30_000;

function isoNow(): string {
  return new Date().toISOString();
}

let idCounter = 0;

/** RFC 4122 v4 id, with a fallback for browsers without crypto.randomUUID. */
export function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();

  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else {
    const seed = `${Date.now().toString(16)}${(idCounter += 1).toString(16)}`;
    for (let i = 0; i < 16; i += 1) bytes[i] = ((Number.parseInt(seed[i % seed.length] ?? '0', 16) * 16) + i) % 256;
  }

  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** navigator.onLine is only a hint, but a false reading is reliable enough. */
export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/** 'cloud' when a Supabase client exists, otherwise 'local'. */
export function syncMode(): 'cloud' | 'local' {
  return activeClient() ? 'cloud' : 'local';
}

// Test / embedding seam: swap the client without touching env vars.
let injectedClient: HubClient | null | undefined;
export function setSyncClient(client: HubClient | null): void {
  injectedClient = client;
  cachedUserId = null;
}

function activeClient(): HubClient | null {
  return injectedClient === undefined ? getSupabaseClient() : injectedClient;
}

let cachedUserId: string | null = null;
async function currentUserId(): Promise<string | null> {
  if (cachedUserId) return cachedUserId;
  cachedUserId = await getCurrentUserId();
  return cachedUserId;
}

// ---------------------------------------------------------------------------
// Change notifications (for a "2 items waiting" badge)
// ---------------------------------------------------------------------------

export type SyncListener = (state: SyncState, info: { pending: number }) => void;
const listeners = new Set<SyncListener>();

export function onSyncChange(listener: SyncListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(state: SyncState): void {
  const info = { pending: readQueue().length };
  for (const listener of listeners) {
    try {
      listener(state, info);
    } catch {
      // a broken listener must not break a save
    }
  }
}

/** How many writes are waiting to reach Supabase. */
export function queueSize(): number {
  return readQueue().length;
}

/** Ids of rows that exist on this device but not yet on the server. */
export function pendingIds(table: TableName): string[] {
  return [...readPending(table)];
}

// ---------------------------------------------------------------------------
// Gateway: one table-agnostic seam over the typed client
// ---------------------------------------------------------------------------

interface DbError {
  code?: string;
  message: string;
}

interface Gateway {
  upsert(
    values: Record<string, unknown>,
    options: { onConflict: string },
  ): Promise<{ error: DbError | null }>;
  remove(id: string): Promise<{ error: DbError | null }>;
}

/**
 * supabase-js types `from()` per literal table name. The queue is deliberately
 * table-agnostic, so the widening happens here, once, instead of sprinkling
 * casts through the module. Reads below use literal table names and stay fully
 * typed.
 */
function gateway(client: HubClient, table: string): Gateway {
  const from = client.from.bind(client) as unknown as (name: string) => {
    upsert: (
      values: Record<string, unknown>,
      options: { onConflict: string },
    ) => Promise<{ error: DbError | null }>;
    delete: () => { eq: (column: string, value: string) => Promise<{ error: DbError | null }> };
  };
  const builder = from(table);
  return {
    upsert: (values, options) => builder.upsert(values, options),
    remove: (id) => builder.delete().eq('id', id),
  };
}

/** Errors that will never succeed on retry (bad row, wrong user, bad type). */
function isPermanent(code: string | undefined): boolean {
  return code === '42501' || code === '23514' || code === '23503' || code === '22P02';
}

// ---------------------------------------------------------------------------
// Row building and the write path
// ---------------------------------------------------------------------------

function stripUndefined(source: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/**
 * Fill in the columns the database would default, so the device cache holds a
 * complete row even when the write never leaves the browser. `owner_id` is the
 * signed-in user when known; it is stripped again before the network call, so
 * the database always applies its own `default auth.uid()`.
 */
async function buildRow<T extends TableName>(
  table: T,
  input: Record<string, unknown>,
  defaults: Record<string, unknown>,
): Promise<RowOf<T>> {
  const now = isoNow();
  const ownerId = await currentUserId();
  const row: Record<string, unknown> = {
    ...defaults,
    ...stripUndefined(input),
    id: (input.id as string | undefined) ?? newId(),
    owner_id: (input.owner_id as string | undefined) ?? ownerId ?? '',
    created_at: (input.created_at as string | undefined) ?? now,
  };
  if (TABLES_WITH_UPDATED_AT.has(table)) row.updated_at = now;
  return row as RowOf<T>;
}

function toPayload(row: CacheRow): Record<string, unknown> {
  const { owner_id: _ownerId, ...rest } = row;
  return rest;
}

function enqueueWrite(table: TableName, row: CacheRow, error?: string): void {
  markPending(table, row.id);
  enqueue({
    id: newId(),
    table,
    op: 'upsert',
    row_id: row.id,
    payload: toPayload(row),
    created_at: isoNow(),
    attempts: 0,
    next_attempt_at: 0,
    last_error: error,
  });
}

/**
 * Cache first, then network, then queue. Never throws for an offline device.
 */
async function persist<T extends TableName>(
  table: T,
  row: RowOf<T>,
): Promise<Omit<SaveResult<T>, 'row'>> {
  const cacheRow = row as unknown as CacheRow;
  upsertCacheRow(table, cacheRow);

  const client = activeClient();
  if (!client) {
    // No backend configured: keep the row on the device and leave it queued,
    // so adding the env vars later syncs the backlog instead of losing it.
    enqueueWrite(table, cacheRow, 'local-only');
    emit('local-only');
    return { synced: false, queued: true, error: 'local-only' };
  }

  if (!isOnline()) {
    enqueueWrite(table, cacheRow, 'offline');
    emit('error');
    return { synced: false, queued: true, error: 'offline' };
  }

  emit('syncing');
  const { error } = await gateway(client, table).upsert(toPayload(cacheRow), {
    onConflict: 'id',
  });

  if (!error) {
    markSynced(table, row.id);
    emit('synced');
    return { synced: true, queued: false };
  }

  enqueueWrite(table, cacheRow, `${error.code ?? 'error'}: ${error.message}`);
  emit('error');
  return {
    synced: false,
    queued: true,
    error: `${error.code ?? 'error'}: ${error.message}`,
  };
}

async function saveRow<T extends TableName>(
  table: T,
  input: Record<string, unknown>,
  defaults: Record<string, unknown> = {},
): Promise<SaveResult<RowOf<T>>> {
  const row = await buildRow(table, input, defaults);
  const result = await persist(table, row);
  return { row, ...result };
}

// ---------------------------------------------------------------------------
// Reads: server when possible, device cache otherwise
// ---------------------------------------------------------------------------

function rowTime(row: CacheRow): number {
  const stamp = (row.updated_at ?? row.created_at ?? row.taken_at ?? row.started_at) as
    | string
    | undefined;
  const parsed = stamp ? Date.parse(stamp) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Fold a server page into the cache. Rows still waiting in the queue win over
 * the server copy, because the local version is the newer edit.
 */
function mergeRemote<T extends CacheRow>(table: TableName, remote: T[]): void {
  const cache = readCache(table);
  for (const row of remote) cache[row.id] = row;
  for (const id of readPending(table)) {
    const local = cache[id];
    if (local) cache[id] = local;
  }
  writeCache(table, cache);
}

function localList<T>(
  table: TableName,
  predicate: (row: T) => boolean,
  limit: number,
): T[] {
  const cache = readCache(table);
  const rows = Object.values(cache) as unknown as T[];
  return rows
    .filter(predicate)
    .sort((a, b) => rowTime(b as CacheRow) - rowTime(a as CacheRow))
    .slice(0, limit);
}

function ilikeTerm(query: string): string {
  // PostgREST splits .or() on commas and parentheses; LIKE treats % and _ as
  // wildcards. Neutralise both, then quote the value.
  const cleaned = query.trim().replace(/["(),]/g, ' ').replace(/[\\%_]/g, (ch) => `\\${ch}`);
  return `"%${cleaned}%"`;
}

function searchFilter(query: string): string {
  const term = ilikeTerm(query);
  return ['title', 'folder', 'blurb', 'citation'].map((column) => `${column}.ilike.${term}`).join(',');
}

function matchesSearch(row: Record<string, unknown>, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return ['title', 'folder', 'blurb', 'citation'].some((key) =>
    String(row[key] ?? '').toLowerCase().includes(needle),
  );
}

// ---------------------------------------------------------------------------
// Library items
// ---------------------------------------------------------------------------

export async function saveItem(input: ItemInput): Promise<SaveResult<LibraryItem>> {
  return saveRow('library_items', input as Record<string, unknown>, {
    folder: 'Unsorted',
    source: 'manual',
    type: 'research',
    tags: [],
    authors: [],
    region_id: null,
    url: null,
    year: null,
    external_id: null,
    citation: null,
    blurb: null,
    metadata: {},
  });
}

export async function listItems(options: ListItemsOptions = {}): Promise<LibraryItem[]> {
  const limit = clampLimit(options.limit, 200);
  const client = activeClient();

  if (client && isOnline()) {
    let query = client
      .from('library_items')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (options.regionId) query = query.eq('region_id', options.regionId);
    if (options.folder) query = query.eq('folder', options.folder);
    if (options.type) query = query.eq('type', options.type);
    if (options.search) query = query.or(searchFilter(options.search));

    const { data, error } = await query;
    if (!error && data) {
      mergeRemote('library_items', data as LibraryItem[]);
      const rows = data as LibraryItem[];
      // Include edits that are still queued, so the list matches the editor.
      const pending = readPending('library_items');
      const fromServer = new Map(rows.map((row) => [row.id, row]));
      const cache = readCache('library_items');
      for (const id of pending) {
        const local = cache[id] as unknown as LibraryItem | undefined;
        if (local && matchesOptions(local, options)) fromServer.set(id, local);
      }
      return [...fromServer.values()]
        .sort((a, b) => rowTime(b as unknown as CacheRow) - rowTime(a as unknown as CacheRow))
        .slice(0, limit);
    }
  }

  return localList<LibraryItem>('library_items', (row) => matchesOptions(row, options), limit);
}

function matchesOptions(row: LibraryItem, options: ListItemsOptions): boolean {
  if (options.regionId && row.region_id !== options.regionId) return false;
  if (options.folder && row.folder !== options.folder) return false;
  if (options.type && row.type !== options.type) return false;
  if (options.search && !matchesSearch(row as unknown as Record<string, unknown>, options.search)) {
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Notes
// ---------------------------------------------------------------------------

export async function saveNote(input: NoteInput): Promise<SaveResult<Note>> {
  return saveRow('notes', input as Record<string, unknown>, {
    item_id: null,
    title: 'Untitled note',
    content_md: '',
    content_json: null,
    tags: [],
  });
}

export async function listNotes(options: ListNotesOptions = {}): Promise<Note[]> {
  const limit = clampLimit(options.limit, 200);
  const client = activeClient();

  if (client && isOnline()) {
    let query = client
      .from('notes')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (options.itemId) query = query.eq('item_id', options.itemId);
    if (options.search) query = query.or(searchFilter(options.search));

    const { data, error } = await query;
    if (!error && data) {
      mergeRemote('notes', data as Note[]);
      return data as Note[];
    }
  }

  return localList<Note>(
    'notes',
    (row) =>
      (!options.itemId || row.item_id === options.itemId) &&
      (!options.search || matchesSearch(row as unknown as Record<string, unknown>, options.search)),
    limit,
  );
}

// ---------------------------------------------------------------------------
// Quiz and case attempts
// ---------------------------------------------------------------------------

export function saveAttempt(
  kind: 'quiz',
  input: QuizAttemptInput,
): Promise<SaveResult<QuizAttempt>>;
export function saveAttempt(
  kind: 'case',
  input: CaseAttemptInput,
): Promise<SaveResult<CaseAttempt>>;
export async function saveAttempt(
  kind: AttemptKind,
  input: QuizAttemptInput | CaseAttemptInput,
): Promise<SaveResult<QuizAttempt> | SaveResult<CaseAttempt>> {
  if (kind === 'quiz') {
    const quiz = input as QuizAttemptInput;
    return saveRow('quiz_attempts', quiz as Record<string, unknown>, {
      item_id: null,
      region_id: null,
      quiz_title: null,
      score: 0,
      max_score: 100,
      weak_topics: [],
      answers: [],
      duration_seconds: null,
      taken_at: isoNow(),
    });
  }

  const attempt = input as CaseAttemptInput;
  return saveRow('case_attempts', attempt as Record<string, unknown>, {
    score: 0,
    max_score: 100,
    completed: false,
    step_results: [],
    duration_seconds: null,
    started_at: isoNow(),
    completed_at: null,
  });
}

export function listAttempts(
  kind: 'quiz',
  options?: ListAttemptsOptions,
): Promise<QuizAttempt[]>;
export function listAttempts(
  kind: 'case',
  options?: ListAttemptsOptions,
): Promise<CaseAttempt[]>;
export async function listAttempts(
  kind: AttemptKind,
  options: ListAttemptsOptions = {},
): Promise<QuizAttempt[] | CaseAttempt[]> {
  const limit = clampLimit(options.limit, 100);
  const client = activeClient();

  if (kind === 'quiz') {
    if (client && isOnline()) {
      let query = client
        .from('quiz_attempts')
        .select('*')
        .order('taken_at', { ascending: false })
        .limit(limit);
      if (options.itemId) query = query.eq('item_id', options.itemId);
      const { data, error } = await query;
      if (!error && data) {
        mergeRemote('quiz_attempts', data as QuizAttempt[]);
        return data as QuizAttempt[];
      }
    }
    return localList<QuizAttempt>(
      'quiz_attempts',
      (row) => !options.itemId || row.item_id === options.itemId,
      limit,
    );
  }

  if (client && isOnline()) {
    let query = client
      .from('case_attempts')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(limit);
    if (options.caseId) query = query.eq('case_id', options.caseId);
    const { data, error } = await query;
    if (!error && data) {
      mergeRemote('case_attempts', data as CaseAttempt[]);
      return data as CaseAttempt[];
    }
  }
  return localList<CaseAttempt>(
    'case_attempts',
    (row) => !options.caseId || row.case_id === options.caseId,
    limit,
  );
}

// ---------------------------------------------------------------------------
// Summaries, flashcards, cases, search history
// ---------------------------------------------------------------------------

export async function saveSummary(input: SummaryInput): Promise<SaveResult<Summary>> {
  return saveRow('summaries', input as Record<string, unknown>, {
    language: 'en',
    citations: [],
    model: null,
  });
}

export async function listSummaries(
  itemId: string,
  mode?: SummaryMode,
): Promise<Summary[]> {
  const client = activeClient();
  if (client && isOnline()) {
    let query = client
      .from('summaries')
      .select('*')
      .eq('item_id', itemId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (mode) query = query.eq('mode', mode);
    const { data, error } = await query;
    if (!error && data) {
      mergeRemote('summaries', data as Summary[]);
      return data as Summary[];
    }
  }
  return localList<Summary>(
    'summaries',
    (row) => row.item_id === itemId && (!mode || row.mode === mode),
    50,
  );
}

export async function saveFlashcard(input: FlashcardInput): Promise<SaveResult<Flashcard>> {
  return saveRow('flashcards', input as Record<string, unknown>, {
    item_id: null,
    note_id: null,
    hint: null,
    tags: [],
    box: 1,
    ease: 2.5,
    interval_days: 0,
    review_count: 0,
    lapses: 0,
    due_at: isoNow(),
    last_reviewed_at: null,
  });
}

/** Cards due now, soonest first - the review queue. */
export async function listDueFlashcards(limit = 50): Promise<Flashcard[]> {
  const capped = clampLimit(limit, 50);
  const client = activeClient();
  if (client && isOnline()) {
    const { data, error } = await client
      .from('flashcards')
      .select('*')
      .lte('due_at', isoNow())
      .order('due_at', { ascending: true })
      .limit(capped);
    if (!error && data) {
      mergeRemote('flashcards', data as Flashcard[]);
      return data as Flashcard[];
    }
  }
  const now = Date.now();
  return localList<Flashcard>(
    'flashcards',
    (row) => Date.parse(row.due_at) <= now,
    capped,
  ).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
}

export async function saveCase(input: CaseInput): Promise<SaveResult<CaseRow>> {
  return saveRow('cases', input as Record<string, unknown>, {
    region_id: null,
    item_id: null,
    difficulty: 'intermediate' as CaseDifficulty,
    scenario: '',
    steps: [],
    tags: [],
    source: 'manual' as CaseSource,
  });
}

export async function listCases(regionId?: string | null): Promise<CaseRow[]> {
  const client = activeClient();
  if (client && isOnline()) {
    let query = client
      .from('cases')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(200);
    if (regionId) query = query.eq('region_id', regionId);
    const { data, error } = await query;
    if (!error && data) {
      mergeRemote('cases', data as CaseRow[]);
      return data as CaseRow[];
    }
  }
  return localList<CaseRow>(
    'cases',
    (row) => !regionId || row.region_id === regionId,
    200,
  );
}

export async function logSearch(input: SearchHitInput): Promise<SaveResult<SearchHit>> {
  return saveRow('search_history', input as Record<string, unknown>, {
    sources: [],
    filters: {} as Json,
    result_count: null,
  });
}

// ---------------------------------------------------------------------------
// Offline queue
// ---------------------------------------------------------------------------

function backoffMs(attempts: number): number {
  return Math.min(2 ** attempts * 1000, 5 * 60 * 1000);
}

async function pushEntry(
  client: HubClient,
  entry: QueueEntry,
): Promise<{ error?: string; permanent?: boolean }> {
  const db = gateway(client, entry.table);
  const { error } =
    entry.op === 'delete'
      ? await db.remove(entry.row_id)
      : await db.upsert(entry.payload, { onConflict: 'id' });

  if (!error) return {};
  return {
    error: `${error.code ?? 'error'}: ${error.message}`,
    permanent: isPermanent(error.code),
  };
}

/**
 * Try to send everything in the queue. Safe to call often; it is a no-op when
 * offline, unconfigured or empty. Permanent failures (a row RLS will never
 * accept, a check-constraint violation) stop retrying but stay on the device,
 * so nothing the user typed is lost.
 */
export async function flushQueue(): Promise<FlushSummary> {
  const client = activeClient();
  const queue = readQueue();

  if (!client || !isOnline() || queue.length === 0) {
    return { flushed: 0, remaining: queue.length, skipped: true };
  }

  emit('syncing');
  const remaining: QueueEntry[] = [];
  let flushed = 0;

  for (const entry of queue) {
    if (entry.attempts >= MAX_ATTEMPTS || entry.next_attempt_at > Date.now()) {
      remaining.push(entry);
      continue;
    }

    const result = await pushEntry(client, entry);
    if (!result.error) {
      markSynced(entry.table as TableName, entry.row_id);
      dequeue(entry.id);
      flushed += 1;
      continue;
    }

    const attempts = result.permanent ? MAX_ATTEMPTS : entry.attempts + 1;
    remaining.push({
      ...entry,
      attempts,
      last_error: result.error,
      next_attempt_at: Date.now() + backoffMs(attempts),
    });
  }

  writeQueue(remaining);
  emit(remaining.length === 0 ? 'synced' : 'error');
  return { flushed, remaining: remaining.length, skipped: false };
}

/** Drop one queued write (used when the user deletes a row that never synced). */
export function dropQueuedWrite(table: TableName, rowId: string): void {
  writeQueue(readQueue().filter((entry) => !(entry.table === table && entry.row_id === rowId)));
  removeCacheRow(table, rowId);
  markSynced(table, rowId);
}

function clampLimit(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(Math.max(Math.trunc(value), 1), 1000);
}

// ---------------------------------------------------------------------------
// Automatic retries
// ---------------------------------------------------------------------------

let autoFlushStarted = false;

function startAutoFlush(): void {
  if (autoFlushStarted || typeof window === 'undefined') return;
  autoFlushStarted = true;

  window.addEventListener('online', () => {
    void flushQueue();
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void flushQueue();
    });
  }

  setInterval(() => {
    if (readQueue().length > 0) void flushQueue();
  }, QUEUE_POLL_MS);
}

startAutoFlush();
