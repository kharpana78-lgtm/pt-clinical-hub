import { aiChat } from './ai'
import type { SavedLecture } from './lectures'
import { readRedactionOn, readTerms, redact, restore, type RedactionMap } from './redact'

/**
 * One summary for a whole lecture.
 *
 * The packs are built part by part, because a 100-page deck is too much for one
 * request. That split is an implementation detail, and a reader who wants the
 * lecture as one document should not have to assemble it himself. This takes the
 * part summaries the packs already hold and writes one piece from them: not a
 * concatenation, one piece of Arabic prose with the medical terms in English, the
 * way the rest of the material reads.
 */
export interface LectureSummary {
  text: string
  at: number
  /** The part titles this summary was written from. */
  covered: string[]
  model?: string
  provider?: string
}

interface PartSummary {
  title: string
  summary: string
}

/** Which parts have a summary to feed, and which are still missing. */
export function summaryParts(lecture: SavedLecture): { ready: PartSummary[]; missing: string[] } {
  const ready: PartSummary[] = []
  const missing: string[] = []
  for (const section of lecture.sections ?? []) {
    const summary = (lecture.packs?.[section.id]?.study?.summary ?? '').trim()
    const title = (section.title ?? '').trim() || `Section ${ready.length + missing.length + 1}`
    if (summary) ready.push({ title, summary })
    else missing.push(title)
  }
  return { ready, missing }
}

const SUMMARY_PROMPT = `أنت تكتب ملخصًا واحدًا لمحاضرة علاج طبيعي كاملة، من ملخصات أجزائها اللي هتوصلك.

الملخص ده بيتقرا كصفحة واحدة، مش قايمة أجزاء.

قواعد:
- اكتب بالعربية الفصحى، وكل مصطلح طبي يفضل بالإنجليزي زي ما هو.
- ممنوع تذكر إن فيه أجزاء أو أقسام أو إن الكلام متجمّع من حتت. ممنوع عناوين فرعية.
- ابدأ بأهم فكرة في المحاضرة، وبعدين امشي على المادة بترتيب منطقي، واقفل بالنقط اللي بتتسأل في الامتحان.
- ادمج اللي متكرر مرة واحدة، ومتكررش نفس الجملة.
- ما تخترعش معلومة مش موجودة في اللي وصلك، ولا رقم ولا اسم.
- الطول: من 6 لـ 10 فقرات قصيرة، كل فقرة فكرة واحدة.
- مفيش مقدمة ولا خاتمة عامة، ومفيش ماركداون.

اكتب النص النهائي بس.`

export async function summarizeLecture(
  lecture: SavedLecture,
  options: { signal?: AbortSignal } = {},
): Promise<LectureSummary> {
  const { ready, missing } = summaryParts(lecture)
  if (!ready.length) {
    throw new Error('مفيش ولا جزء متولّد في المحاضرة دي. ولّد الأجزاء الأول.')
  }
  const ask = [
    `المحاضرة: ${(lecture.customTitle ?? lecture.title ?? '').trim()}`,
    '',
    ...ready.map((part, index) => `الجزء ${index + 1} — ${part.title}\n${part.summary}`),
  ].join('\n\n')

  // The names rule holds here too: the part summaries carry whatever the packs
  // carry, so the same list is applied before this leaves the device and the
  // answer is restored before it is stored.
  const redactionOn = await readRedactionOn()
  const terms = redactionOn ? await readTerms() : []
  const safe: { text: string; map: RedactionMap } = terms.length ? redact(ask, terms) : { text: ask, map: {} }

  const reply = await aiChat(
    [
      { role: 'system', content: SUMMARY_PROMPT },
      { role: 'user', content: safe.text },
    ],
    { maxTokens: 2000, temperature: 0.3, route: 'fast', signal: options.signal },
  )
  const back = (value: string) => (Object.keys(safe.map).length ? restore(value, safe.map) : value)
  const text = back((reply.text ?? '').trim())
  if (text.length < 120) {
    throw new Error('الملخص رجع قصير قوي، جرّب تاني.')
  }
  return {
    text,
    at: Date.now(),
    covered: ready.map((part) => part.title),
    model: reply.usage?.model,
    provider: reply.usage?.provider,
  }
}
