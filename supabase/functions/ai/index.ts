// Study-engine proxy.
//
// The Arena API refuses browser requests (no CORS), so the page cannot call it
// directly. This function holds the key server-side and forwards the call, so
// the key never reaches the browser and the student's own project pays for the
// request. Deploy with ARENA_API_KEY set; OPENROUTER_API_KEY is the fallback so
// the site keeps answering when Arena runs out of credit.
//
// Deploy: Supabase dashboard -> Edge Functions -> Deploy a new function -> "ai"
//         paste this file, add secret ARENA_API_KEY, deploy.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// The publishable key ships in the page, so holding it proves nothing. These
// guards are what stop a stranger using this function as a free model proxy on
// the student's balance: only the site's own origins may call it, and each
// caller gets a small allowance per minute.
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ??
  'https://kharpana78-lgtm.github.io,http://localhost:5173,http://localhost:4173')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean)

const RATE_WINDOW_MS = 60_000
const RATE_LIMIT_SITE = 30
const RATE_LIMIT_OTHER = 5
const hits = new Map<string, { count: number; resetAt: number }>()

// Rungs that answered with nothing. Kept for the life of the instance so a dead
// rung is not asked again in the same session.

const clientIp = (req: Request) =>
  req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'

const overLimit = (ip: string, limit: number): boolean => {
  const now = Date.now()
  const entry = hits.get(ip)
  if (!entry || entry.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return false
  }
  entry.count += 1
  return entry.count > limit
}

const MAX_BODY_BYTES = 400_000

// The publishable key ships in the page, so anyone who reads the bundle can call
// this function. The origin check and the per-minute limits above slow that down
// but neither is a wall: any client that is not a browser can send the header.
// What actually protects the student's own quota is a project-wide daily ceiling,
// counted in the database so every instance shares it. It is set well above his
// own heaviest day (twenty lectures, generated lazily, is about 150 requests) and
// well below anything a stranger could drain.
const DAILY_CAP = Number(Deno.env.get('AI_DAILY_CAP') ?? '500')

/** Counts one request against today's ceiling. Fails open: a counter outage must not stop his studying. */
async function spendAllowance(): Promise<{ allowed: boolean; used: number }> {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const url = Deno.env.get('SUPABASE_URL') ?? ''
  if (!key || !url) return { allowed: true, used: 0 }
  try {
    const response = await fetch(`${url}/rest/v1/rpc/ai_spend`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_cap: DAILY_CAP }),
      signal: AbortSignal.timeout(4000),
    })
    if (!response.ok) return { allowed: true, used: 0 }
    const rows = (await response.json()) as Array<{ allowed?: boolean; used?: number }>
    const row = rows[0]
    return { allowed: row?.allowed !== false, used: row?.used ?? 0 }
  } catch {
    return { allowed: true, used: 0 }
  }
}

/**
 * Lanes that are demonstrably not answering, remembered across requests.
 *
 * qwen failed the first attempt on twenty of twenty spaced asks and was still tried
 * first on every one of them, so every request paid an attempt for a lane that had
 * not answered all morning. Three failures in a row inside ten minutes now parks
 * that lane for five minutes, and it comes back on its own when the window passes:
 * nothing to clear by hand, and a lane that starts answering again is tried again.
 *
 * Two rules keep it from ever costing an answer. It never fires when it would leave
 * fewer than two lanes standing, so there is always something to ask. And it only
 * ever skips; it never accepts an answer, so a pack cannot get thinner because of it.
 */
const laneStreak = new Map<string, { count: number; last: number; parkedUntil: number }>()
const LANE_FAILS_TO_PARK = 3
const LANE_FAIL_WINDOW_MS = 10 * 60_000
const LANE_PARK_MS = 5 * 60_000

function noteLaneFailure(name: string, error: string, now = Date.now()): void {
  // A 429 already has its own cooldown, and a quota is not a lane being broken.
  if (/429|quota|rate.?limit/i.test(error)) return
  const entry = laneStreak.get(name) ?? { count: 0, last: 0, parkedUntil: 0 }
  const count = now - entry.last <= LANE_FAIL_WINDOW_MS ? entry.count + 1 : 1
  laneStreak.set(name, {
    count,
    last: now,
    parkedUntil: count >= LANE_FAILS_TO_PARK ? now + LANE_PARK_MS : entry.parkedUntil,
  })
}

function noteLaneAnswer(name: string): void {
  laneStreak.delete(name)
}

function laneIsParked(name: string, now = Date.now()): boolean {
  const entry = laneStreak.get(name)
  return Boolean(entry && entry.parkedUntil > now && entry.count >= LANE_FAILS_TO_PARK)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const origin = req.headers.get('origin')
  const fromSite = origin !== null && ALLOWED_ORIGINS.includes(origin)
  if (origin !== null && !fromSite) return json({ error: 'origin not allowed' }, 403)
  if (overLimit(clientIp(req), fromSite ? RATE_LIMIT_SITE : RATE_LIMIT_OTHER)) {
    return json({ error: 'too many requests, slow down' }, 429)
  }

  let payload: {
    messages?: unknown
    maxTokens?: number
    temperature?: number
    model?: string
    json?: boolean
    heavy?: boolean
    attempt?: number
    /** Base64 audio for the recorder: one chunk of a lecture, not a generation. */
    audio?: string
    mime?: string
  }
  const raw = await req.text()
  if (raw.length > MAX_BODY_BYTES) return json({ error: 'request too large' }, 413)
  try {
    payload = JSON.parse(raw)
  } catch {
    return json({ error: 'body must be JSON' }, 400)
  }

  // A recording is not a generation. The recorder sends a lecture in sixty-second
  // chunks, each one transcribed by whisper on its own key and its own quota
  // (1,800 audio-seconds an hour, 7,200 a day), so this branch runs BEFORE the
  // chat allowance is spent: a student whose day of generation is finished can
  // still record and transcribe, and a recording never eats a chat request.
  if (typeof payload.audio === 'string' && payload.audio) {
    const audioKey = Deno.env.get('GROQ_AUDIO_KEY') ?? Deno.env.get('GROQ_API_KEY') ?? ''
    if (!audioKey) return json({ error: 'transcription is not configured' }, 500)
    // 12 MB of base64 is about nine minutes of opus; a chunk is a minute, so this
    // only fires on a body that is not what the recorder sends.
    if (payload.audio.length > 16_000_000) return json({ error: 'audio chunk too large' }, 413)
    let bytes: Uint8Array
    try {
      const binary = atob(payload.audio)
      bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    } catch {
      return json({ error: 'audio is not valid base64' }, 400)
    }
    const form = new FormData()
    form.append('file', new Blob([bytes], { type: payload.mime || 'audio/webm' }), 'chunk.webm')
    // turbo is the cheap whisper: 216x realtime, and a minute of lecture comes back
    // in about a second. Arabic is named so the model does not spend the first
    // seconds guessing the language.
    form.append('model', 'whisper-large-v3-turbo')
    form.append('language', 'ar')
    form.append('response_format', 'json')
    form.append('temperature', '0')
    try {
      const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${audioKey}` },
        body: form,
      })
      const body = (await res.json().catch(() => null)) as { text?: string; error?: { message?: string } } | null
      if (!res.ok) {
        // The quota answer is not a failure of the recording: the chunk is kept on
        // the device and asked again, so the words are never lost.
        const said = body?.error?.message ?? `transcription failed (HTTP ${res.status})`
        const limited = res.status === 429
        return json({ error: limited ? 'audio quota reached, the chunk waits on the device' : said, retry: limited, status: res.status }, limited ? 429 : 502)
      }
      const text = String(body?.text ?? '').trim()
      return json({ text, chars: text.length })
    } catch (error) {
      return json({ error: `transcription unreachable: ${error instanceof Error ? error.message : String(error)}`, retry: true }, 502)
    }
  }

  if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
    return json({ error: 'messages is required' }, 400)
  }

  const spend = await spendAllowance()
  if (!spend.allowed) {
    // The reader's own words, not a failure: the site still works, only the
    // generation waits for tomorrow.
    return json(
      {
        error: 'انتهت حصة اليوم من الموديل المجاني، وتعود غدًا. كل ما في الموقع يعمل من غير توليد.',
        cap: DAILY_CAP,
        used: spend.used,
      },
      429,
    )
  }

  const budget = Math.min(Number(payload.maxTokens) || 6000, 16000)
  // The parts the client actually asked for. A pack is nine parts, and a model
  // that answers six of them has not answered: without this the holes were saved
  // and the health check passed, because the summary and the points looked fine.
  const askedParts: string[] = Array.isArray(payload.parts) ? payload.parts.map((part: unknown) => String(part)) : []
  const wantsJson = payload.json === true
  const askedInArabic = /[\u0600-\u06FF]/.test(JSON.stringify(payload.messages ?? ''))
  const heavy = payload.heavy === true
  // Which pass this is for the part it asks about. The page retries a part that
  // failed, and the retry is the only place a slow lane can have the whole clock
  // to itself: on the first pass a rung that needs 80 s would eat every other
  // rung's turn, which is exactly how a section hung at 80.7 s four times in a row
  // while a lane that answers in 8 s sat behind it in the same group.
  const attemptNo = Math.max(1, Number(payload.attempt ?? 1))
  /**
   * What the page already knows about each lane, from its own persisted ledger.
   *
   * The function has no memory between requests, and a lane that answered 429 ten
   * seconds ago will answer 429 again. The page keeps the record - it sees every
   * response and every attempt list - so it sends what it knows: which lanes are in
   * a cooldown and how many requests each has spent today. A lane in cooldown is
   * skipped by name instead of being discovered again at the cost of a request.
   */
  const laneHints: Array<{ provider?: string; until?: number; spent?: boolean }> = Array.isArray(payload.laneHints)
    ? (payload.laneHints as Array<{ provider?: string; until?: number; spent?: boolean }>)
    : []
  const hintFor = (name: string) => laneHints.find((hint) => hint?.provider === name)

  interface Provider {
    name: string
    url: string
    key: string
    model: string
    openrouter?: boolean
    jsonFormat?: boolean
    headers?: Record<string, string>
    /** Measured worst case for this rung, when it is far from the default cap. */
    deadlineMs?: number
    /** Tried only on a retry pass, where it can have the whole budget. */
    late?: boolean
    /** Workers AI answers with { result: { response } }, not OpenAI choices. */
    workersAi?: boolean
    /** The endpoint takes no key at all, so no Authorization header is sent. */
    anonymous?: boolean
    /** This rung costs money. It is never named in the attempt list unless it ran. */
    paid?: boolean
    /**
     * Send chat_template_kwargs { enable_thinking: false } to this rung.
     *
     * Do not remove as noise. Measured 30 Dec on qwen4-35b-a3b: with thinking on (the
     * default) it spends the whole output ceiling reasoning and returns a 200 with an
     * EMPTY content field and finish_reason "length" - 14 attempts across four models
     * failed that way. With this flag the same heavy ask answered in 8.5-11.4 s, four
     * times out of five. Raising the ceiling instead only makes it think longer. Per
     * provider because the other lanes reject a field they do not document.
     */
    noThink?: boolean
  }

  const providers: Provider[] = []
  // The ladder is ordered cheapest first and the order here is the order tried:
  // NVIDIA's free endpoint, then OpenRouter's free models, then the paid keys.
  // Escalation is the loop below - a rung that empties, truncates or rate-limits
  // hands the request to the next one, and the reply says which rung answered.
  // Ordered by what each one measured on a real section of the student's own
  // lecture, fastest first: inkling-2-mini 18.8s and 22.5s on two runs, qwen at
  // most 96s, nemotron-super at most 105s and writing the least, inkling-small
  // returning nothing inside 105s, and lightning returning an empty answer on one
  // of its two runs. The slow and the unreliable ones stay in the list, last, so a
  // rung can be re-ordered with one line rather than rewritten.
  // inkling-2-small is gone: on a retry pass it took its whole 60-second cap and
  // returned nothing, twice. A rung that spends a minute to say nothing is worse
  // than a rung that is not there, and the four above it cover the same upstream.
  const NVIDIA_FREE_MODELS = [
    'thinkingmachines/inkling-2-mini',
    'qwen/qwen4-35b-a3b',
    'nvidia/nemotron-3.5-super-vl-120b-a12b',
    'nvidia/nemotron-3.5-lightning-30b-a3b',
  ]
  const nvidiaKey = Deno.env.get('NVIDIA_API_KEY') ?? ''
  if (nvidiaKey) {
    NVIDIA_FREE_MODELS.forEach((model, index) => {
      providers.push({
        name: index === 0 ? 'nvidia-free' : `nvidia-free-${index + 1}`,
        // Only the model measured with it: see noThink above.
        noThink: model === 'qwen/qwen4-35b-a3b',
        url: 'https://integrate.api.nvidia.com/v1/chat/completions',
        key: nvidiaKey,
        model,
      })
    })
  }
  // Each of these is a separate service with its own free quota, so the chain
  // buys headroom that no single provider can give. A provider is skipped when
  // its key is absent, and dropped when it rate-limits, empties or returns junk.
  const addOpenAiCompatible = (
    name: string,
    url: string,
    key: string,
    models: string[],
    extra: Record<string, string> = {},
    openrouter = false,
  ) => {
    if (!key) return
    models.forEach((model, index) => {
      providers.push({
        name: index === 0 ? name : `${name}-${index + 1}`,
        url,
        key,
        model,
        jsonFormat: true,
        headers: extra,
        openrouter,
      })
    })
  }
  // OpenRouter is a second free provider with its own quota, and the key for it
  // was already on this function and never used. The models below were read from
  // OpenRouter's live model list on 28 December 2026, filtered to the ones priced
  // at zero for both prompt and completion. Free model ids change: when one 404s
  // the rung fails and the chain moves on, so a stale id costs a rung, not a run.
  addOpenAiCompatible(
    'openrouter',
    'https://openrouter.ai/api/v1/chat/completions',
    Deno.env.get('OPENROUTER_API_KEY') ?? '',
    ['z-ai/glm-5.3:free', 'nvidia/nemotron-3.5-super-vl:free', 'prime-intellect/intellect-4:free'],
    {},
    true,
  )
  // The ids here are the ones this key answers on the OpenAI-compatible endpoint,
  // measured on 28 December 2026: gemini-2.5-flash and gemini-2.5-flash-lite both
  // answer 404 there ("is not found for API version v1main"), while the -latest
  // aliases answer. flash-lite in 2.1 s, flash in 40 s on the same one-word ask.
  addOpenAiCompatible('gemini', 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', Deno.env.get('GEMINI_API_KEY') ?? '', [
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
  ])
  // Its own deadline, from its own measured answers. On the hour to 16:17 gemini
  // was the only lane answering consistently: median real answer 16.1 s, slowest
  // 38.5 s. The shared 25-second retry cap was cutting it mid-answer, which reads
  // as a failure and sends the request to a lane that answers nothing. A lane is
  // cut below its own worst case, not at a round number that suits no one.
  for (const provider of providers) {
    if (provider.name.startsWith('gemini')) provider.deadlineMs = 45_000
  }
  // The ids are read from the key's own model list (28 December 2026), not from
  // memory: llama-3.3-70b-versatile and llama-3.1-8b-instant answered 404 on this
  // key, which is a rung that exists and can never answer.
  // Only the models on Groq's own free-tier table (console.groq.com/docs/rate-limits,
  // read 28 December 2026): gpt-oss-120b and qwen3.8-27b both carry 10 RPM, 100 RPD,
  // 8K TPM, 200K TPD. allam-2-7b is not on that table, so it is not a free model and
  // it is out of the free chain.
  // qwen leads its own group: measured on the Electro deck it answered in 8.2,
  // 8.5 and 15.6 s where gpt-oss-120b took 81.7 s for the same kind of ask. The
  // id order in this list used to decide the order tried, so the 82-second rung
  // went first and every part behind it paid for it. The slow rung stays in the
  // chain as the retry lane, with a deadline above its own worst case.
  addOpenAiCompatible('groq', 'https://api.groq.com/openai/v1/chat/completions', Deno.env.get('GROQ_API_KEY') ?? '', [
    'qwen/qwen3.8-27b',
    'openai/gpt-oss-120b',
  ])
  // A second Groq key, the owner's own, made on 31 December. Groq's free plan gives
  // each model 100 requests a day per key, so the same two models on a separate key
  // is another 200 requests a day, measured from Groq's own rate-limit headers on
  // this key the minute it was made: 99 of 100 remaining on both models.
  // The names are new (groq-3, groq-4) so the parking ledger and the lane hints keep
  // telling the two keys apart; the group label is still "groq", so the ordering
  // that puts Groq first puts these behind the first key's two rungs, not ahead.
  const groqKey2 = Deno.env.get('GROQ_API_KEY_2') ?? ''
  if (groqKey2) {
    addOpenAiCompatible('groq-3', 'https://api.groq.com/openai/v1/chat/completions', groqKey2, ['qwen/qwen3.8-27b'])
    addOpenAiCompatible('groq-4', 'https://api.groq.com/openai/v1/chat/completions', groqKey2, ['openai/gpt-oss-120b'])
  }
  // OVHcloud AI Endpoints is OUT, and the measurement is the reason. Its first call
  // answered 200 in 0.30 s, which is what made it look like a free trickle; its
  // response headers say ratelimit-limit 1 and x-ratelimit-limit-year 1, and a second
  // call to the same model, immediately after, came back 429 with retry-after 28847 -
  // one request per model per YEAR per IP. Three models answering once each is what I
  // mistook for capacity. A lane whose whole allowance is three requests a year is not
  // a lane, and it is not a trickle either.
  // Cerebras is deliberately absent. Its rate-limits page says there is no
  // permanently free tier: the free trial is $5 of credits granted only after a
  // verified payment method is added, the credits expire in 30 days, and the API
  // stays inactive without the card. A lane that can never run is worse than no lane:
  // it is a name in the order that costs a timeout to discover.

  // The rung whose real latency is ~82 s, measured twice on the student's own deck
  // (81.7 s and a success at the same second, against failures at 80.7-81.7 s).
  // It is not slow, it is large: it is the strongest free writer in the chain and
  // the one that produced the full-size pack. It gets a deadline above its own
  // worst case and it only runs on a retry pass, where nothing else is competing
  // for the clock.
  // 60 seconds, not 88. A retry budget of 70 s cannot fit an 88-second rung, and
  // the first retry after the budget changed proved it: groq-2 was recorded "not
  // tried (needs 88s, 70s left)" - the strongest free writer skipped on every retry
  // because its own deadline was larger than the whole budget. A rung that can never
  // start is worse than a slower one that does.
  const LATE_DEADLINE_MS = 60_000
  // The held rung is qwen now, not gpt-oss. gpt-oss carries the day: it has 63 of
  // its hundred left where qwen has 9, so qwen is the one kept back for a retry
  // pass and for the thin pool. Held rungs are skipped on a first pass, so leaving
  // gpt-oss held would have kept the fast-but-spent lane in front - which is
  // exactly what the first probe after the reorder showed: gpt-oss "held for the
  // retry pass", qwen answering, on 9 requests left.
  for (const provider of providers) {
    if (provider.model === 'qwen/qwen3.8-27b') {
      provider.late = true
      provider.deadlineMs = LATE_DEADLINE_MS
    }
    if (provider.model === 'openai/gpt-oss-120b') {
      provider.late = false
      provider.deadlineMs = LATE_DEADLINE_MS
    }
  }

  // Cloudflare Workers AI. Its endpoint is per account, and its answer is not an
  // OpenAI response: it returns { result: { response } }, so it carries its own
  // shape flag. It is a retry lane until it has been measured on a real part: the
  // whole point of the ladder's order is that nothing enters the first pass on
  // reputation, and an unmeasured lane in the critical path is how an 80-second
  // hang got in. It sits behind every measured lane and ahead of the paid rung.
  const cfAccount = Deno.env.get('CLOUDFLARE_ACCOUNT_ID') ?? ''
  const cfToken = Deno.env.get('CLOUDFLARE_API_TOKEN') ?? ''
  if (cfAccount && cfToken) {
    for (const model of ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct']) {
      providers.push({
        name: model.includes('70b') ? 'cloudflare' : 'cloudflare-2',
        url: `https://api.cloudflare.com/client/v4/accounts/${cfAccount}/ai/run/${model}`,
        key: cfToken,
        model,
        jsonFormat: true,
        late: true,
        deadlineMs: 30_000,
        workersAi: true,
      })
    }
  }

  // The last free rung was removed on 29 December. It was Kilo's gateway, and
  // across four live packs it never answered once: unreachable, timed out, failed,
  // and 70.7 s on a rung given 20. Two attempts to bound it cost two rounds and
  // bought nothing, so it is gone rather than tuned. What it was for - headroom
  // before the paid lane - is now the free cycles' job, and they are walked four
  // times before the paid lane is reached.

  // THERE IS NO PAID LANE. It is not disabled by a flag, not hidden behind an env
  // var, and not reachable on a retry pass: the rungs are gone from this function.
  //
  // His rule is that the site costs nothing now or later, and a lane that answers
  // when the free ones are exhausted is a bill waiting for a bad minute. The bad
  // minute is exactly when nobody is watching. So when the free chain is exhausted
  // the answer is a sentence, not a charge - see FREE_EXHAUSTED below.

  /**
   * The free chain, one entry per distinct provider.
   *
   * Not one entry per rung: five NVIDIA names sit behind one upstream, so a
   * "second cycle" that walked all five again would spend the whole cycle on a
   * service that is already down. A cycle is nvidia, then gemini, then groq,
   * then openrouter, and the second cycle starts at the top.
   */
  // Lanes that failed nine times in ten are not lanes, they are delays. Measured on
  // today's log: cloudflare-2 92% failed, cloudflare 82%, nvidia-free-2 77%, and
  // nvidia-free-3 / nvidia-free-4 / openrouter answered nothing at all across every
  // call they were given. Asking them costs seconds on every request and returns
  // nothing, so they are out of the ladder until one of them answers again.
  // cloudflare is out of this list on the owner's word: Workers AI gives 10,000
  // Neurons a day and 300 requests a minute on the free plan, resetting at midnight
  // UTC, and its earlier 82-92% failure rate was measured on a lane that had no
  // working credential (a 401, recorded on the retry pass). It stays late, so it
  // never leads a part, and its own 30-second deadline bounds it.
  const DEAD_LANE = /^(nvidia-free-2|nvidia-free-3|nvidia-free-4|openrouter|openrouter-2|openrouter-3)$/
  for (let index = providers.length - 1; index >= 0; index -= 1) {
    if (DEAD_LANE.test(providers[index].name)) providers.splice(index, 1)
  }

  const groups: Array<{ label: string; rungs: Provider[] }> = []
  const groupOf = (label: string) => groups.find((group) => group.label === label)
  const addToGroup = (label: string, provider: Provider) => {
    const found = groupOf(label)
    if (found) found.rungs.push(provider)
    else groups.push({ label, rungs: [provider] })
  }
  for (const provider of providers) {
    addToGroup(provider.name.replace(/-\d+$/, '').replace(/-alt$/, ''), provider)
  }
  // Groq holds two models with separate daily counters. The ladder used to try the
  // fast one first, which spent its 100 requests by early afternoon and left the
  // whole site on the slow lanes for the rest of the day: measured at 09:15 the
  // fast lane had room and answered in 2-3 s, at 14:15 it had 9 of 100 left and
  // every ask fell through to gpt-oss and gemini. The order is reversed: gpt-oss
  // carries the day, and qwen's hundred is kept for when the pool is thin.
  const groqGroup = groups.find((group) => group.label === 'groq')
  if (groqGroup) {
    groqGroup.rungs.sort((a, b) => Number(b.model.includes('gpt-oss')) - Number(a.model.includes('gpt-oss')))
  }

  // Speed first, and his call: Groq answers the same ask in a fraction of the time
  // the NVIDIA lane takes (0.1-0.3 s against 3-20 s measured on the same probe), so
  // it leads the free chain. The rest keep their order, and the paid lane stays out
  // of this list entirely.
  // Ordered by what each measured on the same one-word JSON ask: groq 0.1-0.3 s,
  // gemini flash-lite 2.1 s, nvidia 3-20 s, openrouter rate-limited on every probe.
  // His call put Groq ahead of NVIDIA and OpenRouter; gemini sits second on its
  // own measurement, not on preference.
  // Providers are ordered per ask, not globally. His split: the light parts go to
  // the fast lane, the heavy parts to the lane that writes at length. A part that
  // comes back empty or short is judged on its own below, so the request moves on
  // to the next provider rather than the pack saving with a hole.
  // Ranked by today's own log (825 attempts, 21:28): groq 105 answers / 33 failures,
  // groq-2 34 / 9, nvidia-free 36 answers against 97 failures and the slowest real
  // answers on the chain. The fastest and the most reliable lane leads; the one that
  // fails two times in three goes behind every lane that has not been measured as
  // worse, including cloudflare, which is unproven rather than bad.
  const FAST_ORDER = ['groq', 'gemini', 'cloudflare', 'nvidia-free']
  // Heavy asks used to open on NVIDIA, which takes 60-150 s a call and failed the
  // same two parts nine times in a row on a real deck. It now opens on the lanes
  // that answer in seconds; the per-part floor rejects a thin answer and the
  // request moves on, so a dead lane is abandoned in seconds, not minutes.
  // cloudflare stays last until it has answered once. It was put first on the retry
  // pass to be measured, and the measurement came back 401: the credential is not
  // accepted, so it is a lane that cannot answer yet and must not lead anything.
  // Measurement build: cloudflare leads the RETRY pass so one call measures it.
  // Gemini led the heavy pass and cost four long parts in a row this morning:
  // gemini-flash-lite failed a part over roughly 350 words at 79.6 s, 76.1 s,
  // 89.2 s and 87.8 s, and each time the next lane answered it. A lane that cannot
  // write a long answer does not get to be first on a long ask; the lanes measured
  // writing full packs (groq's qwen at 8-16 s, NVIDIA's inkling) go ahead of it and
  // it stays in the chain behind them.
  // Same ranking, with one difference the heavy parts force: gemini writes a long
  // answer more slowly than groq does, and nvidia-free timed out on 97 of its 133
  // attempts today, so it is last here too.
  const HEAVY_ORDER = ['groq', 'gemini', 'cloudflare', 'nvidia-free']
  const route = String(payload.route ?? '')
  const order = route === 'heavy' ? HEAVY_ORDER : FAST_ORDER
  groups.sort((a, b) => {
    const left = order.indexOf(a.label)
    const right = order.indexOf(b.label)
    return (left === -1 ? 99 : left) - (right === -1 ? 99 : right)
  })

  if (!providers.length) return json({ error: 'no model provider is configured on this function' }, 500)

  const stripFence = (value: string) => value.replace(/```(?:json)?/gi, '').trim()

  /** A free model that returns broken JSON is a failure, not an answer. */
  const looksUsable = (text: string): boolean => {
    if (!text.trim()) return false
    if (!wantsJson) return true
    const body = stripFence(text)
    const start = body.indexOf('{')
    const end = body.lastIndexOf('}')
    if (start === -1 || end <= start) return false
    try {
      JSON.parse(body.slice(start, end + 1))
      return true
    } catch {
      return false
    }
  }

  // A provider that accepts the request and then never answers is the failure we
  // actually hit: the browser sat on "retrying" for minutes with nothing to show.
  // Cap every attempt so a stalled upstream becomes a fast failure and the next
  // provider gets the turn.
  //
  // The cap and the budget are two different numbers, and confusing them is what
  // produced a five-minute part. The edge runtime kills this request at about
  // 150 s; a 90 s per-attempt cap plus one transient retry inside one rung is
  // 180 s, so a stalled lane died as a dropped connection at 148 s with no
  // attempt list and the client could only call it "Failed to fetch" and try the
  // whole thing again. Every attempt now draws from ONE budget that fits inside
  // the wall, and running out returns the attempts instead of a dead socket.
  //
  // Measured on the Electro deck: gemini answered the heavy parts in 2.4, 6.0 and
  // 8.3 s; groq in 2.9-4.6 s on the psychiatry deck. A lane that needs 40 s for
  // one part is not slow, it is stuck.
  //
  // 95 s, not 110: the gateway in front of the function cuts the connection at
  // about 112 s, measured twice tonight (a 502 that landed at 110.9 s, and a
  // dropped socket at 112.3 s). A budget that leaves only two seconds for the
  // function to write its own answer is a budget that still dies as a dropped
  // connection, which is the failure this whole change exists to remove.
  //
  // 80 s: the socket was cut at 96.8 s on two different parts after the budget was
  // set to 95, so the wall on this project is nearer 97 s than 112 s. The budget
  // has to sit well under the wall, not beside it.
  // A retry pass gets the room the slow lane needs (88 s) and still finishes
  // under the wall measured at ~97 s; a first pass gets 45 s, because its job is
  // to find the lane that answers in seconds, not to wait out the slow one.
  // The last free rung gets a slot of its own: the lanes ahead of it spend the
  // whole budget before it is reached, and without this the rung was recorded as
  // "not tried (out of time)" every time - a lane that exists and never answers.
  // Kilo answers in 3-15 seconds when it answers at all, so its slot is 20 seconds.
  // At 42 it added that much to every heavy request's total and still recorded
  // "not tried (out of time)": the reserve was being spent by the lanes ahead of it
  // rather than kept for it.
  // A heavy first pass gets 60 seconds, not 45: three free lanes at the 25-second
  // cap need 75, and at 45 the walk ran out after three lanes and fell through to
  // the paid one with the free chain unfinished.
  // 70 seconds on a heavy retry, not 92. Measured against the edge runtime: a retry
  // pass that ran 81.1 s was killed with HTTP 546 and no body, so the reader got a
  // dead connection instead of the list of what each rung said - no result and no
  // explanation, which is the worst outcome there is. 89.3 s returned normally on
  // another run, so the kill is not a clean wall-clock line and this budget does not
  // claim to sit under a fixed one: it sits under the lowest observed kill with room
  // left for the error path to be written and sent.
  const TOTAL_BUDGET_MS = payload.heavy === true ? (attemptNo >= 2 ? 70_000 : 60_000) : 30_000
  const budgetStarted = Date.now()
  const remainingBudget = () => TOTAL_BUDGET_MS - (Date.now() - budgetStarted)
  // First pass versus retry. A lane on the first pass has to hand over quickly:
  // four long parts this morning waited 76-89 seconds on one lane before the next
  // answered. The retry pass is where a lane that needs longer gets the clock to
  // itself, which is what the late rungs are for.
  // 25 seconds on a heavy first pass, not 40. Measured on a 627-word section: the
  // free lanes that write real answers did it in 4.3 s, 13.4 s and 22.5 s, and the
  // one that took the full 40 s answered nothing. A cap above what the useful lanes
  // need only gives a slow lane more of the reader's time.
  const FIRST_PASS_CAP_MS = payload.heavy === true ? 25_000 : 20_000
  const CALL_TIMEOUT_MS = attemptNo >= 2 ? (payload.heavy === true ? 60_000 : 25_000) : FIRST_PASS_CAP_MS
  const call = async (provider: Provider, maxTokens: number, overrideMessages?: unknown[], capOverrideMs?: number) => {
    let response: Response
    const left = remainingBudget()
    if (left < 12_000) {
      return { ok: false as const, error: `${provider.name} not tried (out of time)`, detail: '' }
    }
    // A rung whose own measured worst case cannot fit in what is left is not
    // started: starting it is what turned a slow lane into a cut call at the
    // budget's edge, which the page could only report as a timeout with no model.
    // The rung's own cap, or the smaller cap this pass gives it: a held rung that is
    // spent on a first pass runs at the first-pass cap, so the pass still ends inside
    // its budget instead of waiting out a 60-second rung.
    const cap = Math.min(provider.deadlineMs ?? CALL_TIMEOUT_MS, typeof capOverrideMs === 'number' ? capOverrideMs : Number.POSITIVE_INFINITY)
    // Judged against the cap this attempt actually gets, not the rung's own worst
    // case. A held rung spent on a first pass runs at the first-pass cap, and asking
    // whether 59 seconds can hold a 60-second rung refused it every time - which is
    // exactly how a lane is "held for the retry pass" 17 times and never runs.
    // A lane that needs sixty seconds and has fifty-four is not a lane that cannot
    // answer: it is a lane that gets fifty-four. Twenty spaced asks on the live
    // function recorded gpt-oss-120b "not tried (needs 60s, 54s left)" eight times
    // in twenty, and gemini skipped the same way - the two lanes that actually
    // carry the work, refused for the last few seconds of the budget. The rung now
    // runs on what is left, down to a floor below which a cut call spends a request
    // and returns nothing: under that floor it is still skipped, honestly.
    const MIN_USEFUL_MS = 25_000
    const usable = cap > left && left >= MIN_USEFUL_MS ? left : cap
    if (usable > left) {
      return {
        ok: false as const,
        error: `${provider.name} not tried (needs ${Math.round(cap / 1000)}s, ${Math.round(left / 1000)}s left)`,
        detail: '',
      }
    }
    // The deadline has to cover the body, not just the request. The abort signal
    // alone was measured failing that: a rung whose own deadline was 20 seconds
    // recorded 67,454 ms, because the lane answered its headers early and then
    // streamed the body for a minute, and the signal never cut a body already in
    // flight. The timer below rejects whatever is in flight - headers or body - at
    // the cap; the abort is kept as well, so the socket is closed instead of left
    // open behind a request nobody is waiting for.
    const wallMs = Math.max(5_000, Math.min(usable, left))
    const controller = new AbortController()
    let wallTimer: ReturnType<typeof setTimeout> | null = null
    const wall = new Promise<never>((_, reject) => {
      wallTimer = setTimeout(() => {
        controller.abort()
        reject(new Error('deadline exceeded'))
      }, wallMs)
    })
    // If the call wins the race, this promise still rejects at the cap later. It is
    // handled here so a finished request never surfaces as an unhandled rejection.
    wall.catch(() => {})
    let raw = ''
    try {
      const raced = await Promise.race([
        (async () => {
          const res = await fetch(provider.url, {
            signal: controller.signal,
            method: 'POST',
        headers: {
          ...(provider.anonymous ? {} : { Authorization: `Bearer ${provider.key}` }),
          'Content-Type': 'application/json',
          ...(provider.headers ?? {}),
          ...(provider.openrouter ? { 'HTTP-Referer': 'https://kharpana78-lgtm.github.io/pt-clinical-hub/', 'X-Title': 'PT Clinical Hub' } : {}),
        },
        body: JSON.stringify({
          model: provider.model,
          messages: overrideMessages ?? payload.messages,
          temperature: payload.temperature ?? 0.2,
          // The Kilo rung thinks before it writes and its thinking is charged to the
          // same ceiling; at the lane's normal ceiling it finished "length" with no
          // content at all. It gets room for the reasoning and the answer.
          // The no-think rung writes its answer in one pass with no reasoning budget to
          // spend first, and at 1,200 it was cut before it finished. 1,600 is the size
          // it answered at in the measurement (8.5-11.4 s).
          max_tokens: Math.min(provider.noThink ? Math.max(maxTokens, 1600) : maxTokens, 16000),
          // Only the providers that document this field get it. NVIDIA's endpoint
          // answers 503 when it receives a field it does not expect, which is how
          // the free lane looked "down" while it was answering curl perfectly.
          ...(provider.jsonFormat === true && wantsJson ? { response_format: { type: 'json_object' } } : {}),
          // See Provider.noThink: a thinking model with a token ceiling reasons until it
          // is cut and never writes the answer.
          ...(provider.noThink ? { chat_template_kwargs: { enable_thinking: false } } : {}),
        }),
          })
          // Read inside the same race: a body that never ends is the failure this
          // wall exists for.
          const text = await res.text()
          return { res, text }
        })(),
        wall,
      ])
      response = raced.res
      raw = raced.text
    } catch (error) {
      // A dead host, a dropped connection or the deadline above is a provider
      // failure, never a crash. Matched case-insensitively: Deno's abort reads
      // "AbortError: The operation was aborted", and that capital A was enough to
      // label a timed-out rung "unreachable" - a different fault, with a different
      // fix, and the label is what the page shows.
      const said = String(error)
      const timedOut = /deadline exceeded|abort|timed out|timeout/i.test(said)
      return { ok: false as const, error: timedOut ? `${provider.name} timed out` : `${provider.name} unreachable`, detail: said.slice(0, 200) }
    } finally {
      if (wallTimer) clearTimeout(wallTimer)
    }
    if (!response.ok) {
      // A 429 carries the wait it wants. Reading it is the difference between
      // backing off for two seconds and spending the reader's minute on the wrong
      // lanes.
      const retryAfter = Number(response.headers.get('retry-after'))
      const capped = Number.isFinite(retryAfter) && retryAfter > 0
      // Two different numbers from one header. waitMs is how long this request will
      // sit before it tries the same rung again, and it stays short so one request
      // does not spend the reader's minute. untilMs is what the provider actually
      // said: the instant that lane has capacity again. The page stores that, so a
      // lane comes back at the moment it says it will rather than after a guessed
      // backoff - which is what makes a fixed reset hour unnecessary.
      const waitMs = response.status === 429 && capped ? Math.min(retryAfter * 1000, 15_000) : 0
      const untilMs = response.status === 429 && capped ? Date.now() + retryAfter * 1000 : 0
      return { ok: false as const, error: `${provider.name} ${response.status}`, detail: raw.slice(0, 300), waitMs, untilMs }
    }
    try {
      const parsed = JSON.parse(raw) as {
        choices?: Array<{ finish_reason?: string; message?: { content?: string | Array<{ text?: string }>; reasoning_content?: string } }>
        model?: string
        usage?: Record<string, unknown>
        result?: { response?: string }
        success?: boolean
        errors?: Array<{ message?: string }>
      }
      // Workers AI: one shape of its own, and a failure that arrives with a 200.
      if (provider.workersAi) {
        if (parsed.success === false) {
          return { ok: false as const, error: `${provider.name} ${parsed.errors?.[0]?.message ?? 'rejected the request'}`, detail: raw.slice(0, 200) }
        }
        const result = parsed.result as
          | { response?: string; choices?: Array<{ message?: { content?: string } }>; usage?: Record<string, unknown> }
          | undefined
        const answer =
          (typeof result?.response === 'string' && result.response) ||
          (typeof result?.choices?.[0]?.message?.content === 'string' ? result.choices[0].message.content : '')
        if (!answer.trim()) {
          // Say what came back, not just that it was empty: an empty answer with a
          // 200 has a shape, and without the keys the next look is a guess.
          const shape = JSON.stringify(parsed).slice(0, 240)
          return { ok: false as const, error: `${provider.name} empty answer (shape: ${shape})`, detail: '' }
        }
        return { ok: true as const, text: answer, model: provider.model, usage: result?.usage ?? {}, finish: 'stop' }
      }
      const choice = parsed.choices?.[0]
      const content = choice?.message?.content
      const joined = Array.isArray(content) ? content.map((part) => part?.text ?? '').join('') : (content ?? '')
      // A reasoning model can spend the whole budget thinking and return no
      // content at all; finish_reason "length" then means "not finished", not
      // "empty answer", so the rung is skipped rather than parsed.
      if (!joined.trim() && choice?.finish_reason === 'length') {
        return { ok: false as const, error: `${provider.name} ran out of budget while reasoning`, detail: '' }
      }
      // A cut answer is not an answer. A reasoning model can spend the ceiling on
      // thinking and still emit the first half of a JSON object; that half parses
      // as nothing useful, and by the time the client notices the section is lost.
      // Measured: inkling-2-mini answered 3,000 completion tokens of which 2,870
      // were reasoning, and the object stopped mid-field.
      const spent = parsed.usage as
        | { completion_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } }
        | undefined
      const completion = Number(spent?.completion_tokens ?? 0)
      const reasoning = Number(spent?.completion_tokens_details?.reasoning_tokens ?? 0)
      if (choice?.finish_reason === 'length' && reasoning >= Math.max(600, completion * 0.5)) {
        return { ok: false as const, error: `${provider.name} ran out of budget while reasoning`, detail: '' }
      }
      const text = joined.trim() ? joined : (choice?.message?.reasoning_content ?? '')
      return { ok: true as const, text, model: parsed.model ?? provider.model, usage: parsed.usage ?? {}, finish: choice?.finish_reason }
    } catch {
      return { ok: false as const, error: `${provider.name} returned non-JSON`, detail: raw.slice(0, 200) }
    }
  }

  const ARABIC = /[\u0600-\u06FF]/g
  const LATIN = /[A-Za-z]/g
  const count = (text: string, re: RegExp) => (text.match(re) ?? []).length

  /**
   * A free model can return valid JSON that is still not usable: mangled
   * mixed-script words, replacement characters, cut-off labels, or an answer in
   * the wrong language. A broken pack is worse than a slow one, so that counts
   * as a failed attempt and the next provider gets the turn.
   */
  const looksHealthy = (text: string, askedInArabic: boolean): boolean => {
    if (text.includes('\uFFFD')) return false
    // Arabic medical writing glues the article to a Latin term on purpose
    // ("الـsupraspinatus"), so adjacency alone is not corruption. What is
    // corruption is Latin buried inside an Arabic word with Arabic on both sides.
    if (/[\u0600-\u06FF][A-Za-z]+[\u0600-\u06FF]/.test(text)) return false
    if (!wantsJson) return true
    const body = stripFence(text)
    let parsed: unknown
    try {
      parsed = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1))
    } catch {
      return false
    }
    const strings: string[] = []
    const walk = (value: unknown) => {
      if (typeof value === 'string') strings.push(value)
      else if (Array.isArray(value)) value.forEach(walk)
      else if (value && typeof value === 'object') Object.values(value as Record<string, unknown>).forEach(walk)
    }
    walk(parsed)
    if (!strings.length) return true
    const joined = strings.join(' ')
    // Cut-off output leaves brackets open inside a value.
    if (count(joined, /\(/g) !== count(joined, /\)/g)) return false
    if (count(joined, /\[/g) !== count(joined, /\]/g)) return false
    // An Arabic answer that is mostly Latin is the wrong answer, not a style choice.
    if (askedInArabic) {
      const arabic = count(joined, ARABIC)
      const latin = count(joined, LATIN)
      if (arabic + latin > 40 && arabic / (arabic + latin) < 0.35) return false
    }
    // A value that stops on a lone letter after a space is a truncated label.
    if (strings.some((value) => /[A-Za-z\u0600-\u06FF]$/.test(value) && /\s[A-Za-z\u0600-\u06FF]$/.test(value) && value.length > 40 && !/[.!?\u061F:؛،,]$/.test(value))) return false
    return true
  }

  /**
   * Does the answer actually contain every part that was asked for?
   *
   * Thresholds are per part and deliberately low: this is not a style judge, it is
   * the difference between a pack with a hole and a pack. A summary of two lines, a
   * table with no rows, or an empty flashcard list fails the rung so the chunk goes
   * to the next provider, which is the whole reason the chain exists.
   */
  // ---- the language and shape helpers every floor below uses ----------------
  //
  // His rule is Arabic explanation with the anatomical and technical terms kept
  // in English or Latin, and it holds for every part of the pack. It was checked
  // once for the whole answer, which is exactly how three parts came back in
  // English while the other six were Arabic: the answer as a whole passed, and
  // the parts were never looked at one by one.
  const STOP_TERMS = new Set(
    'about above after again against along among another around because been before being below between both cannot could does doing down during each every first following found from further have having here into itself just known last least less like made make many more most much must near need neither never next none nothing often only other over same second should since some such than that their them then there these they this those though three through thus together under until upon used using very were what when where whether which while will with within without would your also may might part parts case cases type types form forms side sides area areas level levels body normal abnormal increase increases decreased shown shows called means makes'.split(' ')
  )
  const arabicCount = (text: string) => count(text, ARABIC)
  const latinCount = (text: string) => count(text, LATIN)
  /** An item that carries Arabic prose, not a bare English term or a source line. */
  const inArabic = (value: unknown): boolean => typeof value === 'string' && arabicCount(value) >= 6
  /** Prose: mostly Arabic letters, with English terms allowed inside the sentence. */
  const proseInArabic = (value: unknown): boolean => {
    if (typeof value !== 'string') return false
    const a = arabicCount(value)
    const l = latinCount(value)
    return a >= 20 && a / Math.max(1, a + l) >= 0.45
  }
  const mostlyInArabic = (items: unknown[], share = 0.8): boolean => {
    const list = items.filter((item) => typeof item === 'string' && String(item).trim().length > 0)
    if (!list.length) return false
    return list.filter(inArabic).length / list.length >= share
  }
  const normalise = (value: string) => value.toLowerCase().replace(/[\s\u060C\u061B.,:;!?()\[\]"'\u00AB\u00BB\-\u2013\u2014]+/g, '')
  /** A list item that stops mid-phrase is a cut source line, not a key point. */
  const CUT_TAIL = /(?:\s|^)(?:and|or|of|in|to|the|with|by|for|from|as|at|\u0648|\u0623\u0648|\u0641\u064A|\u0645\u0646|\u0639\u0644\u0649|\u0639\u0646|\u0625\u0644\u0649|\u0645\u0639)$/i
  const endsCut = (value: string): boolean => {
    const text = value.trim()
    if (!text) return false
    if (CUT_TAIL.test(text)) return true
    // "increases in Up": a Latin word cut to one or two letters at the end. Only
    // for an item with no Arabic in it: an Arabic point can end on a two-letter
    // term on purpose ("ألياف Ia"), and rejecting that would throw away good ones.
    if (!/[\u0600-\u06FF]/.test(text) && /\s[A-Za-z]{1,2}$/.test(text)) return true
    return false
  }
  /**
   * The items worth keeping: long enough, not cut, and not a restatement of one
   * already kept. A duplicate and a truncated line are the same failure as a
   * short list, so they are dropped before the count is taken.
   */
  const distinctItems = (items: unknown[], minLength: number): string[] => {
    const seen = new Set<string>()
    const kept: string[] = []
    for (const item of items) {
      if (typeof item !== 'string') continue
      const text = item.trim()
      if (text.length < minLength) continue
      if (endsCut(text)) continue
      const key = normalise(text)
      if (!key || seen.has(key)) continue
      seen.add(key)
      kept.push(text)
    }
    return kept
  }

  // A list in the source is a run of three or more Latin terms inside one
  // sentence, separated by commas or "and". Those are the names he means when he
  // says a list has to survive as a list. A term that also appears in the
  // instructions is prompt vocabulary, not source vocabulary, and is dropped.
  const userText = payload.messages
    .filter((m) => m?.role !== 'system')
    .map((m) => (typeof m.content === 'string' ? m.content : ''))
    .join('\n')
  const systemText = payload.messages
    .filter((m) => m?.role === 'system')
    .map((m) => (typeof m.content === 'string' ? m.content : ''))
    .join('\n')
    .toLowerCase()
  // Only the section's own text counts as source vocabulary. The rest of the
  // user message is the instruction ("keep the pack compact, 3 questions..."), and
  // treating those words as source terms would demand them back in the summary.
  const sourceText = (() => {
    const marker = userText.indexOf('SECTION TEXT:')
    return marker === -1 ? userText : userText.slice(marker + 'SECTION TEXT:'.length)
  })()
  // How much there is to ask about. A 1,100-character section cannot carry six
  // questions and a comparison table, and a model that is asked for them anyway
  // returns the keys it can fill and leaves the rest out - which then reads as a
  // missing part on every lane. The floors scale with the source, and the prompt
  // says the same thing, so the ask and the check agree at both sizes.
  const sourceChars = sourceText.replace(/\s/g, '').length
  // The same counts the page asks for, computed from the same text, so the floor
  // and the ask describe one pack. The page's numbers live in packTargets() in
  // src/lib/study.ts; these have to move together.
  // A short section cannot carry the same counts as a long one, and the floors had
  // a fixed minimum that ignored the size: a 900-character slide still had to
  // produce six key points, four questions and five flashcards before a lane was
  // believed, so every lane was "short" on a section with almost nothing in it and
  // the same ask went round the whole ladder. Below 2,500 characters the minimum
  // halves, which is the same ratio the ask already uses.
  const shortSection = sourceChars < 2500
  const target = (() => {
    const per = (chars: number, floor: number, ceiling: number) =>
      Math.max(
        shortSection ? Math.max(1, Math.round(floor / 2)) : floor,
        Math.min(ceiling, Math.round(sourceChars / chars)),
      )
    return {
      points: per(70, 6, 20),
      questions: per(140, 4, 12),
      practical: per(300, 2, 6),
      exam: per(200, 3, 10),
      tables: per(700, 1, 4),
      cards: per(120, 5, 15),
      mapBranches: per(250, 3, 6),
    }
  })()
  // A floor at half the ask: low enough that a lane writing a real pack clears it,
  // high enough that the thin answer which passed at 3 points on a section that
  // asks for 16 does not. The ask says the number, so the check can hold it.
  // A threshold is the fact a section usually exists to teach, and it was the one
  // thing missing from a real pack: the source says any difference over 1.5 ms in
  // latency is significant, and the whole pack - points, questions, predictions -
  // contained no "1.5" at all. If the source carries a measurement, the points
  // have to carry one too, or the part is not done.
  const MEASURED = /\d+(?:[.,]\d+)?\s?(?:%|°|º|degrees?|mm|cm|kg|mg|ml|ms|sec|s\b|min|minutes?|hours?|Hz|Nm|reps?|sets?)/gi
  const sourceMeasures = new Set((sourceText.match(MEASURED) ?? []).map((value) => value.replace(/\s/g, '').toLowerCase()))
  const half = (count: number) => Math.max(1, Math.round(count / 2))
  const listedTerms: string[] = (() => {
    const found: string[] = []
    for (const sentence of sourceText.split(/[.\n\u2022;]/)) {
      const terms = [...sentence.matchAll(/[A-Za-z][A-Za-z-]{4,}/g)]
        .map((m) => m[0].toLowerCase())
        .filter((w) => !STOP_TERMS.has(w) && !systemText.includes(w))
      const unique = [...new Set(terms)]
      const separators = (sentence.match(/,|\band\b|\u0648/g) ?? []).length
      if (unique.length >= 3 && separators >= 2) found.push(...unique)
    }
    return [...new Set(found)].slice(0, 40)
  })()
  const listCoverage = (text: string): number => {
    if (listedTerms.length < 3) return 1
    const lower = text.toLowerCase()
    return listedTerms.filter((term) => lower.includes(term)).length / listedTerms.length
  }

  // A named structure keeps its name. "proximal tibial and sciatic neuropathy"
  // came back as "الاعتلال القريب للعصب الشظوي والعصعلي": the peroneal nerve was
  // renamed in Arabic and the sciatic nerve fell out of the list entirely. His rule
  // is Arabic explanation with the term left in English, so an Arabic name for a
  // named nerve, muscle, root or ligament fails the part like any other defect.
  // Arabic glues its prepositions to the noun - للعصب, بالعصب, والعصب - so the
  // noun is matched without its article and with up to two proclitics in front.
  // Without that the exact string he reported ("للعصب الشظوي") slipped through a
  // pattern that only knew "العصب".
  const STRUCTURE_NOUNS = 'عصب|أعصاب|عضلة|عضلات|جذر|جذور|رباط|أربطة|عظم|عظام|شريان|وريد|وتر|أوتار|منعكس|انعكاس|مسار'
  const STRUCTURE_ADJECTIVES =
    'شظوي|عصعلي|وركي|فخذي|عضدي|كعبري|زندي|ناصف|إنسي|وحشي|سطحاني|عميق|أمامي|خلفي|علوي|سفلي|صدري|قطني|عنقي|عجزي|ترقوي|حرابي|رأسي|وجهي|بلعومي|حنجري|إبطي|شقري|رباعية|ثلاثية|صدرية|ظهرية|عريضة|مستديرة|دالية'
  const ARABIC_STRUCTURE = new RegExp(
    `(?:[\u0648\u0641\u0628\u0644\u0643]{0,2})(?:ال)?(?:${STRUCTURE_NOUNS})[\s\u0640]+(?:ال)?(?:${STRUCTURE_ADJECTIVES})`,
    'g',
  )
  const arabicStructureHits = (text: string): string[] => [...new Set(text.match(ARABIC_STRUCTURE) ?? [])]
  // What the English should have been, so the flag he reads is actionable rather
  // than a complaint: "العصب الشظوي" is "peroneal nerve".
  const NOUN_EN: Record<string, string> = {
    عصب: 'nerve',
    أعصاب: 'nerves',
    عضلة: 'muscle',
    عضلات: 'muscles',
    جذر: 'root',
    جذور: 'roots',
    رباط: 'ligament',
    أربطة: 'ligaments',
    عظم: 'bone',
    عظام: 'bones',
    شريان: 'artery',
    وريد: 'vein',
    وتر: 'tendon',
    أوتار: 'tendons',
    منعكس: 'reflex',
    انعكاس: 'reflex',
    مسار: 'tract',
  }
  const ADJECTIVE_EN: Record<string, string> = {
    شظوي: 'peroneal',
    عصعلي: 'coccygeal',
    وركي: 'sciatic',
    فخذي: 'femoral',
    عضدي: 'brachial',
    كعبري: 'radial',
    زندي: 'ulnar',
    ناصف: 'median',
    إنسي: 'medial',
    وحشي: 'lateral',
    سطحاني: 'superficial',
    عميق: 'deep',
    أمامي: 'anterior',
    خلفي: 'posterior',
    علوي: 'superior',
    سفلي: 'inferior',
    صدري: 'thoracic',
    قطني: 'lumbar',
    عنقي: 'cervical',
    عجزي: 'sacral',
    ترقوي: 'clavicular',
    حرابي: 'xiphoid',
    رأسي: 'cranial',
    وجهي: 'facial',
    بلعومي: 'pharyngeal',
    حنجري: 'laryngeal',
    إبطي: 'axillary',
    شقري: 'scapular',
    رباعية: 'quadriceps',
    ثلاثية: 'triceps',
    صدرية: 'pectoral',
    ظهرية: 'dorsal',
    عريضة: 'latissimus',
    مستديرة: 'teres',
    دالية: 'deltoid',
  }
  /** "للعصب الشظوي" -> "peroneal nerve", so the flag names the fix. */
  const suggestEnglish = (phrase: string): string => {
    const clean = phrase.replace(/^[\u0648\u0641\u0628\u0644\u0643]{1,2}/, '').replace(/^ال/, '')
    for (const [ar, en] of Object.entries(ADJECTIVE_EN)) {
      if (!clean.includes(ar)) continue
      for (const [nounAr, nounEn] of Object.entries(NOUN_EN)) {
        if (clean.startsWith(nounAr)) return `${en} ${nounEn}`
      }
      return en
    }
    return ''
  }

  /**
   * Does the answer actually contain every part that was asked for, and is each
   * part the thing it claims to be?
   *
   * Thresholds are per part and deliberately low: this is not a style judge, it is
   * the difference between a pack with a hole and a pack. A summary of two lines, a
   * table with no rows, or an empty flashcard list fails the rung so the chunk goes
   * to the next provider, which is the whole reason the chain exists.
   *
   * Each rule also holds the part to his language rule and to its own shape: an
   * English part, three copies of one flashcard, a cut source line or a summary
   * that keeps two items of a five-item list is a failure like any other, so the
   * part goes to another lane instead of landing in the pack.
   */
  // Words a technique section uses. Two of them is a technique; a section about a
  // reflex or a definition has none and may answer the practical part with nothing.
  const TECHNIQUE_TEXT =
    /\b(technique|position of the patient|patient position|hand placement|place your hand|apply|press|hold|resist|resistance|grade [ivx1-5]|maneuver|procedure|steps?\b|repeat|instruction|exercise)/i

  const PART_RULES: Record<string, { key: string; ok: (value: unknown) => boolean; label: string }> = {
    summary: {
      key: 'summary',
      label: 'summary',
      // The list check is the one that caught the dropped conditions: the deck
      // named five, the summary kept two.
      // The floor has to agree with what the prompt asks for. A compact section
      // asks for a short summary, so 200 characters rejected good ones on three
      // lanes in a row; and a list rule applied to forty terms in a dense text is
      // not a list rule at all, it is a demand to repeat the whole source.
      ok: (value) =>
        typeof value === 'string' &&
        value.trim().length >= (shortSection ? 110 : 150) &&
        proseInArabic(value) &&
        (listedTerms.length > 12 || listCoverage(value) >= 0.6),
    },
    points: {
      key: 'keyPoints',
      label: 'key points',
      // Five, not six: the prompt's own compact instruction for a multi-part
      // section asks for five key points, so a floor of six failed every lane.
      // The same list rule the summary carries, on the points: a source list of
      // named structures has to survive here too, which is where the sciatic nerve
      // went missing.
      ok: (value) =>
        Array.isArray(value) &&
        distinctItems(value, 20).length >= Math.max(shortSection ? 2 : 3, half(target.points)) &&
        mostlyInArabic(value, 0.75) &&
        (sourceMeasures.size === 0 ||
          value.some((point) => {
            const text = String(point ?? '')
            return (text.match(MEASURED) ?? []).some((found) => sourceMeasures.has(found.replace(/\s/g, '').toLowerCase()))
          })) &&
        (listedTerms.length < 3 || listCoverage(value.join(' ')) >= 0.5),
    },
    practical: {
      key: 'practical',
      label: 'practical points',
      // An empty list is never an answer, whatever the section is. He asked for no
      // part to come back empty, and the old rule guessed from the section's words
      // whether an empty practical was honest - which classified a measurement page
      // about stimulus intensity and collision as "not a technique", recorded the
      // part as delivered, and left him with العملي 0 that nothing would retry.
      // The prompt now asks for one truthful Arabic sentence when a section has no
      // procedure, so the part always comes back with something to read.
      ok: (value) => {
        if (!Array.isArray(value) || value.length === 0) return false
        const usable = distinctItems(value, 10)
        if (!mostlyInArabic(value, 0.75)) return false
        if (usable.length >= 2) return true
        // One item is an answer only when it says there is nothing to do.
        return /لا\s+(?:توجد|يوجد)|مفيش|لا\s+يوجد\s+إجراء|not applicable/i.test(value.join(' '))
      },
    },
    questions: {
      key: 'questions',
      label: 'questions',
      ok: (value) => {
        if (!Array.isArray(value)) return false
        const usable = value.filter((item) => {
          const question = item as { stem?: unknown; options?: unknown; answer?: unknown; whyRight?: unknown }
          return (
            typeof question?.stem === 'string' &&
            question.stem.trim().length > 10 &&
            inArabic(question.stem) &&
            Array.isArray(question.options) &&
            question.options.length >= 3 &&
            typeof question.answer === 'number' &&
            typeof question.whyRight === 'string' &&
            inArabic(question.whyRight)
          )
        })
        const stems = new Set(usable.map((item) => normalise(String((item as { stem?: unknown }).stem ?? ''))))
        const floor = Math.max(2, half(target.questions))
        return usable.length >= floor && stems.size >= floor
      },
    },
    exam: {
      key: 'examPrediction',
      label: 'exam predictions',
      ok: (value) =>
        Array.isArray(value) &&
        distinctItems(value, 10).length >= Math.max(2, half(target.exam)) &&
        mostlyInArabic(value, 0.75),
    },
    tables: {
      key: 'tables',
      label: 'tables',
      // A comparison table needs two things to compare, and a short section still
      // has them: the Electro USES section is 1,116 characters and it compares a
      // reflex with a potential. This used to accept an empty list on any source
      // under 1,500 characters, which the prompt never asked for - the ask says
      // "1 table" at every size, so the floor has to hold at every size too. A
      // table with no rows is a hole he would revise from and find nothing in.
      // One definition of a table, shared with the page: two columns and two rows.
      // This check used to demand an Arabic title as well, while the page counted
      // any two-by-two table, so a table the page showed as 1 was named as missing
      // in the same pack - two verdicts on one answer, which is the defect this
      // whole pass keeps coming back to. The language rule stays, on the table's
      // own words rather than on one field: a table of bare English terms teaches
      // nothing in the language he studies in.
      ok: (value) =>
        Array.isArray(value) &&
        value.filter((item) => {
          const table = item as { title?: unknown; columns?: unknown; rows?: unknown }
          const cells = [table?.title, ...(Array.isArray(table?.columns) ? table.columns : []), ...(Array.isArray(table?.rows) ? table.rows.flat() : [])]
            .filter((cell): cell is string => typeof cell === 'string')
          return (
            Array.isArray(table?.columns) &&
            table.columns.length >= 2 &&
            Array.isArray(table?.rows) &&
            table.rows.length >= 2 &&
            cells.some((cell) => inArabic(cell))
          )
        }).length >= Math.max(1, half(target.tables)),
    },
    cards: {
      key: 'flashcards',
      label: 'flashcards',
      // Three copies of one question is one card. The count is of distinct
      // questions, and the back has to be Arabic prose: a bare English answer
      // teaches nothing in the language he studies in.
      ok: (value) => {
        if (!Array.isArray(value)) return false
        const cards = value.filter((item) => {
          const card = item as { front?: unknown; back?: unknown }
          return typeof card?.front === 'string' && card.front.trim().length > 3 && typeof card?.back === 'string' && card.back.trim().length > 3
        })
        const fronts = new Set(cards.map((item) => normalise(String((item as { front?: unknown }).front ?? ''))))
        const backs = cards.filter((item) => inArabic((item as { back?: unknown }).back))
        return fronts.size >= Math.max(3, half(target.cards)) && backs.length / Math.max(1, cards.length) >= 0.6
      },
    },
    map: {
      key: 'mindMap',
      label: 'mind map',
      // One node with two children is not a mind map. A usable one has a centre and
      // at least three branches under it, so three nodes is the floor.
      //
      // This floor and the prompt's example have to describe the same object, and
      // they did not: the example showed ONE node with two children while the floor
      // demanded three, so a model that copied the example exactly was rejected on
      // every free lane and the part never landed. The example now shows a centre
      // and three branches, and the check reads a tree as well as a flat list,
      // because a root object and an array of branches are the same mind map.
      ok: (value) => {
        const nodes: Array<{ label?: unknown; children?: unknown }> = []
        const walk = (node: unknown) => {
          if (!node || typeof node !== 'object') return
          const n = node as { label?: unknown; children?: unknown }
          nodes.push(n)
          if (Array.isArray(n.children)) n.children.forEach(walk)
        }
        if (Array.isArray(value)) value.forEach(walk)
        else walk(value)
        const usable = nodes.filter(
          (node) =>
            typeof node.label === 'string' &&
            node.label.trim().length > 2 &&
            Array.isArray(node.children) &&
            node.children.length >= 2,
        )
        if (usable.length < 3) return false
        // The labels are the explanation, so they are Arabic with the terms left
        // in English; a map of bare English terms is the failure this catches.
        // Structure, and Arabic around the terms - not a ratio of Arabic letters
        // in the labels. A map of neuromuscular disorders legitimately carries
        // pure medical terms as node names, and his rule is that those stay in
        // English; a label ratio either rejects that map or pushes the model into
        // translating anatomy, which is the error this whole pass exists to remove.
        // What fails here is a map that is English prose with no Arabic anywhere:
        // the map needs Arabic connective text, at least two strings of it.
        const strings: string[] = []
        for (const node of usable) {
          if (typeof node.label === 'string') strings.push(node.label)
          if (Array.isArray(node.children)) for (const child of node.children) if (typeof child === 'string') strings.push(child)
        }
        const withArabic = strings.filter((value) => arabicCount(value) >= 6).length
        const arabicTotal = strings.reduce((sum, value) => sum + arabicCount(value), 0)
        return withArabic >= 2 && arabicTotal >= 24
      },
    },
    spoken: {
      key: 'spokenSummary',
      label: 'spoken summary',
      ok: (value) => typeof value === 'string' && value.trim().length >= 120 && proseInArabic(value),
    },
  }

  /** Parts the answer failed to deliver. Empty means every asked part is there. */
  const missingParts = (text: string, parts: string[]): string[] => {
    if (!parts.length) return []
    const body = stripFence(text)
    const start = body.indexOf('{')
    const end = body.lastIndexOf('}')
    if (start === -1 || end <= start) return parts
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(body.slice(start, end + 1)) as Record<string, unknown>
    } catch {
      return parts
    }
    const missing: string[] = []
    for (const part of parts) {
      const rule = PART_RULES[part]
      // A part the function does not know how to judge is not a reason to fail a
      // rung; only the parts with a rule are enforced.
      if (!rule) continue
      if (!rule.ok(parsed[rule.key])) missing.push(rule.label)
    }
    return missing
  }

  const attempts: Array<{ provider: string; model?: string; error: string }> = []
  /** The best answer that only got the structure names wrong, kept as a last resort. */
  let flaggedAnswer: {
    text: string
    model?: string
    provider: string
    usage: Record<string, unknown>
    finish?: string
    flagged: Array<{ term: string; expected: string }>
    issues: string[]
  } | null = null
  const deadRungs = new Set<string>()
  // The best answer that was real JSON but short of a part. It used to be thrown
  // away whole and the same full question was asked down every other lane, at 10 to
  // 25 seconds a lane, and then the page asked the whole part again. Keeping it means
  // the missing piece can be asked for on its own, which is one short call.
  // Set when a good answer is only a piece or two short: the walk stops there and the
  // missing piece is asked for on its own, because another lane is 10-25 seconds and
  // the fill is seconds.
  let stopWalk = false
  // Consecutive rungs that spent their whole cap with nothing: two is a dead pool.
  let timedOutStreak = 0
  // The one-part repair, reachable from inside the walk. It is defined below the
  // walk because it uses the same groups; this holder is how the walk asks for a
  // missing part the moment it sees one instead of after four cycles of other lanes.
  let fillMissingNow: ((partial: NonNullable<typeof bestPartial>) => Promise<Record<string, unknown> | null>) | null = null
  let fillTried = false
  // Set when a lane answers 429: the held rung is spent on this pass, capped so the
  // pass still ends inside its budget.
  let lateUnlocked = false
  let lastRungError = ''
  let bestPartial: {
    text: string
    model?: string
    provider: string
    usage: Record<string, unknown>
    finish?: string
    missing: string[]
  } | null = null
  // A lane that answered 429 is not down, it is full: groq is the fastest lane and
  // the one most likely to be at its per-minute limit, and walking straight past it
  // into two 25-second caps turned a rate limit into a 50-second request that ended
  // as a 502 the page had to re-ask. The wait is short and the lane is retried
  // inside the same request before it is given up on.
  const cooldownUntil = new Map<string, number>()
  // The instant each lane said it would have capacity again, taken from the provider's
  // own header. The page stores it and skips the lane until then; a guessed backoff is
  // what made a lane that came back at a reset sit unused for half an hour.
  const spentUntil = new Map<string, number>()
  let emptyStreak = 0
  // One rung, tried at most twice for a transient failure. Returns the reply to
  // send, or null so the chain moves on.
  const tryRung = async (provider: Provider, capMs?: number): Promise<Response | null> => {
    // A paid lane that was not called does not appear in the attempt list at all.
    // Naming it "not tried (out of time)" read, on the page, as a lane that had
    // been reached - and this morning that is exactly how a reader concluded his
    // money had gone out. Only a real call to a paid lane is recorded.
    const note = (entry: { provider: string; model?: string; ms?: number; error?: string; until?: number }) => {
      if (provider.paid && /not tried|held for|skipped/i.test(String(entry.error ?? ''))) return
      attempts.push(entry)
    }
    // Every rung is timed. The attempt list used to say which lane failed and not
    // how long it held the request, so "gemini-flash-lite failed" could not be told
    // apart from "gemini-flash-lite spent 88 seconds failing".
    const rungStarted = Date.now()
    // A rung that has already come back with nothing in this session is skipped
    // for the rest of it. Reaching a rung that answers with an empty string is
    // worse than not having it: it looks like an answer and costs the wait.
    if (deadRungs.has(provider.name)) {
      note({ provider: provider.name, error: 'skipped after an empty answer' })
      return null
    }
    {
      // One attempt per rung, on purpose. A retry costs the same quota as a good
      // call, so a failed rung hands the request to the next one instead of
      // asking the same service twice.
      // Two attempts per rung at most: one retry for a transient failure, then the
      // request moves on. A quality rejection is not retried here, because asking
      // the same model again spends quota without a reason to expect a better answer.
      const callStarted = Date.now()
      let result = await call(provider, budget, undefined, capMs)
      // A 429 is a full lane, not a dead one. Back off once and ask it again before
      // the walk moves on: groq answers in under a second when it answers at all,
      // and stepping straight past it into two 25-second caps is how a rate limit
      // became a 50-second request that ended as a 502 the page had to re-ask.
      if (!result.ok && /\b429\b/.test(result.error)) {
        const wanted = Number((result as { waitMs?: number }).waitMs ?? 0)
        const wait = Math.min(3_000, Math.max(1_200, wanted))
        if (remainingBudget() > wait + 8_000) {
          await new Promise((resolve) => setTimeout(resolve, wait))
          result = await call(provider, budget)
        }
        if (!result.ok && /\b429\b/.test(result.error)) {
          // Still full: give it a cooldown and let the other fast lanes go first.
          cooldownUntil.set(provider.name, Date.now() + Math.min(30_000, Math.max(8_000, wanted)))
          const told = Number((result as { untilMs?: number }).untilMs ?? 0)
          if (told > Date.now()) spentUntil.set(provider.name, told)
          // A full lane is the one case where the held rung runs on THIS pass. Over
          // twenty probes groq was tried 27 times with 16 429s, while the second Groq
          // lane - a different model with its own headroom - was recorded "held for the
          // retry pass" 17 times and never ran once. A held lane that never runs costs
          // a slot in the ladder and buys nothing.
          lateUnlocked = true
        }
      }
      // A 503 from the free endpoint is usually NVIDIA's own content-safety
      // screening being briefly unavailable - measured three times out of five
      // requests fired together - and it clears on a second ask. It used to fall
      // straight through to the paid rung, which is a cost he never agreed to.
      // A timeout is NOT transient here. It is the one failure we already know
      // the shape of: the lane held the request for its whole cap, and asking it
      // again spends another cap on the same silence. That retry is what turned
      // one stuck part into a dead connection at the runtime's wall. A 429, a 503
      // or a dropped connection does clear on a second ask.
      // Only a failure that came back at once is worth a second ask. Measured on a
      // 627-word section: a lane that spent its whole 25-second cap and then failed
      // was retried, because its abort surfaced as a dropped connection, and the
      // rung cost 48 seconds for one rejection. A retry after a full cap is the
      // same silence bought twice.
      const transient = (r: typeof result) =>
        !r.ok &&
        /429|503|unreachable|non-JSON|content safety/i.test(r.error) &&
        Date.now() - callStarted < 5_000
      // An answer that is real prose instead of JSON is the commonest failure in the
      // whole chain, and it is cheap to fix: the same lane, asked once more with the
      // one instruction it ignored. It is not retried after a long wait, and it is
      // not retried when the answer arrived cut off.
      const unreadable = result.ok && wantsJson && !looksUsable(result.text) && Date.now() - callStarted < 30_000
      if (unreadable && remainingBudget() > 12_000) {
        const stricter = [
          ...(payload.messages as Array<{ role: string; content: string }>),
          { role: 'user', content: 'Return ONLY the JSON object. No sentence before it, no sentence after it, no code fence, no explanation. Valid JSON only.' },
        ]
        result = await call(provider, budget, stricter)
      }
      if (transient(result)) result = await call(provider, budget)
      const missing = result.ok ? missingParts(result.text, askedParts) : []
      const renamed = result.ok ? arabicStructureHits(result.text) : []
      if (
        result.ok &&
        looksUsable(result.text) &&
        looksHealthy(result.text, askedInArabic) &&
        renamed.length === 0 &&
        missing.length === 0
      ) {
        return json({
          text: result.text,
          model: result.model,
          provider: provider.name,
          usage: result.usage,
          fellBack: provider !== providers[0],
          // The client has to know when the ceiling, not the model, ended the
          // answer: a finished-looking but cut response is the one failure it
          // cannot see for itself.
          finish: result.finish,
          attempts,
          // What the function actually accepted, so the client never has to guess
          // with a second, slightly different set of floors.
          delivered: askedParts,
        })
      }
      // A renamed structure is the one defect that must not cost the part. Every
      // free lane can make it, and a part that can never land is worse than a part
      // with a flagged word in it: he would rather see the error and fix it. The
      // answer is kept as a fallback and only used if nothing clean answers, so a
      // lane that gets it right still wins.
      // The same rule for every other defect: an answer that is real JSON but
      // thin, English, or short of a part is kept as a fallback. A part that can
      // never land is worse than a part with a visible problem, and a hole is worse
      // than both - his words, and they apply to the language floor exactly as they
      // apply to a renamed structure.
      if (result.ok && looksUsable(result.text) && looksHealthy(result.text, askedInArabic)) {
        // Keep the fullest answer seen so far, so a missing piece costs one small
        // ask instead of another full walk.
        if (missing.length && missing.length <= 2) stopWalk = true
        if (missing.length && (!bestPartial || missing.length < bestPartial.missing.length)) {
          bestPartial = {
            text: result.text,
            model: result.model,
            provider: provider.name,
            usage: result.usage as Record<string, unknown>,
            finish: result.finish,
            missing: [...missing],
          }
        }
        const issues = missing.map((part) => PART_RULES[part]?.label ?? part)
        if (renamed.length || issues.length) {
          const entry = {
            text: result.text,
            model: result.model,
            provider: provider.name,
            usage: result.usage,
            finish: result.finish,
            flagged: renamed.map((phrase) => ({ term: phrase, expected: suggestEnglish(phrase) })),
            issues,
          }
          const score = entry.flagged.length + entry.issues.length
          const best = flaggedAnswer ? flaggedAnswer.flagged.length + flaggedAnswer.issues.length : Number.POSITIVE_INFINITY
          if (score < best) flaggedAnswer = entry
        }
      }
      if (result.ok && !result.text.trim()) deadRungs.add(provider.name)
      if (!result.ok && /ran out of budget while reasoning/i.test(result.error)) deadRungs.add(provider.name)
      // The free rungs are one upstream behind five names: when two of them in a
      // row come back with nothing at all, the rest of that lane is out too, and
      // walking it costs a minute of the caller's time for a guaranteed empty
      // answer. Measured: a five-rung walk took 52-61 seconds for a one-word ask.
      const emptyRung =
        (result.ok && !result.text.trim()) || (!result.ok && /empty answer|budget while reasoning/i.test(result.error))
      emptyStreak = emptyRung ? emptyStreak + 1 : 0
      if (emptyStreak >= 2 && provider.name.startsWith('nvidia-free')) {
        for (const rest of providers) if (rest.name.startsWith('nvidia-free')) deadRungs.add(rest.name)
      }
      lastRungError = !result.ok ? result.error : ''
      note({
        provider: provider.name,
        // Carried to the page so the lane is parked until the provider said it is
        // ready, not for a fixed window.
        until: spentUntil.get(provider.name),
        // The model, not just the lane: "groq" is two different models with
        // different latencies, and a failure record without the model cannot say
        // which one held the request for 80 s.
        model: provider.model,
        ms: Date.now() - rungStarted,
        error: !result.ok
          ? result.error
          // An answer that is not JSON is not a missing part. Reporting it as one is
          // what sent the tester - and me - looking for a missing mind map on four
          // lanes when every lane had answered and every answer was unreadable.
          : !looksUsable(result.text)
            ? 'unreadable answer (not JSON)'
            : missing.length
            ? `missing ${missing.join(', ')}`
            : renamed.length
              ? `renamed ${renamed.length} structure${renamed.length > 1 ? 's' : ''} in Arabic`
              : looksUsable(result.text)
                ? 'unusable answer (quality)'
                : 'unusable answer',
      })
    }
    return null
  }

  // Two full free cycles, every distinct provider in order, then the paid lane as
  // the last resort, then stop. The cap is what keeps a dead free lane from
  // spinning: two cycles is enough for a transient patch to clear, and past it
  // the honest answer is that the free lanes are down.
  // Four cycles, not two: he decided the paid lane must not be reached until the
  // free lanes have been walked four full times, so a request that ends up costing
  // him money has had every free chance first.
  /**
   * Ask for the missing pieces alone.
   *
   * A lane that returns real JSON short of one part used to cost a full walk of the
   * other lanes and then a full re-ask from the page: measured at 50-70 seconds for a
   * single missing mind map. The answer that was already good is kept, and the one
   * piece it lacked is asked for on its own - one short call, merged into the answer.
   */
  const fillMissingParts = async (partial: NonNullable<typeof bestPartial>) => {
    if (remainingBudget() < 12_000) return null
    const keys = partial.missing.map((part) => PART_RULES[part]?.key ?? part)
    const fastRungs = [...groups]
      .sort((a, b) => {
        const left = FAST_ORDER.indexOf(a.label)
        const right = FAST_ORDER.indexOf(b.label)
        return (left === -1 ? 99 : left) - (right === -1 ? 99 : right)
      })
      .flatMap((group) => group.rungs)
      .filter((rung) => !rung.late)
    const instruction = `You already answered this ask. These keys came back missing or empty: ${keys.join(', ')}. Return ONLY a JSON object with exactly those keys, filled properly, in the same language and style as the rest, and nothing else.`
    const messages = [
      ...(payload.messages as Array<{ role: string; content: string }>),
      { role: 'user', content: instruction },
    ]
    const parseObject = (value: string): Record<string, unknown> | null => {
      const body = stripFence(value)
      const start = body.indexOf('{')
      const end = body.lastIndexOf('}')
      if (start === -1 || end <= start) return null
      try {
        return JSON.parse(body.slice(start, end + 1)) as Record<string, unknown>
      } catch {
        return null
      }
    }
    for (const rung of fastRungs.slice(0, 3)) {
      const reply = await call(rung, 1500, messages)
      if (!reply.ok) {
        attempts.push({ provider: rung.name, error: `fill: ${reply.error}` })
        continue
      }
      const filled = parseObject(reply.text)
      const base = parseObject(partial.text)
      if (!filled || !base) {
        attempts.push({ provider: rung.name, error: 'fill: unreadable answer' })
        continue
      }
      const merged = { ...base, ...filled }
      const text = JSON.stringify(merged)
      const still = missingParts(text, askedParts)
      if (still.length === 0) {
        attempts.push({ provider: rung.name, model: reply.model, error: 'filled the missing parts' })
        return {
          text,
          model: `${partial.model ?? 'unknown'} + ${reply.model ?? rung.name}`,
          provider: `${partial.provider} + ${rung.name}`,
          usage: partial.usage,
          fellBack: true,
          finish: 'stop',
          attempts,
          delivered: askedParts,
        }
      }
      attempts.push({ provider: rung.name, error: `fill: still missing ${still.join(', ')}` })
    }
    return null
  }
  fillMissingNow = fillMissingParts

  const FREE_CYCLES = 4
  const fastRank = (rung: Provider) => {
    const label = rung.name.replace(/-\d+$/, '').replace(/-alt$/, '')
    const index = FAST_ORDER.indexOf(label)
    return index === -1 ? 99 : index
  }
  cycles: for (let cycle = 1; cycle <= FREE_CYCLES; cycle += 1) {
    // Each cycle starts clean: what was empty a minute ago may answer now, and the
    // second cycle exists precisely to give it that chance.
    deadRungs.clear()
    emptyStreak = 0
    // A queue rather than a fixed walk, so the order can change mid-cycle: the
    // moment a lane answers 429 the rest of the queue is sorted by speed, and the
    // next lane that answers in seconds goes before the ones that hold a 25-second
    // cap. Measured: groq 429 at 3.1 s, then two NVIDIA rungs burned 25 s each and
    // the request ended as a 502 after 54 s.
    const queue = groups.flatMap((group) => group.rungs)
    while (queue.length) {
      // Sort BEFORE taking the next rung, not after a failure: a lane skipped by a
      // hint is a lane that is out, and the next one taken must be the fastest one
      // still standing. Measured: with groq skipped and the sort only after a failed
      // rung, the walk still went to a 25-second NVIDIA rung first.
      if ([...cooldownUntil.values()].some((until) => until > Date.now())) {
        queue.sort((a, b) => fastRank(a) - fastRank(b))
      }
      const rung = queue.shift() as Provider
      // Stop before the slot is gone, not when it is: a lane started with barely
      // the budget left spends it, and the rung behind it is never reached.
      if (remainingBudget() <= FIRST_PASS_CAP_MS) break cycles
      // Parked by three failures in a row: skipped with a name, and only while at
      // least two other lanes are still available to answer.
      if (laneIsParked(rung.name) && queue.filter((other) => !laneIsParked(other.name)).length >= 2) {
        attempts.push({ provider: rung.name, error: 'not answering (3 fails in a row), back in 5 minutes' })
        continue
      }
      const hint = hintFor(rung.name)
        if (hint && ((hint.until ?? 0) > Date.now() || hint.spent === true)) {
          attempts.push({ provider: rung.name, error: hint.spent === true ? 'its day is spent' : 'cooling down after a 429' })
          // Mark it in the function's own map too, so the walk re-sorts by speed on
          // the next turn. Measured: with groq skipped by a hint and nothing marked,
          // the heavy order went straight into two 25-second NVIDIA rungs and the
          // request ended at 51 s without ever reaching gemini.
          cooldownUntil.set(rung.name, hint.spent === true ? Date.now() + 30 * 60_000 : Math.max(Date.now() + 30_000, hint.until ?? 0))
          continue
        }
        if ((cooldownUntil.get(rung.name) ?? 0) > Date.now()) {
        attempts.push({ provider: rung.name, error: 'rate limited, waiting it out' })
        continue
      }
      // The slow rung is the retry lane. On the first pass it is skipped with a
      // name, not silently dropped, so the attempt list still says what exists.
      if (rung.late && attemptNo < 2 && !lateUnlocked) {
        attempts.push({ provider: rung.name, error: `${rung.model} held for the retry pass` })
        continue
      }
      const reply = await tryRung(rung, rung.late && attemptNo < 2 ? FIRST_PASS_CAP_MS : undefined)
      if (reply) {
        noteLaneAnswer(rung.name)
        return reply
      }
      noteLaneFailure(rung.name, lastRungError)
      // A lane answered, and the answer is real JSON short of a part. Ask for that
      // part alone NOW, while the answer is in hand: the alternative is walking
      // every other lane at 10-25 seconds each to be told the same thing, and then
      // asking the page to try the whole part again. Once per request: a fill that
      // came back still short is not asked twice.
      if (!fillTried && bestPartial?.missing.length && fillMissingNow && remainingBudget() >= 12_000) {
        fillTried = true
        const filled = await fillMissingNow(bestPartial)
        if (filled) return json(filled)
      }
      if (stopWalk) break cycles
        // A pool that has gone quiet is not walked to the end. Two rungs in a row
        // that each spent their whole cap without a byte is the shape of a dead pool,
        // and walking four more spends another two minutes to learn the same thing:
        // measured at 4 minutes and 17 requests on one part while every provider was
        // degraded. The page is told, in one sentence, and keeps what landed.
        timedOutStreak = /timed out|deadline exceeded/i.test((lastRungError ?? '')) ? timedOutStreak + 1 : 0
        if (timedOutStreak >= 2) break cycles
      if (queue.length && [...cooldownUntil.values()].some((until) => until > Date.now())) {
        queue.sort((a, b) => fastRank(a) - fastRank(b))
      }
    }
  }
  // One short ask for what the best answer lacked, before the paid lane is reached
  // and before the page is asked to try the whole part again.
  if (bestPartial && bestPartial.missing.length) {
    const filled = await fillMissingParts(bestPartial)
    if (filled) return json(filled)
  }

  // Every lane is exhausted. If one of them answered everything but wrote a
  // structure name in Arabic, that answer ships with the flag rather than leaving a
  // hole in the pack: he asked for a visible error over a missing part.
  if (flaggedAnswer) {
    return json({
      text: flaggedAnswer.text,
      model: flaggedAnswer.model,
      provider: flaggedAnswer.provider,
      usage: flaggedAnswer.usage,
      fellBack: true,
      finish: flaggedAnswer.finish,
      attempts,
      flagged: flaggedAnswer.flagged,
      issues: flaggedAnswer.issues,
      delivered: askedParts.filter((part) => !flaggedAnswer.issues.includes(PART_RULES[part]?.label ?? part)),
    })
  }

  // The terminal path: every free lane is exhausted, and there is no paid lane to
  // fall back to. What the reader gets is a sentence that says so and says what
  // happened to his work, not a rung list and not a charge. The page shows
  // `error` as it is when `code` is free-exhausted, so the words below are what he
  // actually reads.
  return json(
    {
      error: 'اللينكات المجانية كلها مشغولة دلوقتي، ومفيش أي حاجة اتخصمت. اللي خلص محفوظ زي ما هو، واضغط توليد تاني بعد شوية وهو يكمّل من عند اللي وقف.',
      code: 'free-exhausted',
      attempts,
      lastProvider: [...attempts].reverse().find((attempt) => attempt.provider)?.provider,
      lastModel: [...attempts].reverse().find((attempt) => attempt.model)?.model,
    },
    503,
  )

  // Nothing above returned, so this is unreachable: the terminal path is the
  // sentence at the end of the walk, and keeping a second one here would be a
  // rung list dressed as an answer.
  return json({ error: 'no model answered', code: 'free-exhausted', attempts }, 503)
})
