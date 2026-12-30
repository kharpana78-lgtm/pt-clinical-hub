/**
 * The lecture recorder: a lecture is captured in one-minute chunks, each chunk is
 * transcribed on its own, and the transcript is stitched in order.
 *
 * Why chunks and not one file: a fifty-minute recording is one 50 MB body that no
 * edge function will take, and if the page is closed at minute forty the whole
 * hour is gone. A minute at a time means the words already spoken are already
 * transcribed and already on the device, and a closed tab costs at most the minute
 * that was in flight.
 *
 * Why a queue and not a loop of awaits: transcription is rate-limited (whisper on
 * the free key allows 1,800 audio-seconds an hour, 7,200 a day, at organisation
 * level). A queue that stops on the limit, keeps the chunk, and starts again when
 * the limit lifts is the difference between "the lecture is safe on your device and
 * will finish" and "the lecture is lost". The queue lives in the store, so it
 * survives a reload and a closed tab.
 */
import { getKV, setKV } from './storage'
import { supabaseAnonKey, supabaseUrl } from './supabase'

/** How long one chunk covers. Whisper is happiest with a minute at a time. */
export const CHUNK_SECONDS = 60

export type ChunkStatus = 'queued' | 'sending' | 'done' | 'failed'

export interface RecChunk {
  id: string
  /** Position in the lecture, from 0. The stitch reads this, never the array order. */
  index: number
  /** Seconds of audio this chunk holds, as measured by the recorder, not estimated. */
  seconds: number
  status: ChunkStatus
  /** What whisper returned for this chunk. */
  text?: string
  /** Why it failed, in words the reader can act on. */
  error?: string
  /** How many times it has been sent. */
  tries: number
  /** Set when the last attempt was refused for quota: the queue waits for the next run. */
  heldForQuota?: boolean
}

export interface RecSession {
  id: string
  title: string
  startedAt: number
  updatedAt: number
  endedAt?: number
  /** Seconds of audio captured in total. */
  seconds: number
  chunks: RecChunk[]
}

/**
 * The audio lives in its OWN database, not in the app's key-value store.
 *
 * The app's store is the thing that syncs between his devices: a record put there
 * is pushed to the other device on the next sync. A lecture's audio is minutes of
 * a person's voice, and it must not upload itself because he happened to sync his
 * notes. Keeping the blobs in a separate database that the sync never reads makes
 * that impossible by construction rather than by remembering to exclude a prefix.
 */
const AUDIO_DB = 'pt-hub-audio'
const AUDIO_STORE = 'chunks'

function audioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(AUDIO_DB, 1)
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains(AUDIO_STORE)) open.result.createObjectStore(AUDIO_STORE)
    }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
}

async function putAudio(key: string, blob: Blob): Promise<void> {
  const db = await audioDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readwrite')
    tx.objectStore(AUDIO_STORE).put(blob, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

async function getAudio(key: string): Promise<Blob | null> {
  const db = await audioDb()
  const value = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readonly')
    const request = tx.objectStore(AUDIO_STORE).get(key)
    request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null)
    request.onerror = () => reject(request.error)
  })
  db.close()
  return value
}

async function dropAudio(key: string): Promise<void> {
  const db = await audioDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readwrite')
    tx.objectStore(AUDIO_STORE).delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  db.close()
}

const SESSION_KEY = (id: string) => `rec.session:${id}`
const CURRENT_KEY = 'rec.current'

/** A stable id for a session: the start time plus a short random tail. */
export function newSessionId(now = Date.now()): string {
  return `rec-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export async function readSession(id: string): Promise<RecSession | null> {
  return (await getKV<RecSession | null>(SESSION_KEY(id), null)) ?? null
}

export async function writeSession(session: RecSession): Promise<RecSession> {
  const next = { ...session, updatedAt: Date.now() }
  await setKV(SESSION_KEY(next.id), next)
  await setKV(CURRENT_KEY, next.id)
  return next
}

export async function currentSessionId(): Promise<string | null> {
  return (await getKV<string | null>(CURRENT_KEY, null)) ?? null
}

export async function startSession(title: string, now = Date.now()): Promise<RecSession> {
  const session: RecSession = { id: newSessionId(now), title, startedAt: now, updatedAt: now, seconds: 0, chunks: [] }
  return writeSession(session)
}

/**
 * Add a chunk to the session. The audio goes to the local-only audio store, keyed
 * by the chunk id, so the synced record stays small and the recording never leaves
 * the device it was made on.
 */
export async function appendChunk(sessionId: string, blob: Blob, seconds: number): Promise<RecSession | null> {
  const session = await readSession(sessionId)
  if (!session) return null
  const index = session.chunks.length
  const id = `${sessionId}:${index}`
  // Local only: this never travels to another device.
  await putAudio(id, blob)
  const chunk: RecChunk = { id, index, seconds: Math.max(1, Math.round(seconds)), status: 'queued', tries: 0 }
  const next: RecSession = {
    ...session,
    seconds: session.seconds + chunk.seconds,
    chunks: [...session.chunks, chunk],
  }
  return writeSession(next)
}

export async function readChunkBlob(chunkId: string): Promise<Blob | null> {
  return getAudio(chunkId)
}

/**
 * Once a minute is transcribed, its audio can go: the words are what the lecture
 * is kept as, and holding an hour of opus on a phone for nothing is how a device
 * runs out of space mid-lecture. The record stays, so the transcript still knows
 * which minute it was.
 */
export async function releaseChunkAudio(chunkId: string): Promise<void> {
  await dropAudio(chunkId)
}

/** Base64 without a spread: a one-minute opus chunk is far past the argument limit. */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step))
  }
  return btoa(binary)
}

export interface TranscribeReply {
  text: string
  /** The chunk hit the audio quota: keep it and ask again later. */
  retry: boolean
  error?: string
}

/**
 * Send one chunk to the function's transcription branch.
 *
 * The body is `{ audio, mime }` and nothing else: no messages, no parts. The
 * function answers before it spends the day's chat allowance, because a recording
 * is not a generation and the two quotas are separate.
 */
export async function transcribeChunk(blob: Blob, signal?: AbortSignal): Promise<TranscribeReply> {
  const audio = await blobToBase64(blob)
  const response = await fetch(`${supabaseUrl}/functions/v1/ai`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ audio, mime: blob.type || 'audio/webm' }),
    signal,
  })
  const body = (await response.json().catch(() => null)) as { text?: string; error?: string; retry?: boolean } | null
  if (!response.ok) {
    return { text: '', retry: body?.retry === true || response.status === 429, error: body?.error ?? `HTTP ${response.status}` }
  }
  return { text: String(body?.text ?? '').trim(), retry: false }
}

export interface QueueProgress {
  done: number
  total: number
  /** The chunk being sent right now. */
  sending?: number
  /** Set when the queue stopped for the audio quota; the rest stay queued. */
  heldForQuota?: boolean
}

/**
 * Transcribe every queued chunk, in order, stopping only on the audio quota.
 *
 * A chunk that fails for another reason is tried twice and then marked failed, and
 * the queue carries on: one bad minute does not hold the other forty-nine. The
 * blob stays on the device either way, so a failed chunk can be asked again from
 * the transcript screen without re-recording anything.
 */
export async function runQueue(
  sessionId: string,
  onProgress?: (progress: QueueProgress) => void,
  signal?: AbortSignal,
): Promise<RecSession | null> {
  let session = await readSession(sessionId)
  if (!session) return null
  const total = session.chunks.length
  const report = (sending?: number, heldForQuota?: boolean) =>
    onProgress?.({ done: session!.chunks.filter((chunk) => chunk.status === 'done').length, total, sending, heldForQuota })

  for (const chunk of [...session.chunks]) {
    if (signal?.aborted) break
    if (chunk.status === 'done') continue
    const blob = await readChunkBlob(chunk.id)
    if (!blob) {
      session = await updateChunk(session.id, chunk.id, { status: 'failed', error: 'the audio for this minute is not on the device' })
      continue
    }
    let tries = chunk.tries
    for (;;) {
      if (signal?.aborted) return session
      tries += 1
      session = await updateChunk(session.id, chunk.id, { status: 'sending', tries })
      report(chunk.index)
      let reply: TranscribeReply
      try {
        reply = await transcribeChunk(blob, signal)
      } catch (error) {
        reply = { text: '', retry: true, error: error instanceof Error ? error.message : String(error) }
      }
      if (reply.retry) {
        // Quota, or a connection that dropped: the chunk keeps its place and the
        // queue stops here rather than burning the rest of the lecture on 429s.
        session = await updateChunk(session.id, chunk.id, { status: 'queued', tries: tries - 1, heldForQuota: true })
        report(undefined, true)
        return session
      }
      if (reply.error) {
        if (tries >= 2) {
          session = await updateChunk(session.id, chunk.id, { status: 'failed', error: reply.error, tries })
          break
        }
        continue
      }
      session = await updateChunk(session.id, chunk.id, { status: 'done', text: reply.text, tries, heldForQuota: false })
      // The words are kept, the audio is not: an hour of opus held for nothing is
      // how a phone runs out of space in the middle of the next lecture.
      await releaseChunkAudio(chunk.id).catch(() => undefined)
      break
    }
  }
  report()
  return session
}

async function updateChunk(sessionId: string, chunkId: string, patch: Partial<RecChunk>): Promise<RecSession> {
  const session = await readSession(sessionId)
  if (!session) throw new Error('session not found')
  const chunks = session.chunks.map((chunk) => (chunk.id === chunkId ? { ...chunk, ...patch } : chunk))
  return writeSession({ ...session, chunks })
}

/**
 * The transcript, in the order the lecture was spoken.
 *
 * Chunks are stitched by their index, not by the order they finished: two chunks
 * can be transcribed out of order when one is retried, and a transcript that says
 * the second half of the lecture before the first is worse than no transcript.
 * A chunk that has not landed leaves a marked gap rather than closing silently
 * over the missing minute.
 */
export function stitch(session: RecSession): string {
  const ordered = [...session.chunks].sort((a, b) => a.index - b.index)
  const parts: string[] = []
  for (const chunk of ordered) {
    const text = (chunk.text ?? '').trim()
    if (text) parts.push(text)
    else {
      const from = chunk.index * CHUNK_SECONDS
      parts.push(`[… ${Math.floor(from / 60)}:${String(from % 60).padStart(2, '0')} لم يُنقل بعد]`)
    }
  }
  return parts.join('\n\n')
}

/** How much of the lecture is transcribed, for the progress line. */
export function progress(session: RecSession): { done: number; failed: number; queued: number; total: number; seconds: number } {
  return {
    done: session.chunks.filter((chunk) => chunk.status === 'done').length,
    failed: session.chunks.filter((chunk) => chunk.status === 'failed').length,
    queued: session.chunks.filter((chunk) => chunk.status === 'queued' || chunk.status === 'sending').length,
    total: session.chunks.length,
    seconds: session.seconds,
  }
}
