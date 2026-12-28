import { aiChat } from './ai'
import { readRedactionOn, readTerms, redact, restore, type RedactionMap } from './redact'
import { displayTitle, listLectures, type SavedLecture } from './lectures'
import { sectionHeading } from './pdf'
import type { SectionStudy } from './study'

/**
 * الشفوي بالصوت: يسأل، يسمع جوابك، ويقولك إيه اللي كان ناقص.
 *
 * The oral exam is the part of the exam nobody can practise alone: he says the
 * answer out loud, and the thing he cannot do for himself is hear which point he
 * left out. So the questions come from his own pack - never invented - and the
 * judgement is made against what that pack actually holds, which is the only
 * standard he can be held to.
 *
 * A question is only offered when the pack holds what it takes to judge an answer
 * to it: a question with its correct option and the reason, or a key point. A
 * pack with nothing to ask is said so plainly rather than padded with filler.
 */
export interface OralQuestion {
  id: string
  /** What is said aloud, in the exam register he is being trained for. */
  prompt: string
  /** What a complete answer has to contain, taken from his own pack. */
  expected: string[]
  kind: 'question' | 'point'
}

export interface OralSection {
  lectureId: string
  lectureTitle: string
  sectionId: string
  sectionTitle: string
  questions: OralQuestion[]
}

export interface OralVerdict {
  score: number
  covered: string[]
  missed: string[]
  verdict: string
}

const MAX_QUESTIONS = 8

/** Every section that has enough in its pack to be examined out loud. */
export function buildOral(lectures: SavedLecture[]): OralSection[] {
  const sections: OralSection[] = []
  for (const lecture of lectures) {
    const lectureTitle = displayTitle(lecture)
    for (const section of lecture.sections ?? []) {
      const study = lecture.packs?.[section.id]?.study
      if (!study) continue
      const questions = oralQuestions(study)
      if (!questions.length) continue
      sections.push({
        lectureId: lecture.id,
        lectureTitle,
        sectionId: section.id,
        sectionTitle: sectionHeading(section, (lecture.sections ?? []).findIndex((item) => item.id === section.id)),
        questions,
      })
    }
  }
  return sections
}

export async function loadOral(): Promise<OralSection[]> {
  return buildOral(await listLectures())
}

function clean(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

/**
 * The questions, from the pack and nowhere else.
 *
 * The pack's own questions are asked first, as an examiner would ask them: the
 * stem, with the answer he must produce. The key points follow as "اشرح" prompts,
 * because a viva is not only multiple choice - he has to talk about a heading.
 */
export function oralQuestions(study: SectionStudy): OralQuestion[] {
  const out: OralQuestion[] = []
  const asked = new Set<string>()
  for (const [index, question] of (study.questions ?? []).entries()) {
    const stem = clean(question?.stem)
    if (stem.length < 12) continue
    const answer = clean(question?.options?.[question?.answer ?? -1])
    const why = clean(question?.whyRight)
    const expected = [answer, why].filter((item) => item.length > 3)
    if (!expected.length) continue
    const key = stem.slice(0, 60)
    if (asked.has(key)) continue
    asked.add(key)
    out.push({ id: `q${index}`, prompt: stem, expected, kind: 'question' })
    if (out.length >= MAX_QUESTIONS) return out
  }
  for (const [index, point] of (study.keyPoints ?? []).entries()) {
    const text = clean(point)
    // A heading is short; a sentence is not a heading. Both are asked, but the
    // prompt has to read like a question either way.
    if (text.length < 20) continue
    const key = text.slice(0, 60)
    if (asked.has(key)) continue
    asked.add(key)
    out.push({ id: `p${index}`, prompt: `اتكلم عن: ${text}`, expected: [text], kind: 'point' })
    if (out.length >= MAX_QUESTIONS) return out
  }
  return out
}

const GRADE_PROMPT = `أنت ممتحن شفوي في العلاج الطبيعي. الطالب بيجاوب بصوته، والكلام اللي وصلك هو تحويل صوتي وممكن يكون فيه أخطاء تحويل.

هتجيب معاك: السؤال، والنقط اللي الإجابة الكاملة لازم تحتوي عليها (من محاضرة الطالب نفسه).
احكم على إجابة الطالب بالنسبة للنقط دي بالظبط، مش بالنسبة لأي معلومة تانية.

قواعد:
- ما تخترعش نقطة مش موجودة في القائمة.
- لو الطالب قال المعنى بألفاظ تانية، اعتبرها مغطاة.
- اللي مش موجود في كلامه، حتى لو صح علميًا، يتحسب ناقص.
- لو الجواب فاضي أو مش متعلق بالسؤال، الدرجة صفر والنقط الناقصة كلها.
- verdict: جملة واحدة بالعامية المصرية تقول له أقرب حاجة ناقصة، من غير مجاملة.
- الدرجة والـ verdict لازم يتفقوا: أي درجة أقل من 9 معناها إن الإجابة ناقصة، وممنوع تكتب إنها كاملة أو إنه جاوب على كل المطلوب.

رد بـ JSON بس:
{"score": 0-10, "covered": ["..."], "missed": ["..."], "verdict": "..."}`

function parseJson(text: string): Record<string, unknown> | null {
  const trimmed = text.trim()
  const attempts = [trimmed]
  const first = trimmed.indexOf('{')
  const last = trimmed.lastIndexOf('}')
  if (first >= 0 && last > first) attempts.push(trimmed.slice(first, last + 1))
  for (const candidate of attempts) {
    try {
      const parsed = JSON.parse(candidate)
      if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>
    } catch {
      /* try the next shape */
    }
  }
  return null
}

function asList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => clean(item)).filter((item) => item.length > 1)
}

/**
 * The sentence under a score.
 *
 * The grader's own sentence is only kept when the score says the answer is whole.
 * Anywhere below that, the verdict is built from the points it listed as missing,
 * so "5/10" can never arrive with "your answer is complete".
 */
export function verdictFor(score: number, missed: string[], spokenVerdict = ''): string {
  const complete = score >= 9 && missed.length === 0
  if (complete) return spokenVerdict || 'إجابة كاملة، جاوبت على كل النقط.'
  // A point copied out of the grader ends in a full stop of its own; the sentence
  // around it must not end up with two, and a bare "ناقص <clause>" reads like a
  // broken label. "لسه ناقص: ..." is the sentence he would say.
  const trim = (item: string) => item.replace(/[.۔]+\s*$/, '').trim()
  if (missed.length) return `لسه ناقص: ${missed.slice(0, 2).map(trim).join('، و')}.`
  return 'الإجابة ناقصة. راجع النقط اللي تحت.'
}

/**
 * Grades one spoken answer against the pack it came from.
 *
 * The answer is the student's own speech, so an empty one is graded as empty
 * rather than sent to a model to be filled in: a model asked to grade silence
 * writes a polite paragraph about nothing.
 */
export async function gradeAnswer(
  question: OralQuestion,
  answer: string,
  options: { signal?: AbortSignal } = {},
): Promise<OralVerdict> {
  const spoken = clean(answer)
  if (spoken.length < 4) {
    return {
      score: 0,
      covered: [],
      missed: [...question.expected],
      verdict: 'مفيش إجابة تتقيّم. اتكلم تاني وجاوب على السؤال.',
    }
  }
  // The examiner reads the same material the pack was built from, so it carries the
  // same names; the list is applied here too, and the verdict is restored after.
  const redactionOn = await readRedactionOn()
  const terms = redactionOn ? await readTerms() : []
  const ask = [
    `السؤال: ${question.prompt}`,
    '',
    'النقط اللي الإجابة الكاملة لازم تحتوي عليها:',
    ...question.expected.map((item, index) => `${index + 1}. ${item}`),
    '',
    `إجابة الطالب (محوّلة من صوته): ${spoken}`,
  ].join('\n')
  const safe: { text: string; map: RedactionMap } = terms.length ? redact(ask, terms) : { text: ask, map: {} }
  const reply = await aiChat(
    [
      { role: 'system', content: GRADE_PROMPT },
      { role: 'user', content: safe.text },
    ],
    { maxTokens: 700, json: true, route: 'fast', signal: options.signal },
  )
  const parsed = parseJson(reply.text)
  if (!parsed) {
    throw new Error('الممتحن مرجّعش تقييم مفهوم. جرّب تاني.')
  }
  const rawScore = Number(parsed.score)
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(10, Math.round(rawScore))) : 0
  const back = (value: string) => (Object.keys(safe.map).length ? restore(value, safe.map) : value)
  const covered = asList(parsed.covered).map(back)
  const missed = asList(parsed.missed).map(back)
  const spokenVerdict = back(clean(parsed.verdict) || '')
  // The score decides the verdict, not the model's sentence. A grader that handed
  // back 5/10 with "إجابتك صح ومكتملة" told him two opposite things in one card,
  // and the sentence is the part he believes. Below a full answer, the verdict is
  // built here from the points that are actually missing, so the two always agree.
  return {
    score,
    covered,
    missed,
    verdict: verdictFor(score, missed, spokenVerdict),
  }
}

/**
 * Speaking, where the device can speak Arabic.
 *
 * The app has no audio of its own: the browser's own voice reads the question, so
 * nothing is downloaded and nothing is generated. If the device has no Arabic
 * voice the question is still on screen, and the page says the voice is missing
 * instead of going silent without a word.
 */
export function speechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function speak(text: string): boolean {
  if (!speechAvailable()) return false
  const synth = window.speechSynthesis
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'ar-EG'
  utterance.rate = 0.95
  const voices = synth.getVoices()
  const arabic = voices.find((voice) => /^ar/i.test(voice.lang))
  if (arabic) utterance.voice = arabic
  synth.speak(utterance)
  return true
}

export function stopSpeaking(): void {
  if (speechAvailable()) window.speechSynthesis.cancel()
}

/** The browser's own recogniser, when it has one. */
export interface Recogniser {
  start: () => void
  stop: () => void
  abort: () => void
}

interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

export function recognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false
  const scope = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  return Boolean(scope.SpeechRecognition || scope.webkitSpeechRecognition)
}

export function createRecogniser(handlers: {
  onText: (text: string, final: boolean) => void
  onError: (message: string) => void
  onEnd: () => void
}): Recogniser | null {
  if (!recognitionAvailable()) return null
  const scope = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike
    webkitSpeechRecognition?: new () => SpeechRecognitionLike
  }
  const Ctor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition
  if (!Ctor) return null
  const recognition = new Ctor()
  recognition.lang = 'ar-EG'
  recognition.continuous = true
  recognition.interimResults = true
  recognition.onresult = (event) => {
    let text = ''
    let final = false
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index]
      text += result[0]?.transcript ?? ''
      if (result.isFinal) final = true
    }
    handlers.onText(text, final)
  }
  recognition.onerror = (event) => {
    // "no-speech" and "aborted" are the browser saying nothing was said, not a
    // failure of the page; the rest are named so he knows why the mic stopped.
    const code = event?.error ?? 'unknown'
    if (code === 'no-speech' || code === 'aborted') {
      handlers.onEnd()
      return
    }
    handlers.onError(code)
  }
  recognition.onend = () => handlers.onEnd()
  return {
    start: () => recognition.start(),
    stop: () => recognition.stop(),
    abort: () => recognition.abort(),
  }
}
