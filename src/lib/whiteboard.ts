import { aiChat } from './ai'
import { readRedactionOn, readTerms, redact, restore, type RedactionMap } from './redact'

/**
 * The whiteboard tutor.
 *
 * A question goes in, and the answer comes back as a small number of steps. Each
 * step is one spoken sentence plus the marks that should be on the board when that
 * sentence is said: a heading, a box, an arrow, a circle, a label. The page draws
 * them in order and speaks the sentence, so the explanation arrives at the pace of
 * a person at a whiteboard rather than as a wall of text.
 *
 * The contract is deliberately small. A model that has to invent a scene graph will
 * invent coordinates that land off the board, or a shape the page cannot draw; five
 * primitives in a 0-100 grid are enough for anatomy, tests, sequences and flow.
 */
export type Shape =
  | { k: 't'; x: number; y: number; text: string; size?: number }
  | { k: 'b'; x: number; y: number; w: number; h: number; text?: string }
  | { k: 'a'; x1: number; y1: number; x2: number; y2: number; text?: string }
  | { k: 'l'; x1: number; y1: number; x2: number; y2: number }
  | { k: 'c'; x: number; y: number; r: number; text?: string }

export interface Step {
  say: string
  shapes: Shape[]
}

export interface Board {
  title: string
  steps: Step[]
}

const SYSTEM = `أنت أستاذ علاج طبيعي بيشرح على سبورة لطالب في السنة الخامسة.

ترد بـ JSON فقط، من غير أي كلام قبله أو بعده، بالشكل ده بالظبط:
{"title":"عنوان قصير بالعربي","steps":[{"say":"جملة واحدة بالعربي تتقال بصوت عالي","shapes":[{"k":"t","x":50,"y":12,"text":"عنوان"}]}]}

قواعد الرسم:
- كل الإحداثيات من 0 إلى 100. x من الشمال لليمين، y من فوق لتحت.
- الأشكال المسموحة بس: "t" نص (x,y,text,size من 3 إلى 7)، "b" مستطيل (x,y,w,h,text)، "a" سهم (x1,y1,x2,y2,text)، "l" خط (x1,y1,x2,y2)، "c" دايرة (x,y,r,text).
- من 3 لـ 7 خطوات. كل خطوة فيها جملة واحدة قصيرة تتقال، وشكلين أو تلاتة على الأكثر.
- الشكل بيتضاف على اللي قبله: ما تعيدش رسم اللي اترسم، كمّل عليه.
- ما تحطش نص طويل جوه شكل: 6 كلمات كتير عليه. النص الطويل مكانه "say".
- المصطلحات الطبية بالإنجليزي زي ما هي، والشرح عربي فصحى.
- ما تختلقش أرقام أو مراجع مش في المادة اللي معاك. لو السؤال مش في المادة، قول إنه مش موجود فيها في أول خطوة واقف.`

const clamp = (value: unknown, fallback = 50) => {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.max(0, Math.min(100, number))
}

const clean = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim()

function parseShape(raw: unknown): Shape | null {
  if (!raw || typeof raw !== 'object') return null
  const shape = raw as Record<string, unknown>
  const kind = clean(shape.k).toLowerCase()
  if (kind === 't') {
    const text = clean(shape.text)
    if (!text) return null
    return { k: 't', x: clamp(shape.x), y: clamp(shape.y), text, size: Math.max(3, Math.min(7, Number(shape.size) || 4.6)) }
  }
  if (kind === 'b') {
    const w = Math.max(4, Math.min(90, Number(shape.w) || 24))
    const h = Math.max(3, Math.min(60, Number(shape.h) || 10))
    return { k: 'b', x: clamp(shape.x), y: clamp(shape.y), w, h, text: clean(shape.text) || undefined }
  }
  if (kind === 'a') {
    return { k: 'a', x1: clamp(shape.x1), y1: clamp(shape.y1), x2: clamp(shape.x2), y2: clamp(shape.y2), text: clean(shape.text) || undefined }
  }
  if (kind === 'l') {
    return { k: 'l', x1: clamp(shape.x1), y1: clamp(shape.y1), x2: clamp(shape.x2), y2: clamp(shape.y2) }
  }
  if (kind === 'c') {
    return { k: 'c', x: clamp(shape.x), y: clamp(shape.y), r: Math.max(2, Math.min(30, Number(shape.r) || 8)), text: clean(shape.text) || undefined }
  }
  return null
}

/** Reads the board out of the model's answer, or says why it cannot be drawn. */
export function parseBoard(text: string): Board | null {
  const body = text.replace(/```(?:json)?/gi, '')
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  let parsed: { title?: unknown; steps?: unknown }
  try {
    parsed = JSON.parse(body.slice(start, end + 1)) as { title?: unknown; steps?: unknown }
  } catch {
    return null
  }
  if (!Array.isArray(parsed.steps)) return null
  const steps: Step[] = []
  for (const raw of parsed.steps) {
    if (!raw || typeof raw !== 'object') continue
    const step = raw as { say?: unknown; shapes?: unknown }
    const say = clean(step.say)
    const shapes = Array.isArray(step.shapes) ? step.shapes.map(parseShape).filter((shape): shape is Shape => Boolean(shape)) : []
    // A step with nothing said and nothing drawn is not a step.
    if (!say && !shapes.length) continue
    steps.push({ say, shapes: shapes.slice(0, 5) })
    if (steps.length >= 8) break
  }
  if (steps.length < 2) return null
  return { title: clean(parsed.title) || 'شرح على السبورة', steps }
}

/**
 * One question, one board.
 *
 * The material is the section the question is about, when there is one: the board is
 * built from the same text the pack was built from, so the drawing cannot teach
 * something the lecture does not say.
 */
export async function buildBoard(
  question: string,
  material: string,
  options: { signal?: AbortSignal } = {},
): Promise<Board> {
  const ask = [
    material.trim() ? `المادة اللي عندك:\n${material.slice(0, 6000)}` : 'ما فيش مادة مرفوعة. اشرح المفهوم الطبي العام.',
    '',
    `السؤال: ${question.trim()}`,
    '',
    'ارسم الشرح على السبورة خطوة خطوة، بالشكل المطلوب بالظبط.',
  ].join('\n')
  const redactionOn = await readRedactionOn()
  const terms = redactionOn ? await readTerms() : []
  const safe: { text: string; map: RedactionMap } = terms.length ? redact(ask, terms) : { text: ask, map: {} }
  const reply = await aiChat(
    [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: safe.text },
    ],
    { maxTokens: 1600, json: true, route: 'heavy', signal: options.signal },
  )
  const board = parseBoard(reply.text)
  if (!board) throw new Error('الشرح رجع مش مفهوم. جرّب تسأل تاني.')
  if (!Object.keys(safe.map).length) return board
  const back = (value: string) => restore(value, safe.map)
  return {
    title: back(board.title),
    steps: board.steps.map((step) => ({
      say: back(step.say),
      shapes: step.shapes.map((shape) => ('text' in shape && shape.text ? { ...shape, text: back(shape.text) } : shape)),
    })),
  }
}
