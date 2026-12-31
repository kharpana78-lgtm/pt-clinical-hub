/**
 * Model access for the study engine.
 *
 * The key is the student's own: it is pasted once in Settings, kept in this
 * browser's localStorage, and never built into the bundle. Any OpenAI-compatible
 * endpoint works - Arena by default, Gemini or OpenAI by changing the base URL.
 */
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from './supabase'
import { recordUsage } from './usage'

export interface AiConfig {
  baseUrl: string
  model: string
  key: string
}

export interface AiUsage {
  model: string
  /** Which rung of the ladder answered: nvidia-free, arena, and so on. */
  provider?: string
  promptTokens?: number
  completionTokens?: number
  /** Cost reported by the provider. Null on a free rung, which is most of them. */
  cost?: number | null
}

export interface AiReply {
  text: string
  usage: AiUsage
  /**
   * Structures the answer named in Arabic, with the English they should have been.
   * The part still ships: every lane was tried and this is the best of them, and a
   * flagged answer beats a hole in the pack.
   */
  flagged?: Array<{ term: string; expected: string }>
  /** Parts this answer did not deliver, named for the reader. */
  issues?: string[]
  /** The parts the function accepted for this ask. */
  delivered?: string[]
}

/**
 * The lanes that are not answering, kept by the page because the page is the only
 * party that sees every request.
 *
 * The function parks a lane after three failures in a row, but its memory is an
 * isolate's memory: the next request can land on a different isolate, and then the
 * streak starts again from zero. That is what happened to nvidia-free this morning -
 * four timeouts across nineteen requests, and the parking rule never fired once,
 * because no single isolate ever saw three of them.
 *
 * So the page keeps the count and sends it as `laneHints`, which the function
 * already honours. Three real failures inside ten minutes parks the lane for five
 * minutes, and it comes back on its own when the window passes. Failures that never
 * left the function - "held for the retry pass", "not tried", "cooling down" - are
 * not failures of a lane and are not counted.
 */
const LEDGER_KEY = 'lane.ledger.v1'
const FAILS_TO_PARK = 3
// Thirty minutes, not ten: measured on the last hour of the log, a lane that is
// down fails 35 times in an hour with gaps longer than ten minutes between them,
// so the ten-minute window reset the count and the lane was never parked.
const FAIL_WINDOW_MS = 30 * 60_000
// Parked for half an hour, not five minutes. This is the probe: a lane with no
// answer in the last hour is out of the ladder, and it comes back the moment one
// of these half-hourly probes answers. A lane dead at four in the afternoon is
// often fine at two in the morning, and the rebuild depends on exactly that.
const PARK_MS = 30 * 60_000

interface LaneRecord {
  fails: number
  last: number
  parkedUntil: number
}

type LaneLedger = Record<string, LaneRecord>

function readLedger(): LaneLedger {
  try {
    const raw = localStorage.getItem(LEDGER_KEY)
    return raw ? (JSON.parse(raw) as LaneLedger) : {}
  } catch {
    return {}
  }
}

function writeLedger(ledger: LaneLedger): void {
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger))
  } catch {
    /* a browser with storage off still works, it just forgets */
  }
}

/** The hints the function takes: a parked lane is skipped by name, not discovered again. */
function laneHints(now = Date.now()): Array<{ provider: string; until: number }> {
  const ledger = readLedger()
  const hints: Array<{ provider: string; until: number }> = []
  for (const [provider, record] of Object.entries(ledger)) {
    if (record.parkedUntil > now) hints.push({ provider, until: record.parkedUntil })
  }
  return hints
}

/** What the response says about the lanes, folded into the ledger. */
function noteLanes(body: {
  provider?: string
  attempts?: Array<{ provider?: string; error?: string; until?: number }>
} | null): void {
  if (!body) return
  const now = Date.now()
  const ledger = readLedger()
  const touch = (name: string, failed: boolean, until = 0) => {
    if (!name) return
    const record = ledger[name] ?? { fails: 0, last: 0, parkedUntil: 0 }
    if (!failed) {
      ledger[name] = { fails: 0, last: now, parkedUntil: 0 }
      return
    }
    const fails = now - record.last <= FAIL_WINDOW_MS ? record.fails + 1 : 1
    // The provider's own answer beats our guess. A 429 carries the instant the lane
    // has capacity again, so the lane is parked until exactly then - that is what
    // replaces a fixed reset hour with a clock each lane keeps for itself.
    const told = until > now ? until : 0
    ledger[name] = {
      fails,
      last: now,
      parkedUntil: told || (fails >= FAILS_TO_PARK ? now + PARK_MS : record.parkedUntil),
    }
  }
  for (const attempt of body.attempts ?? []) {
    const error = String(attempt.error ?? '')
    // Only a real attempt that really failed counts. A lane that was skipped, held
    // or cooling down was never asked, so it has not failed.
    if (!error || /held for|not tried|cooling down|its day is spent|waiting it out|back in \d+ minutes/i.test(error)) continue
    touch(String(attempt.provider ?? ''), true, Number((attempt as { until?: number }).until ?? 0))
  }
  // The lane that answered is answering: its streak is over.
  if (body.provider) touch(body.provider, false)
  writeLedger(ledger)
}

const KEY_STORE = 'ai.key'
const BASE_STORE = 'ai.base'
const MODEL_STORE = 'ai.model'

export const AI_PRESETS = [
  { id: 'arena', label: 'Arena', baseUrl: 'https://api.arena.ai/v1', model: 'arena-auto' },
  { id: 'gemini', label: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
] as const

export function readAiConfig(): AiConfig | null {
  try {
    const key = localStorage.getItem(KEY_STORE) ?? ''
    if (!key) return null
    return {
      key,
      baseUrl: localStorage.getItem(BASE_STORE) || AI_PRESETS[0].baseUrl,
      model: localStorage.getItem(MODEL_STORE) || AI_PRESETS[0].model,
    }
  } catch {
    return null
  }
}

export function saveAiConfig(config: AiConfig): void {
  try {
    localStorage.setItem(KEY_STORE, config.key.trim())
    localStorage.setItem(BASE_STORE, config.baseUrl.trim().replace(/\/$/, ''))
    localStorage.setItem(MODEL_STORE, config.model.trim())
  } catch {
    /* storage disabled: the study engine stays off rather than pretending */
  }
}

export function clearAiConfig(): void {
  try {
    localStorage.removeItem(KEY_STORE)
  } catch {
    /* ignore */
  }
}

/** True when either the student's own key or the project proxy can answer. */
export function hasModel(): boolean {
  return readAiConfig() !== null || isSupabaseConfigured
}

export const hasAiKey = hasModel


/** Resolves when the browser reports it is back online, or after the cap. */
function waitForOnline(capMs: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || navigator.onLine) return resolve()
    const done = () => {
      window.removeEventListener('online', done)
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(done, capMs)
    window.addEventListener('online', done, { once: true })
  })
}

/** Calls the Supabase function that holds the project's own model key. */
async function proxyChat(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options: {
    maxTokens?: number
    temperature?: number
    signal?: AbortSignal
    json?: boolean
    heavy?: boolean
    /** The pack parts this request asks for, so the proxy can check the answer. */
    parts?: string[]
    /** Which weight class this ask belongs to, so the proxy can order providers. */
    route?: string
    /** Which pass this is for the part. A retry is where a slow lane gets its turn. */
    attempt?: number
  },
): Promise<AiReply> {
  const started = Date.now()
  const payload = JSON.stringify({
    messages,
    maxTokens: options.maxTokens ?? 4000,
    temperature: options.temperature ?? 0.2,
    json: options.json === true,
    heavy: options.heavy === true,
    // Without this the proxy cannot tell a pack with holes from a complete one.
    parts: options.parts,
    route: options.route,
    attempt: options.attempt ?? 1,
    // The lanes this page has watched fail three times in a row. The function skips
    // them by name instead of spending a request discovering them again.
    laneHints: laneHints(),
  })
  // A stalled upstream must not become a silent wait. The proxy holds its own
  // timeout per provider; this is the backstop for the whole call, and it is
  // rebuilt per attempt so a retry gets its own window rather than the remains
  // of the first one.
  // ONE window for the whole call, retries included. Giving the retry its own
  // fresh timeout is how a single call grew to 301,200 ms: 150 s, a 1.2 s pause,
  // another 150 s. A retry now gets whatever is left of this deadline.
  //
  // This is the OUTER backstop, and it has to sit above the function's own
  // budget (110 s heavy, 35 s light) but below the edge runtime's wall (about
  // 150 s). At 150 s here the two met: the runtime killed the socket first, the
  // client saw "Failed to fetch" with no attempt list, and it could not tell a
  // stuck lane from a lost connection. Now the function runs out first and
  // answers with what each rung said.
  const deadline = Date.now() + (options.heavy ? 135000 : 40000)
  // The clock this call owns, kept where the failure handler can read it: a
  // request that ends because the caller cancelled it is not a timeout, and the
  // only way to tell the two apart afterwards is to know whether this fired.
  let ownTimeout: AbortSignal | null = null
  const attempt = (remainingMs: number) => {
    const timeout = AbortSignal.timeout(Math.max(5000, remainingMs))
    ownTimeout = timeout
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
    return fetch(`${supabaseUrl}/functions/v1/ai`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: payload,
      signal,
    })
  }
  // A request that never answers still spends the day's allowance, so it is
  // recorded like any other failure. Without this the attempt line reads
  // "requests 0" while quota was spent, which is the one number he trusts.
  let response: Response
  const firstStarted = Date.now()
  try {
    response = await attempt(deadline - firstStarted)
  } catch (error) {
    const spent = Date.now() - firstStarted
    // A failure record has to say what failed and why, or the log cannot answer
    // the only question worth asking about a hung part: which endpoint, and was it
    // the clock or the network. "No provider" was the state of every failure row
    // tonight, and it is why the 80-second lane took an hour to name.
    const abortedNow = /abort|timeout|timed out/i.test(String(error))
    // A heavy ask is hedged: two lanes race, and the loser is cancelled the moment
    // the winner lands. That cancellation is not a failure and it is not a timeout.
    // Measured at 3,363 ms it was logged as "client timeout at 3s", which reads
    // like a cap firing at a lane that has no three-second cap, and it was reported
    // as one. Our own clock has not fired in that case, so it is named as what it
    // is: cancelled because the other lane answered first.
    const ownAborted = (ownTimeout as AbortSignal | null)?.aborted === true
    const cancelledByCaller = abortedNow && options.signal?.aborted === true && !ownAborted
    if (cancelledByCaller) {
      void recordUsage({
        ok: false,
        ms: Date.now() - started,
        model: 'cancelled (the other lane answered first)',
        provider: options.heavy ? 'heavy lane (cancelled)' : 'light lane (cancelled)',
      })
      throw new Error('The run was stopped')
    }
    void recordUsage({
      ok: false,
      ms: Date.now() - started,
      model: abortedNow ? `client timeout at ${Math.round(spent / 1000)}s` : 'client network failure',
      provider: options.heavy ? 'heavy lane (aborted client-side)' : 'light lane (aborted client-side)',
    })
    if (options.signal?.aborted) throw new Error('The run was stopped')
    const aborted = abortedNow
    // A retry is for a connection that dropped at once - Safari's "Load failed"
    // when the page went to the background, or a host that refused. A call that
    // used its whole window is not retried: the lane is slow or down, and asking
    // again only spends the reader's time twice.
    const worthRetrying = !aborted && spent < 20000 && deadline - Date.now() > 10000
    if (worthRetrying) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) await waitForOnline(20000)
      else await new Promise((resolve) => setTimeout(resolve, 1200))
      try {
        response = await attempt(deadline - Date.now())
      } catch (second) {
        void recordUsage({ ok: false, ms: Date.now() - started })
        throw new Error(
          /abort/i.test(String(second))
            ? 'The model did not answer in time'
            : 'The connection dropped before the model answered',
        )
      }
    } else if (aborted) {
      throw new Error('The model did not answer in time')
    } else {
      throw new Error('The connection dropped before the model answered')
    }
  }

  const body = (await response.json().catch(() => null)) as
    | {
        text?: string
        model?: string
        provider?: string
        usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number | null }
        finish?: string
        error?: string
        detail?: string
        attempts?: Array<{ provider?: string; model?: string; error?: string }>
        lastProvider?: string
        lastModel?: string
        flagged?: Array<{ term?: string; expected?: string }>
        issues?: string[]
        delivered?: string[]
      }
    | null
  const ms = Date.now() - started
  noteLanes(body)

  if (!response.ok || !body || body.error) {
    // A failed attempt spends quota exactly like a good one, so it is counted.
    // A failed call has to say which lanes it went through. Without this the usage
    // log records a failure with no provider at all, and the only question worth
    // asking about a failed part - which lane dropped it - has no answer.
    // One lane, not the rotation. The field holds the answer to "which lane dropped
    // this", and a list of nine candidates is not an answer: the row read as a
    // provider named "groq, groq-2, gemini, ..." with no model at all. The lane
    // that was last on the wire is the one that gets the field; the rest stay in
    // the message the reader can open.
    const lastTried = [...(body?.attempts ?? [])].reverse().find((attempt) => attempt.provider)
    void recordUsage({
      ok: false,
      ms,
      model: body?.model ?? body?.lastModel ?? lastTried?.model,
      provider: body?.provider ?? body?.lastProvider ?? lastTried?.provider,
      promptTokens: body?.usage?.prompt_tokens,
      completionTokens: body?.usage?.completion_tokens,
    })
    const reason = body?.error ?? `model proxy failed (HTTP ${response.status})`
    throw new Error(body?.detail ? `${reason}: ${body.detail}` : reason)
  }
  if (!body.text?.trim()) {
    void recordUsage({ ok: false, ms, model: body.model, provider: body.provider })
    throw new Error('The model returned an empty answer')
  }
  // A response that stopped at the ceiling is reported as a failure, because the
  // caller would otherwise parse the first half of an answer and call it done.
  if (body.finish === 'length') {
    void recordUsage({
      ok: false,
      ms,
      model: body.model,
      provider: body.provider,
      promptTokens: body.usage?.prompt_tokens,
      completionTokens: body.usage?.completion_tokens,
    })
    throw new Error('The answer was cut off before it finished')
  }
  const usage: AiUsage = {
    model: body.model ?? 'unknown',
    provider: body.provider,
    promptTokens: body.usage?.prompt_tokens,
    completionTokens: body.usage?.completion_tokens,
    cost: body.usage?.cost ?? null,
  }
  void recordUsage({
    ok: true,
    ms,
    model: usage.model,
    provider: usage.provider,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    costUsd: usage.cost ?? null,
  })
  // A flagged answer is still an answer: it ships, with the words to fix named.
  const flagged = (body.flagged ?? [])
    .map((entry) => ({ term: String(entry?.term ?? '').trim(), expected: String(entry?.expected ?? '').trim() }))
    .filter((entry) => entry.term)
  const issues = (body.issues ?? []).map((issue) => String(issue ?? '').trim()).filter(Boolean)
  const delivered = (body.delivered ?? []).map((part) => String(part ?? '').trim()).filter(Boolean)
  const extra = {
    ...(flagged.length ? { flagged } : {}),
    ...(issues.length ? { issues } : {}),
    ...(delivered.length ? { delivered } : {}),
  }
  return Object.keys(extra).length ? { text: body.text, usage, ...extra } : { text: body.text, usage }
}

/** Set when a saved key could not answer and the project proxy took over. */
export const FALLBACK_STORE = 'ai.fallback'

function markKeyFallback(reason: string): void {
  try {
    localStorage.setItem(FALLBACK_STORE, JSON.stringify({ at: Date.now(), reason: reason.slice(0, 160) }))
  } catch {
    /* the fallback still works; only the notice is lost */
  }
}

export function readKeyFallback(): { at: number; reason: string } | null {
  try {
    const raw = localStorage.getItem(FALLBACK_STORE)
    return raw ? (JSON.parse(raw) as { at: number; reason: string }) : null
  } catch {
    return null
  }
}

export function clearKeyFallback(): void {
  try {
    localStorage.removeItem(FALLBACK_STORE)
  } catch {
    /* ignore */
  }
}

/** One chat completion. Throws with the provider's own message on failure. */
export async function aiChat(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options: {
    maxTokens?: number
    temperature?: number
    signal?: AbortSignal
    json?: boolean
    heavy?: boolean
    parts?: string[]
    route?: string
    attempt?: number
  } = {},
): Promise<AiReply> {
  const config = readAiConfig()
  if (!config) {
    if (isSupabaseConfigured) return proxyChat(messages, options)
    throw new Error('No model key saved on this device and no cloud proxy configured')
  }
  try {
    return await directChat(config, messages, options)
  } catch (error) {
    // A saved key is a preference, not the only way in. When it cannot answer -
    // a dead host, a revoked key, a host that stopped allowing this origin - the
    // project's own access answers instead. Without this, one stale key in
    // localStorage fails every section forever, which is exactly what happened.
    if (!isSupabaseConfigured) throw error
    markKeyFallback(error instanceof Error ? error.message : String(error))
    return proxyChat(messages, options)
  }
}

/** The call to the key saved on this device, kept separate so it can be caught. */
async function directChat(
  config: AiConfig,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options: {
    maxTokens?: number
    temperature?: number
    signal?: AbortSignal
    json?: boolean
    heavy?: boolean
    parts?: string[]
    route?: string
    attempt?: number
  },
): Promise<AiReply> {
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      temperature: options.temperature ?? 0.2,
      max_tokens: options.maxTokens ?? 4000,
    }),
    signal: options.signal,
  })

  if (!response.ok) {
    let detail = `Model call failed (HTTP ${response.status})`
    try {
      const body = (await response.json()) as { error?: { message?: string } | string; message?: string }
      const message = typeof body.error === 'string' ? body.error : body.error?.message ?? body.message
      if (message) detail = message
    } catch {
      /* keep the status message */
    }
    throw new Error(detail)
  }

  const body = (await response.json()) as {
    model?: string
    choices?: Array<{ message?: { content?: string } }>
    usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number }
  }
  const text = body.choices?.[0]?.message?.content ?? ''
  if (!text.trim()) throw new Error('The model returned an empty answer')
  return {
    text,
    usage: {
      model: body.model ?? config.model,
      promptTokens: body.usage?.prompt_tokens,
      completionTokens: body.usage?.completion_tokens,
      cost: body.usage?.cost,
    },
  }
}
