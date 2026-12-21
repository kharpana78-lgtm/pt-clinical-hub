/**
 * Runtime test for the sync service, with no network and no Supabase project.
 *
 * Run with: npm test    (compiles src/lib to .test-build, then runs this file)
 *
 * It exercises the three states the app really lives in:
 *   1. no Supabase config      -> local-only, writes stay on the device
 *   2. offline / failing server -> writes queue up, reads fall back to cache
 *   3. server back             -> the queue drains, payloads are clean
 */

import assert from 'node:assert/strict';

// --- browser shims, installed before the modules load ----------------------
const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => {
    memory.set(key, String(value));
  },
  removeItem: (key) => {
    memory.delete(key);
  },
  key: (index) => [...memory.keys()][index] ?? null,
  get length() {
    return memory.size;
  },
};

let online = true;
Object.defineProperty(globalThis, 'navigator', {
  value: {
    get onLine() {
      return online;
    },
  },
  configurable: true,
  writable: true,
});

const calls = [];
let server = { fail: false, code: '500' };

function makeClient() {
  const readBuilder = (table) => {
    const builder = {
      select: () => builder,
      order: () => builder,
      limit: () => builder,
      eq: (column, value) => {
        calls.push({ table, op: 'eq', column, value });
        return builder;
      },
      or: (expression) => {
        calls.push({ table, op: 'or', expression });
        return builder;
      },
      lte: () => builder,
      then: (resolve, reject) =>
        Promise.resolve({
          data: [],
          error: server.fail ? { code: server.code, message: 'server said no' } : null,
        }).then(resolve, reject),
    };
    return builder;
  };

  const fakeExport = {
    format: 'pt-clinical-hub/v1',
    exported_at: new Date().toISOString(),
    user_id: 'user-1',
    profile: { display_name: 'Medo' },
    regions: [{ id: 'r1' }],
    library_items: [{ id: 'i1' }],
    notes: [],
    summaries: [],
    flashcards: [],
    quiz_attempts: [],
    cases: [],
    case_attempts: [],
    search_history: [],
  };

  return {
    rpc(name) {
      calls.push({ op: 'rpc', name });
      if (name === 'export_my_data') {
        return Promise.resolve({ data: server.fail ? null : fakeExport, error: null });
      }
      if (name === 'delete_my_account') {
        return Promise.resolve({ data: null, error: null });
      }
      return Promise.resolve({ data: null, error: { message: `unknown rpc ${name}` } });
    },
    auth: {
      signOut: () => {
        calls.push({ op: 'auth.signOut' });
        return Promise.resolve({ error: null });
      },
    },
    from(table) {
      return {
        upsert(values, options) {
          calls.push({ table, op: 'upsert', values, options });
          return Promise.resolve({
            error: server.fail ? { code: server.code, message: 'server said no' } : null,
          });
        },
        delete() {
          return {
            eq: (column, value) => {
              calls.push({ table, op: 'delete', column, value });
              return Promise.resolve({
                error: server.fail ? { code: server.code, message: 'server said no' } : null,
              });
            },
          };
        },
        select: (...args) => readBuilder(table).select(...args),
      };
    },
  };
}

const sync = await import('../.test-build/lib/sync.js');
const account = await import('../.test-build/lib/account.js');
const storage = await import('../.test-build/lib/storage.js');
const supabaseModule = await import('../.test-build/lib/supabase.js');

const results = [];
function ok(name) {
  results.push(name);
  console.log(`  ok  ${name}`);
}

// --- 1. no Supabase config: local-only ------------------------------------
sync.setSyncClient(null);
assert.equal(sync.syncMode(), 'local');

const local = await sync.saveItem({ title: 'Knee OA phonophoresis', tags: ['knee'] });
assert.equal(local.synced, false);
assert.equal(local.queued, true);
assert.equal(local.error, 'local-only');
assert.equal(local.row.folder, 'Unsorted');
assert.equal(local.row.type, 'research');
assert.ok(local.row.id);
ok('local-only save writes a complete row to the device cache');

const localList = await sync.listItems();
assert.equal(localList.length, 1);
assert.equal(localList[0].title, 'Knee OA phonophoresis');
ok('listItems reads from the cache when there is no backend');

// --- 2. offline with a client: queue, do not lose -------------------------
const client = makeClient();
sync.setSyncClient(client);
online = false;

const offlineNote = await sync.saveNote({
  item_id: local.row.id,
  title: 'Dosimetry',
  content_md: '1 MHz, 1 W/cm2',
});
assert.equal(offlineNote.synced, false);
assert.equal(offlineNote.error, 'offline');
assert.equal(sync.queueSize(), 2);
ok('offline save is queued, not dropped');

online = true;
server = { fail: true, code: '500' };
const failedItem = await sync.saveItem({ title: 'Rotator cuff special tests' });
assert.equal(failedItem.synced, false);
assert.equal(failedItem.queued, true);
assert.match(failedItem.error ?? '', /500/);
assert.equal(sync.queueSize(), 3);
ok('server error falls through to the queue');

const notesForItem = await sync.listNotes({ itemId: local.row.id });
assert.equal(notesForItem.length, 1);
ok('listNotes falls back to the cache when the read fails');

// --- 3. server comes back: drain the queue --------------------------------
calls.length = 0;
server = { fail: false, code: '500' };
const flush = await sync.flushQueue();
assert.equal(flush.skipped, false);
assert.equal(flush.flushed, 3);
assert.equal(flush.remaining, 0);
assert.equal(sync.queueSize(), 0);

const upserts = calls.filter((call) => call.op === 'upsert');
assert.equal(upserts.length, 3);
for (const call of upserts) {
  assert.ok(call.values.id, 'payload keeps the client-generated id');
  assert.equal('owner_id' in call.values, false, 'payload never sends owner_id');
  assert.equal(call.options.onConflict, 'id');
}
assert.deepEqual(
  upserts.map((call) => call.table).sort(),
  ['library_items', 'library_items', 'notes'],
);
ok('flushQueue drains the queue and upserts on id without owner_id');

const emptyFlush = await sync.flushQueue();
assert.equal(emptyFlush.skipped, true);
ok('flushQueue is a no-op on an empty queue');

// --- 4. a write the database will never accept stops retrying -------------
server = { fail: true, code: '42501' };
const blocked = await sync.saveCase({ title: 'Anterior knee pain', steps: [] });
assert.equal(blocked.queued, true);
await sync.flushQueue();
assert.equal(sync.queueSize(), 1, 'row stays on the device');
const entries = JSON.parse(memory.get('hub.queue.v1'));
assert.equal(entries[0].attempts, 8, 'permanent error exhausts the retry budget');

calls.length = 0;
const second = await sync.flushQueue();
assert.equal(second.flushed, 0);
assert.equal(calls.length, 0, 'no further attempts after a permanent error');
ok('permanent errors keep the row local and stop retrying');

// --- 5. attempts route to the right tables --------------------------------
server = { fail: false, code: '500' };
calls.length = 0;
await sync.saveAttempt('quiz', { score: 72, weak_topics: ['dosimetry'] });
await sync.saveAttempt('case', {
  case_id: blocked.row.id,
  score: 80,
  completed: true,
  completed_at: new Date().toISOString(),
});
assert.deepEqual(
  calls.map((call) => call.table),
  ['quiz_attempts', 'case_attempts'],
);
const quizRow = calls[0].values;
assert.equal(quizRow.max_score, 100);
assert.deepEqual(quizRow.weak_topics, ['dosimetry']);
ok('saveAttempt writes to quiz_attempts and case_attempts');

const quizList = await sync.listAttempts('quiz');
assert.ok(Array.isArray(quizList));
ok('listAttempts returns a list in every mode');

// --- 6. offline search filters the cache ---------------------------------
online = false;
const searchHits = await sync.listItems({ search: 'rotator' });
assert.equal(searchHits.length, 1);
assert.equal(searchHits[0].title, 'Rotator cuff special tests');
ok('offline listItems honours the search filter');

// --- 7. storage paths follow the policy convention ------------------------
const objectPath = storage.buildObjectPath('11111111-1111-1111-1111-111111111111', '../../etc/pass wd.pdf', 1700000000);
assert.match(objectPath, /^11111111-1111-1111-1111-111111111111\/1700000000-[A-Za-z0-9._-]+$/);
assert.equal(objectPath.includes('..'), false, 'path traversal is stripped');
assert.equal(storage.buildObjectPath('u1', 'lecture 3 (knee).pdf', 1).split('/')[1], '1-lecture-3-knee-.pdf');
ok('storage paths are <uid>/<timestamp>-<safe name> and cannot escape the folder');

// --- 8. export, delete, sign-out -----------------------------------------
server = { fail: false, code: '500' };
calls.length = 0;
const exported = await account.exportMyData(client);
assert.equal(exported.user_id, 'user-1');
assert.deepEqual(calls.map((call) => call.name), ['export_my_data']);
ok('exportMyData calls the export_my_data RPC and returns the document');

assert.equal(
  account.canUseAccountFeatures(),
  false,
  'no env vars in this test, so the app reports account features as unavailable',
);

await account.deleteMyAccount(client);
assert.deepEqual(
  calls.slice(-2).map((call) => call.name ?? call.op),
  ['delete_my_account', 'auth.signOut'],
);
const leftoverKeys = Object.keys(Object.fromEntries(memory)).filter((key) => key.startsWith('hub.'));
assert.deepEqual(leftoverKeys, [], 'deleting the account wipes every local key');
ok('deleteMyAccount calls the RPC, signs out and clears the device');

// sign-out on its own also wipes the device copy
await sync.saveItem({ title: 'written after the wipe' });
assert.ok(Object.keys(Object.fromEntries(memory)).some((key) => key.startsWith('hub.cache.v1.')));
await supabaseModule.signOut();
const afterSignOut = Object.keys(Object.fromEntries(memory)).filter((key) => key.startsWith('hub.'));
assert.deepEqual(afterSignOut, [], 'sign-out clears caches, pending flags and the queue');
ok('signOut clears local caches');

console.log(`\n${results.length} checks passed`);
