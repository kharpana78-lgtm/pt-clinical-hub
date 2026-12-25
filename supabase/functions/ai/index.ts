// Study-engine proxy.
//
// The Arena API refuses browser requests (no CORS), so the page cannot call it
// directly. This function holds the key server-side and forwards the call, so
// the key never reaches the browser and the student's own project pays for the
// request. Deploy with the ARENA_API_KEY secret set.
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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const key = Deno.env.get('ARENA_API_KEY') ?? ''
  if (!key) return json({ error: 'ARENA_API_KEY is not set on this function' }, 500)

  let payload: { messages?: unknown; maxTokens?: number; temperature?: number; model?: string }
  try {
    payload = await req.json()
  } catch {
    return json({ error: 'body must be JSON' }, 400)
  }
  if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
    return json({ error: 'messages is required' }, 400)
  }

  const upstream = await fetch('https://api.arena.ai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: payload.model || 'arena-auto',
      messages: payload.messages,
      temperature: payload.temperature ?? 0.2,
      max_tokens: Math.min(Number(payload.maxTokens) || 6000, 8000),
    }),
  })

  const text = await upstream.text()
  if (!upstream.ok) return json({ error: `upstream ${upstream.status}`, detail: text.slice(0, 400) }, 502)

  type Choice = {
    finish_reason?: string
    message?: { content?: string | Array<{ text?: string }>; reasoning_content?: string }
  }
  let parsed: { choices?: Choice[]; model?: string; usage?: Record<string, unknown> }
  try {
    parsed = JSON.parse(text)
  } catch {
    return json({ error: 'upstream returned non-JSON', detail: text.slice(0, 200) }, 502)
  }
  const choice = parsed.choices?.[0]
  const raw = choice?.message?.content
  const joined = Array.isArray(raw) ? raw.map((part) => part?.text ?? '').join('') : (raw ?? '')
  const content = joined.trim() ? joined : (choice?.message?.reasoning_content ?? '')
  if (!content.trim()) {
    return json(
      {
        error: 'the model sent no text back',
        detail: `finish=${choice?.finish_reason ?? 'none'} usage=${JSON.stringify(parsed.usage ?? {}).slice(0, 160)}`,
      },
      502,
    )
  }

  return json({ text: content, model: parsed.model ?? 'arena-auto', usage: parsed.usage ?? {} })
})
