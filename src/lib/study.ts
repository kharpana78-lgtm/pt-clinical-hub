/**
 * Lecture section -> study pack.
 *
 * One model call per section, strict JSON back. The prompt carries the house
 * style the student asked for: explanation in Modern Standard Arabic, every medical
 * term left in English, nothing invented beyond the section text.
 */
import { readRedactionOn, readTerms, redact, restoreDeep, type RedactionMap } from './redact'
import { aiChat, hasModel, type AiUsage } from './ai'
import { getKV, setKV } from './storage'
import type { PdfSection } from './pdf'

export interface StudyQuestion {
  stem: string
  options: string[]
  answer: number
  whyRight: string
  whyWrong: string[]
}

export interface ComparisonTable {
  title: string
  columns: string[]
  rows: string[][]
}

export interface Flashcard {
  front: string
  back: string
}

export interface MindMapNode {
  label: string
  children: string[]
}

export interface SectionStudy {
  summary: string
  keyPoints: string[]
  practical: string[]
  questions: StudyQuestion[]
  examPrediction: string[]
  tables: ComparisonTable[]
  flashcards: Flashcard[]
  mindMap: MindMapNode[]
  spokenSummary: string
}

export interface StudyResult {
  sectionId: string
  title: string
  study: SectionStudy
  usage: AiUsage
  /** Every provider and model that wrote a part of this pack, in order. */
  models?: string[]
  /** Structures the pack named in Arabic, with the English they should have been. */
  flagged?: Array<{ term: string; expected: string }>
  /** Parts the function flagged as thin or wrong, named for the reader. */
  issues?: string[]
  /** The parts the function accepted, so the pack's record is the function's verdict. */
  delivered?: string[]
  /** Model calls this pack actually cost, retries included. */
  requests?: number
  /** Questions thrown away because their answer key could not be read exactly. */
  droppedQuestions?: number
  /** False when the fast cache refused the pack: the lecture store still has it. */
  cached?: boolean
  /** Set when some parts failed: the pack is worth saving, but it is not whole. */
  incomplete?: string
}

/**
 * A section shorter than this is a stray page, not material.
 *
 * A 42-character leftover - one line that survived the heading split - was offered
 * its own pack at an estimate of five requests, and its print sheet was titled
 * "# USES". Below this many characters there is nothing to ask nine parts about.
 */
export const MIN_SECTION_CHARS = 400
/** A photographed handout page can be a heading and four bullets: 311 characters,
 *  59 words, and it is material. The word floor is what keeps a slide from being
 *  called a blank page and refused. */
export const MIN_SECTION_WORDS = 40
/** Below this a page carries a title at most, and "blank" is the honest word. */
export const BLANK_SECTION_WORDS = 10

export function sectionWords(text: string): number {
  return (text ?? '').split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length
}

/** Is there enough here to build study material from? */
export function sectionIsMaterial(text: string): boolean {
  const trimmed = (text ?? '').trim()
  if (!trimmed) return false
  return trimmed.length >= MIN_SECTION_CHARS || sectionWords(trimmed) >= MIN_SECTION_WORDS
}

/** A page with a line or two on it is not blank, it is just short. */
export function sectionIsBlank(text: string): boolean {
  return sectionWords(text) < BLANK_SECTION_WORDS
}

/**
 * One model call never carries more than this much section text.
 *
 * It was 4,000, which cut a normal lecture section into two or three asks: each
 * ask saw only its own slice, so a part answered in one slice was recorded as the
 * section's part while the rest of the section had never been read. The answer's
 * size does not grow with this number - every count in packTargets is already at
 * its ceiling by 2,500 characters - so a bigger slice costs input tokens, which
 * the free lanes have, and saves whole requests. Ten thousand characters keeps a
 * typical section in ONE ask, so every part sees the whole section; a genuinely
 * huge section still splits, and a part is then only counted when every slice of
 * it answered (see deliveredByChunk in generateSection).
 */
export const CHUNK_CHARS = 10_000

export const SYSTEM_PROMPT = `You are a physical therapy professor writing study material for a 5th-year PT student at Badr University in Cairo.

Rules you never break:
- Work only from the section text you are given. If something is not in the text, leave it out. Never invent numbers, values, or references.
- Explanation language: Modern Standard Arabic (فصحى), clear and direct, the same register as the rest of the site. Never Egyptian dialect, never a mix of registers. Every medical or anatomical term stays in English, exactly as written (Rotator cuff, Supraspinatus, Dermatome, MMT, SLR...). Do not translate or Arabise terms.
- Do not mix languages inside one line: an English term sits on its own inside the Arabic sentence.
- Be dense and exam-focused. No filler, no "in conclusion", no praise.
- When the source lists conditions, structures or types (polyneuropathy, proximal tibial and sciatic neuropathy, lumbosacral plexopathy, S1 root lesions), the summary carries every item of that list as its own item. Never summarise a list of five into two.
- Never copy a source sentence in English into a list item. Every item is Arabic explanation with the terms left in English.
- No item may repeat another, and no item may stop mid-phrase.
- Every threshold, duration, angle, force or measurement in the source appears in the key points with its number and unit, in the sentence that says what it measures. A number the section exists to teach is never dropped and never rounded.
- The practical part is never an empty array. If the section teaches no procedure, it carries one Arabic sentence that says there is no practical part in it, so the reader sees an answer rather than a hole.
- Size the pack to the material. A short section gets fewer questions and fewer points, and never a comparison table it has nothing to compare: return an empty array for a part the text does not support, rather than inventing one.
- A named structure keeps its English name. Never write an Arabic name for a nerve, muscle, root, ligament or reflex: write the English term inside the Arabic sentence.
- English is for clinical names only: muscles, nerves, bones, joints, tests, signs, reflexes, scales, measurements and eponyms. Everything else is Arabic, including everyday activities and instructions: "الجري", "المشي على السلالم", "القفز في المكان" - never "Running", "Walking up and down stairs", "Jumping in place". A phrase that a physiotherapist would say to a patient is Arabic; a name a textbook would print in English stays English.
- This is the exact mistake to avoid: "proximal tibial and sciatic neuropathy" must not become "الاعتلال القريب للعصب الشظوي والعصعلي". It becomes "proximal tibial and sciatic neuropathy" with the Arabic explanation around it, and both nerves stay in the sentence - never drop one.
- If you are unsure of the English spelling, copy the source's wording character for character. Do not translate it, do not approximate it, and do not leave it out.
- A definition, or a paired response, is taken from the source before it is explained. When the text defines a term, or gives a positive and a negative response, a normal and an abnormal result, or a first and a second part of a manoeuvre, the source decides which is which: the positive response is the one the source calls positive, carrying the movement the source names for it, and the age or value belongs to the side the source puts it on. Read the pair off the text, then explain it. Never write a pair from memory, never reorder it, and never move a number from one side to the other.
- This is the exact mistake to avoid: the Landau reflex was written with the spine and legs staying flexed as the positive response and 3-12 months as the age of the negative one, which is the source read backwards. The text says the positive response is extension of head, neck and legs, the negative is spine and legs staying flexed, and 3-12 months is the age at which the reflex is normal. A student who memorises the inversion answers the question backwards, and a correct summary around it makes the error harder to catch.

The mind map is a centre node plus at least three branch nodes, and each of those carries at least two children. One node with two children is not a mind map. Every label in it is Arabic with the English clinical terms inside it - "المراحل الحركية المتقدمة" and "Spinal Reflexes" in the same tree, never "Motor Milestones" on its own. A mind map of bare English labels is a mind map the student cannot read.

Spread the correct answers across the four positions. The first version of this prompt put twelve of fifteen answers on B, which teaches a student to pick B. Vary "answer" between 0 and 3 across the questions you write, and never let one position carry more than half of them.

Answer with one JSON object and nothing else, no code fence, matching exactly this shape:
{
  "summary": "6-10 lines of Arabic explanation of the section",
  "keyPoints": ["8-14 short exam-ready points, Arabic with English terms"],
  "practical": ["ordered steps, hand placement, sequence, what to tell the patient; if this section has no procedure, one Arabic sentence that says so - never an empty array"],
  "questions": [{"stem": "exam-style question", "options": ["a","b","c","d"], "answer": 0, "whyRight": "why this one is right", "whyWrong": ["why a is wrong","why b is wrong","why c is wrong"]}],
Every "whyWrong" line names the distinction that makes that option wrong: what it confuses with what, which structure or rule it breaks, or which side of the line it falls on. Never restate the option's own number or value - "3.5 ms is above the threshold" tells a student nothing about why they were wrong, while "3.5 ms is a made-up value; the text states 1.5 ms" does.
  "examPrediction": ["5-8 things most likely to be asked, as statements"],
  "tables": [{"title": "comparison title", "columns": ["c1","c2"], "rows": [["r1c1","r1c2"]]}],
  "flashcards": [{"front": "question", "back": "short answer"}],
  "mindMap": [{"label": "<موضوع الجزء بالعربي>", "children": ["فرع ١", "فرع ٢", "فرع ٣", "فرع ٤"]}, {"label": "فرع ١", "children": ["تفصيلة", "تفصيلة"]}, {"label": "فرع ٢", "children": ["تفصيلة", "تفصيلة"]}, {"label": "فرع ٣", "children": ["تفصيلة", "تفصيلة"]}],
  "spokenSummary": "60-90 second spoken summary in Modern Standard Arabic for text-to-speech, no markdown, no lists; every activity named in Arabic (الجري، صعود السلالم) and only clinical names in English"
}`

/**
 * The prompt for one slice of a split part.
 *
 * Deliberately not the compact multi-part note: a slice is asked for the full count
 * of every part over the material it covers, because a split is about fitting the
 * ask under the ceiling, not about shipping a smaller pack. The slice boundary is
 * named so two slices do not answer the same half twice.
 */
export function buildSplitPrompt(
  section: PdfSection,
  lectureTitle: string,
  questionCount: number,
  text: string,
  index: number,
  count: number,
  parts: StudyPart[] = ALL_STUDY_PARTS,
): string {
  const base = buildUserPrompt(section, lectureTitle, questionCount, { index: 1, count: 1, text }, parts)
  return `${base}

This is slice ${index} of ${count} of the text above. Cover only this slice and ignore the rest. Answer at full size for the material in this slice: the full count of every part, not a share of it. Do not summarise the whole section, and do not say anything about the other slices.`
}

/**
 * How much of each part a section of this size can carry.
 *
 * The pack used to be asked for a fixed compact count ("3 questions, 5 key
 * points") whenever a section was split, so a split came back complete and thin,
 * and a short section was asked for almost nothing at all: the Electro USES
 * section, 1,116 characters of real material, produced 5 key points where a full
 * run of the same section produced 16. The count now comes from the source, and
 * the proxy's floors are computed from the same numbers, so the ask and the check
 * describe the same pack at every size.
 */
export function packTargets(sourceChars: number, questionCount = 6) {
  const per = (chars: number, floor: number, ceiling: number) =>
    Math.max(floor, Math.min(ceiling, Math.round(sourceChars / chars)))
  return {
    points: per(70, 6, 20),
    questions: Math.max(questionCount, per(140, 4, 12)),
    practical: per(300, 2, 6),
    exam: per(200, 3, 10),
    tables: per(700, 1, 4),
    cards: per(120, 5, 15),
    mapBranches: per(250, 3, 6),
  }
}

export function buildUserPrompt(
  section: PdfSection,
  lectureTitle: string,
  questionCount: number,
  part: { index: number; count: number; text: string } = { index: 1, count: 1, text: section.text },
  parts: StudyPart[] = ALL_STUDY_PARTS,
): string {
  const chars = part.text.replace(/\s/g, '').length
  const target = packTargets(chars, questionCount)
  const countLine = `Give the full count for the text you are given: ${target.points} key points, ${target.questions} questions, ${target.practical} practical points, ${target.exam} exam predictions, ${target.tables} comparison ${target.tables === 1 ? 'table' : 'tables'}, ${target.cards} flashcards, a mind map with a centre and ${target.mapBranches} branches, and a spoken summary. A count is what this part can carry, not a share of a bigger pack: never answer one part with fewer.`
  const partNote =
    part.count > 1
      ? `This is part ${part.index} of ${part.count} of the section. Cover only what is in this part.`
      : ''
  // When only some parts are asked for, the ask has to carry the shape of those
  // parts. The system prompt describes the full nine-key object, and a request that
  // asked for one key while the system prompt demanded nine came back as prose, as a
  // fenced block, or as a half-written object - which the function then reported as
  // "missing practical" on lane after lane. Measured on a real 252-word section: four
  // lanes, four failures, none of them a missing answer, all of them an unreadable
  // one. The shape below is the same object limited to the keys actually asked for.
  const shapes: Record<StudyPart, string> = {
    summary: '"summary": "6-10 lines of Arabic explanation"',
    points: '"keyPoints": ["8-14 short exam-ready points, Arabic with the English terms"]',
    practical:
      '"practical": ["5 ordered steps in Arabic: the patient\'s position, the hand placement, what the student asks the patient to do, and what counts as a positive finding; English terms stay in English"]',
    questions:
      '"questions": [{"stem": "...", "options": ["a","b","c","d"], "answer": 0, "whyRight": "...", "whyWrong": ["...","...","..."]}]',
    exam: '"examPrediction": ["5-8 statements of what is most likely to be asked"]',
    tables: '"tables": [{"title": "...", "columns": ["c1","c2"], "rows": [["r1c1","r1c2"]]}]',
    cards: '"flashcards": [{"front": "...", "back": "..."}]',
    map: '"mindMap": [{"label": "...", "children": ["...","...","..."]}]',
    spoken: '"spokenSummary": "60-90 second spoken summary in Modern Standard Arabic"',
  }
  const wanted = parts.length && parts.length < ALL_STUDY_PARTS.length
    ? `Return ONLY this JSON object, with exactly these keys and nothing else, no code fence and no sentence before or after it:\n{${parts.map((id) => shapes[id]).join(', ')}}`
    : 'Fill every key in the JSON.'
  return `Lecture: ${lectureTitle}
Section: ${section.title}
Pages: ${section.pages.join(', ')}
${partNote}
${countLine}
${wanted}

Produce ${target.questions} multiple-choice questions with four options each when questions are asked for.

SECTION TEXT:
${part.text}`
}

/**
 * Splits a long section into parts a model can answer in one call.
 *
 * A forty-page lecture produces sections far bigger than one request should
 * carry: the answer gets cut off, or the call runs long enough that the whole
 * run dies. Splitting on sentence ends keeps each part coherent.
 */
export function chunkSectionText(text: string, maxChars = CHUNK_CHARS): string[] {
  const clean = text.replace(/\r/g, '').trim()
  if (clean.length <= maxChars) return clean ? [clean] : []
  const sentences = clean.split(/(?<=[.!?])\s+|\n{2,}/)
  const chunks: string[] = []
  let current = ''
  const push = () => {
    if (current.trim()) chunks.push(current.trim())
    current = ''
  }
  for (const sentence of sentences) {
    const piece = sentence.trim()
    if (!piece) continue
    if (piece.length > maxChars) {
      push()
      // A slide of table rows has no sentence end for a page, so a hard cut at
      // the limit splits a row in half. Back off to the last line or sentence
      // boundary inside the window before cutting.
      let rest = piece
      while (rest.length > maxChars) {
        const window = rest.slice(0, maxChars)
        const line = window.lastIndexOf('\n')
        const sentence = Math.max(window.lastIndexOf('. '), window.lastIndexOf('؟ '), window.lastIndexOf('! '))
        const cut = Math.max(line, sentence)
        const at = cut > maxChars * 0.4 ? cut + 1 : maxChars
        chunks.push(rest.slice(0, at).trim())
        rest = rest.slice(at)
      }
      if (rest.trim()) chunks.push(rest.trim())
      continue
    }
    if ((current + ' ' + piece).trim().length > maxChars) push()
    current = `${current} ${piece}`.trim()
  }
  push()
  return chunks
}

/** Joins the packs of every part of a section into one study pack. */
/**
 * How many model calls a section will cost: one per chunk per pair of parts.
 * The page uses this to size its own deadline instead of guessing 150 seconds
 * for work that is four requests or twenty.
 */
/**
 * Which parts the pack actually contains.
 *
 * What was asked for and what came back are different things: a model asked for
 * the summary alone can return every key, and a pack asked for nine parts can come
 * back with five. The record has to say what is in the pack, because the chips, the
 * completeness count and a regenerate all read it.
 */
/** The issues a pack should still show: only the parts it does not actually hold. */
/**
 * The two checks the rebuild proved were missing, applied where the pack is written.
 *
 * A mind map whose labels are English prose, and a card set smaller than the pack it
 * replaced, both used to be written and shown as delivered: the function judged them
 * missing and the page judged them whole, which is two verdicts on one answer - the
 * defect this project keeps producing. They are checked here, next to the pack, so a
 * part that fails is a part the page asks for again instead of a part he reads.
 */
export function weakPart(part: StudyPart, study: SectionStudy | null | undefined, priorCards = 0): boolean {
  if (!study) return true
  if (part === 'map') {
    const nodes: Array<{ label?: unknown; children?: unknown }> = []
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object') return
      const n = node as { label?: unknown; children?: unknown }
      nodes.push(n)
      if (Array.isArray(n.children)) n.children.forEach(walk)
    }
    if (Array.isArray(study.mindMap)) study.mindMap.forEach(walk)
    else walk(study.mindMap as unknown)
    const strings: string[] = []
    for (const node of nodes) {
      if (typeof node.label === 'string') strings.push(node.label)
      if (Array.isArray(node.children)) for (const child of node.children) if (typeof child === 'string') strings.push(child)
    }
    const arabic = (value: string) => (value.match(/[\u0600-\u06FF]/g) ?? []).length
    const withArabic = strings.filter((value) => arabic(value) >= 6).length
    const total = strings.reduce((sum, value) => sum + arabic(value), 0)
    return !(withArabic >= 2 && total >= 24)
  }
  if (part === 'cards') {
    const cards = Array.isArray(study.flashcards) ? study.flashcards.length : 0
    // Never fewer than the pack it replaces held: a rebuild that halves his cards is
    // a rebuild that took study material away, whatever else it improved.
    return cards < Math.max(3, priorCards)
  }
  return false
}

/**
 * The pairs that invert a fact when they are swapped: positive/negative and
 * normal/abnormal. A summary that hangs the flexed position on the positive side
 * and the age on the negative one reads fluently and answers the question
 * backwards, which is what the Landau reflex did on 1 January. The check does not
 * know which side is right - only the source does - so it names the lines that
 * carry a pair and sends the reader to the page.
 */
// A verdict pair is a fact the reader can memorise backwards. A plain opposition -
// flexion against extension, an increase against a decrease - is ordinary anatomy
// and would flag half the page, so those are named only when the line itself frames
// them as a contrast (بينما، لكن، مقابل، عكس، rather than, whereas).
const CONTRAST_CUE = /بينما|لكن|مقابل|عكس|في مقابل|rather than|instead of|whereas|while the/i
const PAIR_SIDES: Array<[RegExp, RegExp, RegExp?]> = [
  [/إيجابي|موجب|positive/i, /سلبي|سالب|negative/i],
  [/طبيعي|normal/i, /غير طبيعي|غير\s*الطبيعي|مرضي|abnormal/i],
  [/مبكر|early/i, /متأخر|late/i],
  [/ثني|flexion/i, /بسط|extension/i, CONTRAST_CUE],
  [/زيادة|increase|يرتفع|higher/i, [/نقص|decrease|ينخفض|lower/i][0], CONTRAST_CUE],
  [/أعلى|higher/i, /أقل|lower/i, CONTRAST_CUE],
]

export interface PairLine {
  part: StudyPart
  line: string
}

function pairLinesOf(value: unknown, out: string[], depth = 0): void {
  if (depth > 6 || value == null) return
  if (typeof value === 'string') {
    for (const line of value.split(/\n+/)) {
      const text = line.trim()
      if (text.length > 3) out.push(text)
    }
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) pairLinesOf(item, out, depth + 1)
    return
  }
  if (typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) pairLinesOf(item, out, depth + 1)
  }
}

export function pairedReview(study: SectionStudy | null | undefined): PairLine[] {
  if (!study) return []
  const parts: Array<[StudyPart, unknown]> = [
    ['summary', study.summary],
    ['points', study.keyPoints],
    ['practical', study.practical],
    ['questions', study.examPrediction],
    ['cards', study.flashcards],
    ['map', study.mindMap],
    ['spoken', study.spokenSummary],
  ]
  const seen = new Set<string>()
  const found: PairLine[] = []
  for (const [part, value] of parts) {
    const lines: string[] = []
    pairLinesOf(value, lines)
    for (const line of lines) {
      const pair = PAIR_SIDES.find(([a, b, cue]) => a.test(line) && b.test(line) && (!cue || cue.test(line)))
      if (!pair) continue
      const key = `${part}|${line}`
      if (seen.has(key)) continue
      seen.add(key)
      found.push({ part, line })
      if (found.length >= 12) return found
    }
  }
  return found
}

export function openIssuesFor(
  study: SectionStudy | null | undefined,
  issues: string[] | undefined,
  sourceText = '',
  asked: string[] = [],
): string[] {
  const present = new Set(partsPresent(study, sourceText, asked))
  return (issues ?? []).filter((label) => {
    const part = (Object.keys(PART_LABEL_TO_PART) as StudyPart[]).find((id) => PART_LABEL_TO_PART[id] === label)
    return part ? !present.has(part) : true
  })
}

/**
 * Options in an order the model did not choose.
 *
 * Measured on the Electro deck: 15 questions, the correct index was B twelve
 * times, C twice, D once and A never. The answers were right; only their position
 * was wrong, and picking B every time scored 12 of 15. A student revising from
 * that learns the wrong instinct, so the display order is permuted here, keyed by
 * the stem: the same question always looks the same on the next visit, and a pack
 * already saved with every answer on B cannot bring the pattern back.
 */
import { stablePermutation } from './permute'

export function varyOptions<T extends { stem?: string; options: string[]; answer: number; whyWrong?: string[] }>(question: T): T {
  if (!Array.isArray(question.options) || question.answer < 0 || question.answer >= question.options.length) return question
  const order = stablePermutation(question.options.length, `${question.stem ?? ''}|${question.options.join('|')}`)
  // The reasons move with their options, and each reason is placed on the option it
  // describes. Two things were wrong before this: the reasons did not move at all,
  // so under a permuted list every reason described a different option; and the
  // model returns one reason per wrong option, three for four options, so a reason
  // could never be found by option position. The reasons are laid out against the
  // wrong options in the order they came, then permuted with them.
  const byOption = reasonsByOption(question.options, question.answer, question.whyWrong)
  const moved = order.map((index) => byOption[index])
  return {
    ...question,
    options: order.map((index) => question.options[index]),
    answer: order.indexOf(question.answer),
    whyWrong: moved,
  }
}

/**
 * One reason per option, in the option's own position.
 *
 * The prompt asks for a reason for each wrong answer, and the model usually sends
 * exactly that: three reasons for four options. Reading them by position put the
 * reason for "2.5 ms" under "0.5 ms", which is the kind of line a student trusts.
 * An empty string means there is no reason for that option - the correct one, or a
 * gap the model left.
 */
export function reasonsByOption(options: string[], answer: number, whyWrong?: string[]): string[] {
  const reasons = new Array<string>(options.length).fill('')
  const list = Array.isArray(whyWrong) ? whyWrong.filter((why) => String(why ?? '').trim()) : []
  if (!list.length) return reasons
  if (list.length === options.length) {
    // One per option, including the right one: positional.
    return list.map((why) => String(why ?? ''))
  }
  // One per wrong option, in the order the wrong options appear.
  let cursor = 0
  for (let index = 0; index < options.length; index += 1) {
    if (index === answer) continue
    reasons[index] = String(list[cursor] ?? '')
    cursor += 1
  }
  return reasons
}


/** Words a technique section uses; the function's floor uses the same list. */
export const TECHNIQUE_TEXT =
  /\b(technique|position of the patient|patient position|hand placement|place your hand|apply|press|hold|resist|resistance|grade [ivx1-5]|maneuver|procedure|steps?\b|repeat|instruction|exercise)/i

/** A pack is whole only when every part it was asked for is really in it. */
export function packIsWhole(study: SectionStudy | null | undefined, text: string, asked: StudyPart[]): boolean {
  if (!study) return false
  // Judged by the CURRENT rules every time it is read. A cached pack was judged by the
  // rules of the day it was written, so one that still carries a mind map in bare
  // English, or a spoken summary that greets him, came back as whole and was served
  // as-is. A cached pack is a candidate, not a verdict.
  const present = new Set(partsPresent(study, text, asked, true))
  return asked.every((part) => present.has(part))
}

/**
 * The floor a new pack is held to, and the flag that decides whether it also applies
 * to packs saved before it existed.
 *
 * Option 1 is what is shipped: a pack saved from tonight on is judged by the counts
 * a normal section carries, and every pack already saved keeps exactly the reading
 * it had. Option 2 - applying it to the old ones too - is built and off. Flipping
 * this one constant turns it on; nothing else has to change. It is off because it
 * would start flagging and refilling his own four lectures, and his content does not
 * change without his word.
 */
export const APPLY_STRICT_FLOOR_TO_SAVED_PACKS = false
/** Marks a pack written under the strict floor. Absent means it predates it. */
export const STRICT_FLOOR_VERSION = 2

export function partsPresent(
  study: SectionStudy | null | undefined,
  sourceText = '',
  asked: string[] = [],
  strict = false,
): StudyPart[] {
  if (!study) return []
  const present: StudyPart[] = []
  // The same numbers the function judges a part by, from the same text: half of what
  // the ask asks for. A 252-word section asks for 20 key points, 5 practical points
  // and 12 flashcards, so its floors are 10, 3 and 6. The old page floor was 3, 1
  // and 3, which is how a 7-point, 1-practical, 5-card answer was drawn as complete
  // while the function was calling it thin.
  const chars = sourceText.replace(/\s/g, '').length
  // The same rule the function's validator uses: a short section cannot carry the
  // counts of a long one, so its minimum halves. Without this the page called a
  // pack thin that the function had just accepted - the two floors judged the same
  // answer by different numbers, and the reader saw a repair offered for a section
  // the engine considered done.
  const shortSection = chars < 2500
  const per = (perChars: number, floor: number, ceiling: number) =>
    Math.max(
      shortSection ? Math.max(1, Math.round(floor / 2)) : floor,
      Math.min(ceiling, Math.round(chars / perChars)),
    )
  const half = (count: number) => Math.max(1, Math.round(count / 2))
  const pointsFloor = strict ? half(per(70, 6, 20)) : 3
  const practicalFloor = strict ? Math.max(2, half(per(300, 2, 6))) : 1
  const cardsFloor = strict ? Math.max(3, half(per(120, 5, 15))) : 3
  const questionsFloor = strict ? Math.max(2, half(per(140, 4, 12))) : 2
  const examFloor = strict ? Math.max(2, half(per(200, 3, 10))) : 2
  // 150, the same number the function's floor uses. At 200 a summary the model
  // answered and the function accepted was still counted as missing here.
  if ((study.summary ?? '').trim().length >= 150) present.push('summary')
  if ((study.keyPoints ?? []).filter((item) => String(item ?? '').trim().length > 20).length >= pointsFloor) present.push('points')
  // A section that is not a technique answers the practical part with an empty
  // list, and the prompt asks it to. Counting that as a missing part kept "العملي
  // ناقص" on a pack that was complete and kept it in the estimate as work to do.
  // The chip shows the count, so an empty one reads as "العملي0", not as a hole.
  // An empty practical is an answer only when it was asked for and the section is
  // not a technique. Both halves matter: a technique section that answers nothing
  // is a hole, and a pack that never asked for the part at all is not a pack with
  // an empty practical, it is a pack without one - that one read العملي0 on a
  // summary-and-points run, which says success for a part nothing produced.
  // An empty part is not delivered, whatever the section is. The old rule read the
  // section's words to decide whether an empty practical was honest, and a real
  // measurement page was classified as "not a technique": العملي 0, recorded as
  // delivered, with nothing offering to fill it. A part with nothing in it is
  // work still to do, and the pack says so.
  const practicalItems = Array.isArray(study.practical) ? study.practical.filter((item) => String(item ?? '').trim().length > 3) : []
  // One item is an answer only when it says the section has no procedure, which is
  // what the ask tells the model to write.
  if (
    practicalItems.length >= practicalFloor ||
    (practicalItems.length > 0 && /لا\s+(?:توجد|يوجد)|مفيش|not applicable/i.test(practicalItems.join(' ')))
  ) {
    present.push('practical')
  }
  if (
    (study.questions ?? []).filter(
      (item) => String(item?.stem ?? '').trim().length > 10 && Array.isArray(item?.options) && item.options.length >= 3,
    ).length >= questionsFloor
  )
    present.push('questions')
  if ((study.examPrediction ?? []).filter((item) => String(item ?? '').trim().length > 10).length >= examFloor) present.push('exam')
  if (
    (study.tables ?? []).filter((table) => (table?.columns ?? []).length >= 2 && (table?.rows ?? []).length >= 2).length >= 1
  )
    present.push('tables')
  if (
    (study.flashcards ?? []).filter((card) => String(card?.front ?? '').trim().length > 3 && String(card?.back ?? '').trim().length > 3)
      .length >= cardsFloor
  )
    present.push('cards')
  // One node is not a mind map: a map needs a centre and at least two branches.
  if ((study.mindMap ?? []).filter((node) => String(node?.label ?? '').trim() && (node?.children ?? []).length >= 2).length >= 3)
    present.push('map')
  if ((study.spokenSummary ?? '').trim().length >= 120) present.push('spoken')
  return present
}

/**
 * Did every slice of the section answer this part?
 *
 * The delivered list used to be a union across slices, so a part answered by one
 * slice of three was recorded as the section's part: a pack showed "بطاقات ✓" over
 * flashcards built from a third of the section, and the row counted them as done.
 * A part belongs to the section only when every slice produced it. One slice is
 * the normal case and answers trivially.
 */
export function deliveredInEverySlice(byChunk: Map<number, Set<string>>, slices: number[], part: string): boolean {
  if (slices.length <= 1) return true
  return slices.every((index) => byChunk.get(index)?.has(part) === true)
}

export function estimateWork(section: PdfSection, parts: StudyPart[] = ALL_STUDY_PARTS): { chunks: number; groups: number; tasks: number } {
  const chunks = Math.max(1, chunkSectionText(section.text).length)
  const wanted = parts.length ? parts : ALL_STUDY_PARTS
  // One request per weight class per chunk, which is what the run actually sends.
  const groups = Math.max(
    1,
    (wanted.some((part) => FAST_PARTS.includes(part)) ? 1 : 0) + wanted.filter((part) => HEAVY_PARTS.includes(part)).length,
  )
  return { chunks, groups, tasks: chunks * groups }
}

export function mergeStudies(section: PdfSection, parts: SectionStudy[]): SectionStudy {
  const usable = parts.filter(Boolean)
  if (!usable.length) throw new Error(`The model returned nothing for ${section.title}`)
  const cap = <T,>(items: T[], limit: number) => items.slice(0, limit)
  const mindMap: MindMapNode[] = []
  for (const part of usable) {
    for (const node of part.mindMap) {
      const existing = mindMap.find((item) => item.label === node.label)
      if (existing) existing.children = Array.from(new Set([...existing.children, ...node.children])).slice(0, 12)
      else mindMap.push({ label: node.label, children: [...node.children] })
    }
  }
  return {
    summary: usable
      .map((part) => part.summary)
      .filter(Boolean)
      .join('\n\n'),
    keyPoints: cap(Array.from(new Set(usable.flatMap((part) => part.keyPoints))), 24),
    practical: cap(Array.from(new Set(usable.flatMap((part) => part.practical))), 30),
    questions: cap(usable.flatMap((part) => part.questions), 12),
    examPrediction: cap(Array.from(new Set(usable.flatMap((part) => part.examPrediction))), 15),
    tables: cap(usable.flatMap((part) => part.tables), 6),
    // Two halves of the same part are merged here, so the same card can arrive
    // twice. The front is what a card is; a second copy of it is not a new card.
    flashcards: cap(
      usable
        .flatMap((part) => part.flashcards)
        .filter((card, index, all) => all.findIndex((other) => other.front.trim() === card.front.trim()) === index),
      40,
    ),
    mindMap: cap(mindMap, 12),
    spokenSummary: usable
      .map((part) => part.spokenSummary)
      .filter(Boolean)
      .join(' '),
  }
}

/**
 * A repair replaces the parts it asked for and leaves every other part exactly as
 * it was.
 *
 * Merging lists is right inside one run: two chunks of one section are two halves
 * of one answer, and their lists belong together. It is wrong across runs. A run
 * that refilled العملي alone unioned its key points with the stored ones, and a
 * section that held fourteen points came back with twenty-four. A repair is not a
 * merge; it is a replacement of the part that was missing, and everything else is
 * left untouched - including when the fresh answer for that part comes back empty,
 * which is a failed ask and not a reason to delete what is already there.
 */
export function mergeRepair(prior: SectionStudy, fresh: SectionStudy, parts: StudyPart[]): SectionStudy {
  const asked = new Set<StudyPart>(parts)
  const holds = new Set<StudyPart>(partsPresent(fresh, '', parts))
  const next: SectionStudy = { ...prior }
  if (asked.has('summary') && holds.has('summary')) next.summary = fresh.summary
  if (asked.has('points') && holds.has('points')) next.keyPoints = fresh.keyPoints
  if (asked.has('practical') && holds.has('practical')) next.practical = fresh.practical
  if (asked.has('questions') && holds.has('questions')) next.questions = fresh.questions
  if (asked.has('exam') && holds.has('exam')) next.examPrediction = fresh.examPrediction
  if (asked.has('tables') && holds.has('tables')) next.tables = fresh.tables
  if (asked.has('cards') && holds.has('cards')) next.flashcards = fresh.flashcards
  if (asked.has('map') && holds.has('map')) next.mindMap = fresh.mindMap
  if (asked.has('spoken') && holds.has('spoken')) next.spokenSummary = fresh.spokenSummary
  return next
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

/**
 * The answer index, or null when it cannot be read exactly. Accepts a zero-based
 * integer or a letter (a-d, with an optional bracket or full stop), because a
 * model asked for an index sometimes answers with the option letter. Anything
 * else - a missing field, a word, an index past the last option - is null.
 */
export function readAnswerIndex(value: unknown, optionCount: number): number | null {
  let index: number | null = null
  if (typeof value === 'number' && Number.isInteger(value)) index = value
  else if (typeof value === 'string') {
    const text = value.trim().toLowerCase()
    if (/^[a-d]$/.test(text)) index = text.charCodeAt(0) - 97
    else if (/^[a-d][).:]$/.test(text)) index = text.charCodeAt(0) - 97
    else if (/^\d+$/.test(text)) index = Number(text)
  }
  if (index === null || !Number.isFinite(index)) return null
  if (index < 0 || index >= optionCount) return null
  return index
}

function asStringArray(value: unknown, limit = 40): string[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => asString(item)).filter(Boolean).slice(0, limit)
}

/** Tolerant reader for the model's JSON: fences, prose around it, missing keys. */
export function parseStudyJson(raw: string): SectionStudy {
  const withoutFence = raw.replace(/```(?:json)?/gi, '').trim()
  const start = withoutFence.indexOf('{')
  const end = withoutFence.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('The model did not return JSON')
  let parsed: unknown
  try {
    parsed = JSON.parse(withoutFence.slice(start, end + 1))
  } catch {
    throw new Error('The model returned JSON that could not be read')
  }
  const root = (parsed ?? {}) as Record<string, unknown>

  // A wrong answer key teaches the wrong thing on his own exam material, so an
  // answer that cannot be read exactly is a dropped question, never option A.
  const questions: StudyQuestion[] = []
  let droppedQuestions = 0
  if (Array.isArray(root.questions)) {
    for (const item of root.questions) {
      const q = (item ?? {}) as Record<string, unknown>
      const options = asStringArray(q.options, 6)
      const whyRight = asString(q.whyRight)
      const whyWrong = asStringArray(q.whyWrong, 6)
      const stem = asString(q.stem)
      const answer = readAnswerIndex(q.answer, options.length)
      const complete =
        stem.length > 0 &&
        options.length === 4 &&
        options.every((option) => option.trim().length > 0) &&
        answer !== null &&
        whyRight.length > 0 &&
        whyWrong.length === options.length - 1
      if (!complete) {
        droppedQuestions += 1
        continue
      }
      questions.push({ stem, options, answer: answer as number, whyRight, whyWrong })
    }
  }

  const tables: ComparisonTable[] = Array.isArray(root.tables)
    ? root.tables
        .map((item) => {
          const t = (item ?? {}) as Record<string, unknown>
          const columns = asStringArray(t.columns, 8)
          const rows = Array.isArray(t.rows)
            ? t.rows.map((row) => asStringArray(row, 8)).filter((row) => row.length > 0)
            : []
          return { title: asString(t.title), columns, rows }
        })
        .filter((t) => t.title && t.columns.length > 0)
    : []

  const flashcards: Flashcard[] = Array.isArray(root.flashcards)
    ? root.flashcards
        .map((item) => {
          const c = (item ?? {}) as Record<string, unknown>
          return { front: asString(c.front), back: asString(c.back) }
        })
        .filter((c) => c.front && c.back)
    : []

  const mindMap: MindMapNode[] = Array.isArray(root.mindMap)
    ? root.mindMap
        .map((item) => {
          const n = (item ?? {}) as Record<string, unknown>
          return { label: asString(n.label), children: asStringArray(n.children, 12) }
        })
        .filter((n) => n.label)
    : []

  const study: SectionStudy = {
    summary: asString(root.summary),
    keyPoints: asStringArray(root.keyPoints, 20),
    practical: asStringArray(root.practical, 30),
    questions,
    examPrediction: asStringArray(root.examPrediction, 15),
    tables,
    flashcards,
    mindMap,
    spokenSummary: asString(root.spokenSummary),
  }
  Object.defineProperty(study, 'droppedQuestions', { value: droppedQuestions, enumerable: false })
  return study
}

/**
 * The write-time check for a pair the answer turned round.
 *
 * The Landau reflex came back with the flexed position as the positive response and
 * 3-12 months hung on the negative one: fluent Arabic, the source read backwards.
 * The prompt now demands the pair be copied before it is explained, but a rule in a
 * prompt is a request, not a guarantee, so the answer is checked against the source
 * before it is written into the pack.
 *
 * How it decides, with no model and no guessing: the source's own positive sentence
 * and negative sentence are the two sides, and their Latin terms and numbers are
 * what belongs to each. The answer's own two halves are read the same way. A half
 * that carries the other side's terms, or a range the source hangs on no side at
 * all, is a part that is not written: it comes back as missing and the page asks
 * for it again, which is the one verdict that cannot teach him the inversion.
 */
const PAIR_STOPWORDS = new Set([
  'the','and','of','in','with','a','an','to','is','are','be','or','at','on','for','by','from','that','this','which','as','it',
  'its','their','not','no','both','also','may','can','will','has','have','when','while','into','than','then','there','these',
  'those','was','were','one','two','response','responses','positive','negative','reflex','normal','abnormal','age','months',
])

function sideTokens(text: string): Set<string> {
  const out = new Set<string>()
  for (const raw of text.toLowerCase().match(/[a-z][a-z-]{2,}|\d+(?:[.,]\d+)?/g) ?? []) {
    const token = raw.replace(/^-+|-+$/g, '')
    if (!token) continue
    if (/^\d/.test(token)) out.add(token)
    else if (!PAIR_STOPWORDS.has(token)) out.add(token)
  }
  return out
}

function sourcePairSides(text: string): { pos: Set<string>; neg: Set<string> } {
  const pos = new Set<string>()
  const neg = new Set<string>()
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    const isPos = /\bpositive\b/i.test(sentence)
    const isNeg = /\bnegative\b/i.test(sentence)
    if (isPos === isNeg) continue
    for (const token of sideTokens(sentence)) (isPos ? pos : neg).add(token)
  }
  return { pos, neg }
}

/**
 * The clauses of a line, each with the side it names and the tokens it gives that
 * side. Judged clause by clause, because one line can carry the positive response,
 * the negative response and a neutral age in three separate sentences, and reading
 * the whole line as one side is what made the corrected summary look swapped.
 */
function clauseSides(line: string): Array<{ side: 'pos' | 'neg'; tokens: Set<string>; text: string }> {
  const out: Array<{ side: 'pos' | 'neg'; tokens: Set<string>; text: string }> = []
  for (const raw of line.split(/[.؟?!؛\n]+/)) {
    const clause = raw.trim()
    if (clause.length < 4) continue
    const posMatch = /(إيجابي|موجب|positive)/i.exec(clause)
    const negMatch = /(سلبي|سالب|negative)/i.exec(clause)
    if (posMatch && negMatch) {
      const first = posMatch.index <= negMatch.index ? 'pos' : 'neg'
      const firstAt = first === 'pos' ? posMatch.index + posMatch[0].length : negMatch.index + negMatch[0].length
      const secondAt = first === 'pos' ? negMatch.index : posMatch.index
      const second = first === 'pos' ? 'neg' : 'pos'
      out.push({ side: first, tokens: sideTokens(clause.slice(firstAt, Math.max(firstAt, secondAt))), text: clause.slice(firstAt, Math.max(firstAt, secondAt)) })
      out.push({ side: second, tokens: sideTokens(clause.slice(secondAt)), text: clause.slice(secondAt) })
      continue
    }
    if (posMatch) out.push({ side: 'pos', tokens: sideTokens(clause.slice(posMatch.index + posMatch[0].length)), text: clause.slice(posMatch.index + posMatch[0].length) })
    else if (negMatch) out.push({ side: 'neg', tokens: sideTokens(clause.slice(negMatch.index + negMatch[0].length)), text: clause.slice(negMatch.index + negMatch[0].length) })
  }
  return out
}

export interface SwapFinding {
  part: StudyPart
  line: string
  reason: string
}

export function swapCheck(study: SectionStudy | null | undefined, sourceText: string): SwapFinding[] {
  if (!study || !sourceText) return []
  const source = sourcePairSides(sourceText)
  if (!source.pos.size || !source.neg.size) return []
  // A term the source puts on both sides decides nothing.
  const shared = new Set([...source.pos].filter((token) => source.neg.has(token)))
  const pos = new Set([...source.pos].filter((token) => !shared.has(token)))
  const neg = new Set([...source.neg].filter((token) => !shared.has(token)))
  const parts: Array<[StudyPart, unknown]> = [
    ['summary', study.summary],
    ['points', study.keyPoints],
    ['practical', study.practical],
    ['questions', study.examPrediction],
    ['cards', study.flashcards],
    ['map', study.mindMap],
    ['spoken', study.spokenSummary],
  ]
  const findings: SwapFinding[] = []
  const range = /(\d+)\s*(?:إلى|to|[-–])\s*(\d+)/
  for (const [part, value] of parts) {
    const lines: string[] = []
    pairLinesOf(value, lines)
    for (const line of lines) {
      for (const clause of clauseSides(line)) {
        const against = clause.side === 'pos' ? pos : neg
        const other = clause.side === 'pos' ? neg : pos
        const onOther = [...clause.tokens].filter((token) => other.has(token) && !/^\d/.test(token)).length
        const onOwn = [...clause.tokens].filter((token) => against.has(token) && !/^\d/.test(token)).length
        // A range the source never gives this side: the Landau age sat on the
        // negative response while the source gave it to the reflex itself.
        const match = range.exec(clause.text)
        const numbers = match ? [match[1], match[2]] : []
        // Only when the source gives that range to the other side: an age the source
        // states on its own line belongs to neither side, and rejecting that would
        // throw away correct summaries.
        const rangeUnsupported = numbers.length > 0 && numbers.some((n) => other.has(n)) && !numbers.some((n) => against.has(n))
        const reason =
          onOther > 0 && onOwn === 0
            ? clause.side === 'pos'
              ? 'the positive side carries what the source gives the negative'
              : 'the negative side carries what the source gives the positive'
            : rangeUnsupported
              ? `a range is attached to the ${clause.side === 'pos' ? 'positive' : 'negative'} side, which the source does not give it`
              : ''
        if (reason && !findings.some((entry) => entry.part === part && entry.line === line)) {
          findings.push({ part, line, reason })
        }
      }
    }
  }
  return findings
}

/** A part the pair check refused: emptied so it reads as missing, never as delivered. */
function dropPart(study: SectionStudy, part: StudyPart): void {
  const field: Record<StudyPart, keyof SectionStudy> = {
    summary: 'summary',
    points: 'keyPoints',
    practical: 'practical',
    questions: 'questions',
    exam: 'examPrediction',
    tables: 'tables',
    cards: 'flashcards',
    map: 'mindMap',
    spoken: 'spokenSummary',
  }
  const list: StudyPart[] = ['points', 'practical', 'questions', 'exam', 'tables', 'cards', 'map']
  const target = study as unknown as Record<string, unknown>
  target[field[part]] = list.includes(part) ? [] : ''
}

/** The function's issue labels, mapped back to the part they name. */
const PART_LABEL_TO_PART: Record<StudyPart, string> = {
  summary: 'summary',
  points: 'key points',
  practical: 'practical points',
  questions: 'questions',
  exam: 'exam predictions',
  tables: 'tables',
  cards: 'flashcards',
  map: 'mind map',
  spoken: 'spoken summary',
}

export type StudyPart = 'summary' | 'points' | 'practical' | 'questions' | 'exam' | 'tables' | 'cards' | 'map' | 'spoken'

export const ALL_STUDY_PARTS: StudyPart[] = ['summary', 'points', 'practical', 'questions', 'exam', 'tables', 'cards', 'map', 'spoken']

/** The short asks: a fast model answers these without rushing. */
export const FAST_PARTS: StudyPart[] = ['summary', 'points', 'exam', 'tables', 'questions']

/**
 * How long a heavy ask is given before the same ask is also sent down the fast
 * lane. Measured on his own packs: the heavy parts land in 4, 9 and 9 seconds and
 * the slow one at 44-47, so a hedge at 12 seconds leaves every normal ask alone
 * and turns the slow one into about 20 instead of 45.
 */
/** The long asks: these need a model that will write at length. */
export const HEAVY_PARTS: StudyPart[] = ['practical', 'cards', 'map', 'spoken']

/**
 * The parts that can be asked in two halves and merged back into one.
 *
 * A list of cards, points or branches is the same list whether it came back in
 * one answer or two; a summary or a spoken paragraph is not, so those are never
 * split. This is what a part falls back to when it has died twice at the 112-second
 * gateway ceiling: the ask gets smaller, not the ceiling.
 */
const PART_KEY: Record<StudyPart, keyof SectionStudy> = {
  summary: 'summary',
  points: 'keyPoints',
  practical: 'practical',
  questions: 'questions',
  exam: 'examPrediction',
  tables: 'tables',
  cards: 'flashcards',
  map: 'mindMap',
  spoken: 'spokenSummary',
}

/**
 * Keeps only the keys this ask was for.
 *
 * A model asked for the fast group will happily return a mindMap as well, and the
 * merge took it: a real pack showed eleven English mind-map nodes that no floor
 * ever saw, because the map had been asked for separately and that ask had been
 * rejected. An unasked part is not a part of the pack, and the only way to keep
 * the floors honest is to drop it here rather than sort it out later.
 */
export function pickAskedParts(study: SectionStudy, asked: StudyPart[]): SectionStudy {
  if (!asked.length) return study
  const keep = new Set(asked.map((part) => PART_KEY[part]))
  const out: SectionStudy = {
    summary: keep.has('summary') ? study.summary : '',
    keyPoints: keep.has('keyPoints') ? study.keyPoints : [],
    practical: keep.has('practical') ? study.practical : [],
    questions: keep.has('questions') ? study.questions : [],
    examPrediction: keep.has('examPrediction') ? study.examPrediction : [],
    tables: keep.has('tables') ? study.tables : [],
    flashcards: keep.has('flashcards') ? study.flashcards : [],
    mindMap: keep.has('mindMap') ? study.mindMap : [],
    spokenSummary: keep.has('spokenSummary') ? study.spokenSummary : '',
  }
  Object.defineProperty(out, 'droppedQuestions', {
    value: (study as unknown as { droppedQuestions?: number }).droppedQuestions ?? 0,
    enumerable: false,
  })
  return out
}

export const SPLITTABLE_PARTS: StudyPart[] = ['points', 'practical', 'questions', 'exam', 'tables', 'cards', 'map']

const PART_INSTRUCTION: Record<StudyPart, string> = {
  summary: 'summary',
  points: 'keyPoints',
  practical: 'practical',
  questions: 'questions',
  exam: 'examPrediction',
  tables: 'tables',
  cards: 'flashcards',
  map: 'mindMap',
  spoken: 'spokenSummary',
}


/** Bump when the prompt changes, so old answers are not reused. */
export const PROMPT_VERSION = 'v7'
/**
 * The pack cache lives in the same IndexedDB-backed store as the saved lectures
 * rather than in localStorage. localStorage fills at a few megabytes, and when it
 * does the old code swallowed the write and generated the section again on the
 * next visit, charging for the same work twice. These keys are deliberately not
 * synced: a cache is a copy of something that is already saved against a lecture.
 */
const CACHE_PREFIX = 'study.cache:'
const PARTIAL_PREFIX = 'study.partial:'
const CACHE_LIMIT = 60

interface CacheEntry {
  key: string
  study: SectionStudy
  at: number
}

/** The answers already paid for, kept per chunk so a timeout does not lose them. */
export interface PartialPack {
  key: string
  at: number
  tasks: number
  answers: Array<SectionStudy | null>
}

/**
 * The text a cache key is built from: lowercased, whitespace collapsed, page
 * numbers and repeated running headers dropped. Renaming the PDF, re-saving it
 * or exporting it again leaves this unchanged, so the same lecture never costs
 * a second model call.
 */
export function normaliseSectionText(text: string): string {
  const lines = text
    .toLowerCase()
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line && !/^\d{1,4}$/.test(line))
  const counts = new Map<string, number>()
  for (const line of lines) counts.set(line, (counts.get(line) ?? 0) + 1)
  return lines.filter((line) => (counts.get(line) ?? 0) < 3).join(' ')
}

async function hashText(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function sectionCacheKey(
  section: PdfSection,
  parts: StudyPart[],
  questionCount: number,
): Promise<string> {
  return hashText([PROMPT_VERSION, [...parts].sort().join(','), String(questionCount), normaliseSectionText(section.text)].join('|'))
}

export async function readCachedStudy(key: string): Promise<SectionStudy | null> {
  const entry = await getKV<CacheEntry | null>(`${CACHE_PREFIX}${key}`, null)
  return entry?.study ?? null
}

/**
 * Writes the finished pack. A failure here is reported, not swallowed: silently
 * failing to cache is what makes the same section cost a second time.
 */
async function writeCachedStudy(key: string, study: SectionStudy): Promise<boolean> {
  try {
    await setKV(`${CACHE_PREFIX}${key}`, { key, study, at: Date.now() } satisfies CacheEntry)
    return true
  } catch {
    return false
  }
}

export async function readPartialPack(key: string): Promise<PartialPack | null> {
  return getKV<PartialPack | null>(`${PARTIAL_PREFIX}${key}`, null)
}

async function writePartialPack(pack: PartialPack): Promise<void> {
  try {
    await setKV(`${PARTIAL_PREFIX}${pack.key}`, pack)
  } catch {
    /* a partial write failing costs a retry, never the run */
  }
}

async function clearPartialPack(key: string): Promise<void> {
  try {
    await setKV(`${PARTIAL_PREFIX}${key}`, null)
  } catch {
    /* ignore */
  }
}

export interface StudyProgress {
  part: number
  parts: number
  retrying?: boolean
  cached?: boolean
}

export async function studySection(
  section: PdfSection,
  lectureTitle: string,
  options: {
    questionCount?: number
    signal?: AbortSignal
    parts?: StudyPart[]
    onProgress?: (progress: StudyProgress) => void
    /** Fires after each part lands, with everything merged so far. */
    onPart?: (partial: SectionStudy) => void
  } = {},
): Promise<StudyResult> {
  const wanted = options.parts && options.parts.length ? options.parts : ALL_STUDY_PARTS
  const cacheKey = await sectionCacheKey(section, wanted, options.questionCount ?? 6)
  const cached = await readCachedStudy(cacheKey)
  // A cached pack that is missing a part is not a finished pack. It was saved by a
  // run that counted "every ask returned" as complete, so a section whose practical
  // came back empty sat in the cache as an answer, and every device that opened it
  // was shown the gap with a notice. Such an entry is read as what it is - work
  // with a hole in it - and the hole is filled on the next read.
  // Strict, so a cached part that fails a rule added since it was written is asked for
  // again rather than carried forward as done.
  const cachedPresent = cached ? partsPresent(cached, section.text, wanted, true) : []
  const cachedWhole = packIsWhole(cached, section.text, wanted)
  if (cached && cachedWhole) {
    options.onProgress?.({ part: 1, parts: 1, cached: true })
    return { sectionId: section.id, title: section.title, study: cached, usage: { model: 'cache' }, requests: 0 }
  }
  const seed = cached && !cachedWhole ? cached : null
  const seedParts = new Set(cachedPresent)
  // What is left to ask for: everything, or only what the cached pack lacks.
  const target = seed ? wanted.filter((part) => !seedParts.has(part)) : wanted
  if (!hasModel()) throw new Error('No model key saved on this device and no cloud proxy configured')
  // Names leave the device only if he turned this off. The list is local, the
  // replacement happens here, and the answer is restored before anything is
  // saved or drawn - so the pack he reads carries the real names, and the model
  // never saw them.
  const redactionOn = await readRedactionOn()
  const terms = redactionOn ? await readTerms() : []
  const redacted = terms.length ? redact(`${section.title}\n${section.text}`, terms) : { text: '', map: {} as RedactionMap }
  const safeSection: PdfSection = redacted.text
    ? { ...section, title: redact(section.title, terms).text, text: redacted.text }
    : section
  const redactionMap = redacted.map
  const unredact = <T,>(value: T): T => (Object.keys(redactionMap).length ? restoreDeep(value, redactionMap) : value)

  const chunks = chunkSectionText(section.text)
  // A pack is structured output, so it is generated in small groups of sections
  // rather than one long JSON object: a single big answer is what a slow model
  // spends minutes on and then cuts off mid-object, and a truncated pack is
  // worse than four small ones. mergeStudies joins the groups.
  // Three parts per request, not two. The nine parts are the fixed cost of every
  // chunk, so pairing them made a 46-section deck cost 460 requests; three at a
  // time cuts that by 40% and changes nothing else about the pack.
  // Parts are routed by weight, not batched by position. The light parts (summary,
  // points, exam predictions, tables, questions) are one short ask that the fast
  // free lane answers in seconds; the heavy parts (practical items, flashcards,
  // mind map, spoken summary) are the ones that come back empty when a fast model
  // is hurried, so they go to the lane that writes long answers.
  // The light parts travel together in one short ask. The heavy parts are asked
  // ONE PER REQUEST: asked together they are a four-part long answer, and the lane
  // that writes them takes 60-90 seconds a call, which put the whole request past
  // the client's ceiling and aborted it at 150 seconds with nothing saved.
  const fastGroup = target.filter((part) => FAST_PARTS.includes(part))
  const heavyGroups = target.filter((part) => HEAVY_PARTS.includes(part)).map((part) => [part])
  const routes: Array<{ group: StudyPart[]; route: 'fast' | 'heavy' }> = (
    [
      ...(fastGroup.length ? [{ group: fastGroup, route: 'fast' as const }] : []),
      ...heavyGroups.map((group) => ({ group, route: 'heavy' as const })),
    ] satisfies Array<{ group: StudyPart[]; route: 'fast' | 'heavy' }>
  )
  const tasks = chunks.flatMap((text, chunkIndex) =>
    routes.map((entry) => ({ text, chunkIndex, group: entry.group, route: entry.route })),
  )
  // Every answer is kept as it lands. A section that runs out of time keeps what
  // it already paid for, and the next attempt starts from there instead of
  // buying the same chunks again.
  const partial = await readPartialPack(cacheKey)
  const answers: SectionStudy[] = new Array(tasks.length).fill(null)
  if (partial && partial.tasks === tasks.length && Array.isArray(partial.answers)) {
    partial.answers.forEach((answer, index) => {
      if (answer && index < answers.length) answers[index] = answer
    })
  }
  const done = { count: answers.filter(Boolean).length }
  const cost = { requests: 0, dropped: 0 }
  let usage: AiUsage = { model: 'proxy' }
  // A pack is assembled from several asks and they do not all land on the same
  // lane: four parts went to gemini and one to groq on a real section, and the
  // line under the pack named a single model. The set is what the line reports.
  const usedModels: string[] = []
  // Structures a lane wrote in Arabic, collected across the parts so the pack can
  // say which words to fix instead of hiding them.
  const flaggedStructures: Array<{ term: string; expected: string }> = []
  // The parts the function accepted, per ask. The client used to judge this again
  // with its own floors and disagree: a table the function passed as "nothing to
  // compare" still showed as ناقص because the client wanted at least one.
  const deliveredParts = new Set<StudyPart>()
  // Which parts each slice of the section answered. A part belongs to the section
  // only when EVERY slice produced it: flashcards built from the first half of a
  // section are not the section's flashcards, and the pack used to record them as
  // delivered and draw them as done. With one slice this is the same set as before.
  const deliveredByChunk = new Map<number, Set<StudyPart>>()
  const noteChunk = (chunkIndex: number, parts: Array<string | StudyPart>) => {
    const set = deliveredByChunk.get(chunkIndex) ?? new Set<StudyPart>()
    for (const part of parts) set.add(part as StudyPart)
    deliveredByChunk.set(chunkIndex, set)
  }
  const openIssues: string[] = []
  const noteModel = (next: AiUsage | undefined) => {
    const label = [next?.provider, next?.model].filter(Boolean).join(' · ')
    if (label && !usedModels.includes(label)) usedModels.push(label)
  }
  const runTask = async (taskIndex: number) => {
    if (answers[taskIndex]) return
    const task = tasks[taskIndex]
    const part = { index: taskIndex + 1, count: tasks.length, text: task.text }
    const messages = [
      { role: 'system' as const, content: SYSTEM_PROMPT },
      {
        role: 'user' as const,
        content: buildUserPrompt(safeSection, lectureTitle, options.questionCount ?? 6, part, task.group),
      },
    ]
    let attempt = 0
    let split = false
    let splitCount = 2
    // The output cap is the ask, and the ask is what makes a request slow: the
    // same model answered a summary in 1,228 tokens and 19 seconds where a
    // 6,000-token multi-part answer took 143. Only the questions need the room.
    let budget = task.group.includes('questions') ? 6000 : 3000
    let prompt = messages[1].content
    // One request, one answer. Counted and parsed in one place so a retry can
    // change the size of the ask without changing anything else about it.
    //
    // One ask, one lane. This used to be hedged - the same ask started a second
    // time after HEDGE_MS and the loser aborted - and the log priced it: 66
    // "heavy lane (cancelled)" and 40 "aborted client-side" entries in a single day,
    // each one a request the provider had already begun answering. The hedge bought
    // a rescue for the odd slow part and paid for it with a third of the day's
    // allowance. The function's own ladder now walks lanes inside one request, which
    // is the rescue without the double spend.
    const askRaw = async (
      route: 'fast' | 'heavy',
      group: typeof task.group,
      tokens: number,
      asked: string,
      signal: AbortSignal | undefined,
    ) => {
      const reply = await aiChat(
        [{ role: 'system', content: messages[0].content }, { role: 'user', content: asked }],
        // A pack part asks for a large structured answer; marking it heavy is what
        // gives it the long provider cap on the function and the long deadline here.
        // `attempt` is the pass, so the proxy knows a retry can spend the clock on
        // the one lane that writes at length. Without it the slow rung and the fast
        // rung competed on every pass, and the slow one won by being first.
        {
          maxTokens: tokens,
          signal,
          heavy: true,
          parts: group,
          route,
          attempt: attempt + 1,
        },
      )
      const parsed = pickAskedParts(parseStudyJson(reply.text), group)
      return { reply, parsed }
    }
    // What the winner's answer did to the pack. Only ever called once per task, so
    // a lane that lost cannot report a delivered part or an issue of its own.
    const accept = (answer: { reply: Awaited<ReturnType<typeof aiChat>>; parsed: SectionStudy }) => {
      const { reply, parsed } = answer
      cost.requests += 1
      usage = reply.usage
      noteModel(reply.usage)
      for (const part of (reply.delivered ?? []) as StudyPart[]) deliveredParts.add(part)
      noteChunk(task.chunkIndex, reply.delivered ?? [])
      for (const issue of reply.issues ?? []) {
        if (!openIssues.includes(issue)) openIssues.push(issue)
      }
      for (const flag of reply.flagged ?? []) {
        if (!flaggedStructures.some((entry) => entry.term === flag.term)) flaggedStructures.push(flag)
      }
      cost.dropped += Number((parsed as unknown as { droppedQuestions?: number }).droppedQuestions ?? 0)
      return parsed
    }
    const askGroup = async (group: typeof task.group, tokens: number, asked: string): Promise<SectionStudy> => {
      const answer = await askRaw(task.route, group, tokens, asked, options.signal)
      return accept(answer)
    }
    /**
     * A heavy ask, on one lane.
     *
     * It used to be hedged: the same ask was started a second time on the fast lane
     * after a short wait, and whichever lost was aborted. The log says what that
     * cost - 66 "heavy lane (cancelled)" and 40 "aborted client-side" entries in one
     * day, every one of them a request the provider had already begun answering and
     * a slot of the day's allowance spent for nothing. Sixty percent of the day's
     * attempts produced nothing, and the hedge was a third of that. One ask, one
     * lane, and the ladder inside the function decides where it goes.
     */
    const askHeavy = async (group: typeof task.group, tokens: number, asked: string): Promise<SectionStudy> => {
      if (task.route !== 'heavy') return askGroup(group, tokens, asked)
      const answer = await askRaw('heavy', group, tokens, asked, options.signal)
      return accept(answer)
    }
    const settle = async (study: SectionStudy) => {
      answers[taskIndex] = unredact(study)
      done.count += 1
      await writePartialPack({ key: cacheKey, at: Date.now(), tasks: tasks.length, answers })
      options.onProgress?.({ part: done.count, parts: tasks.length })
      const soFar = answers.filter(Boolean)
      if (soFar.length) {
        try {
          options.onPart?.(mergeStudies(section, soFar))
        } catch {
          /* a partial pack is a bonus, never a reason to fail the run */
        }
      }
    }
    for (;;) {
      try {
        const parsed = await askHeavy(task.group, budget, prompt)
        await settle(parsed)
        break
      } catch (error) {
        attempt += 1
        // The failed call is still in the usage log, and it still spent quota, but
        // it is not a request the pack delivered: counting it made the pack read
        // "6 طلب" against an estimate of 5, and the extra one bought nothing. The
        // count under the pack is the work he got, the log is the work he paid for.
        const message = error instanceof Error ? error.message : 'failed'
        // "ran out of budget while reasoning" belongs here: the rung was wrong for
        // this ask, so the next one is asked the same thing, not a bigger thing.
        const truncated = /JSON|no text back|empty|cut off|budget while reasoning|did not answer in time/i.test(message)
        // Retrying the expensive failures is the one thing not to do: a 429 or a
        // rejected key spends quota and will answer the same way the second time.
        // The function's own 502 lists every rung it tried, and one of them is
        // often a 429 that the chain already recovered from. Reading that as
        // "permanent" is what stopped a stuck part from ever being split: the
        // message contained a 429 from a lane nobody was waiting on any more.
        const rungList = /^no model answered/i.test(message)
        const permanent =
          !rungList && /429|401|403|quota|rate.?limit|unauthori[sz]ed|invalid api key|too many requests/i.test(message)
        if (permanent || attempt >= 2 || options.signal?.aborted) {
          // A part that has died twice at the ceiling is too big for the ceiling,
          // not unlucky with lanes. The gateway cuts every request at about 112 s
          // and no lane can be asked to beat that, so the ask itself is halved:
          // two smaller asks over half the text each, merged back into one part.
          // Only the list-shaped parts split this way; a summary cut in half is
          // two half-summaries, which is not a summary.
          const splittable = task.group.every((one) => SPLITTABLE_PARTS.includes(one))
          if (splittable && !permanent && !options.signal?.aborted && task.text.length > 400 && splitCount < 4) {
            // Two slices first; a second failure at that grain goes to three, then
            // four. The ask gets finer, the target size never shrinks.
            splitCount = split ? Math.min(splitCount + 1, 4) : 2
            split = true
            options.onProgress?.({ part: done.count + 1, parts: tasks.length, retrying: true })
            // Half the OUTPUT, not half the source. The first version of this cut
            // the text in two, and the pack it produced said so out loud: "و
            // مجموعتين أخريين لم تُذكر تفاصيلهما في النص" - the model could not see
            // the rest of the list because it was not given it. Both asks now see
            // the whole part and each is asked to cover its own half of it, which
            // is the smaller ask without the smaller source.
            // Full size per slice, not a share of it. His rule is quality first and
            // nothing half-done: a split exists so each ask fits under the ceiling,
            // never so the pack comes back thinner. Each slice is asked for the full
            // count of every part, and the merge keeps the size. If two slices still
            // time out, the next attempt uses three rather than asking for less.
            const slices = splitCount
            const merged: SectionStudy[] = []
            for (let index = 0; index < slices; index += 1) {
              merged.push(
                await askGroup(
                  task.group,
                  budget,
                  buildSplitPrompt(safeSection, lectureTitle, options.questionCount ?? 6, task.text, index + 1, slices, task.group),
                ),
              )
            }
            await settle(mergeStudies(section, merged))
            break
          }
          // Arabic, because the sentence around it is Arabic: a failure line that read
      // "... وهو يكمّل من عند اللي وقف. (part 1 of 5)" put English inside a sentence he
      // reads in Arabic.
      const label = tasks.length > 1 ? ` (الجزء ${part.index} من ${part.count})` : ''
          throw new Error(`${message}${label}`)
        }
        // A cut or late answer is the size of the ask, not the model: the same
        // free rung that timed out at 150 s on a three-part chunk answers one part
        // in 11-25 s. So a retry asks the group one part at a time and merges the
        // answers, rather than repeating the ask that already failed.
        if (truncated && task.group.length > 1) {
          options.onProgress?.({ part: done.count + 1, parts: tasks.length, retrying: true })
          const singles: SectionStudy[] = []
          for (const one of task.group) {
            singles.push(await askGroup([one], budget, buildUserPrompt(safeSection, lectureTitle, options.questionCount ?? 6, part, [one])))
          }
          await settle(mergeStudies(section, singles))
          break
        }
        if (truncated) {
          // Asking for more room is what turned a cut answer into a 546 from the
          // function itself, so the retry asks for the same room and less prose.
          budget = /budget while reasoning/i.test(message) ? budget : Math.min(Math.round(budget * 1.5), 4500)
          prompt = `${messages[1].content}\n\nReturn only the JSON object. No commentary, no reasoning, keep every field short.`
        }
        options.onProgress?.({ part: done.count + 1, parts: tasks.length, retrying: true })
      }
    }
  }

  // Parts run together, not one after another: the wait is the model thinking,
  // so the section's wall time should be the slowest part rather than the sum.
  //
  // Three at a time, not ten, and the ceiling is set by three real limits:
  // the function gives one provider 90 seconds per attempt, so a call that runs
  // long holds its slot for a minute and a half; the project's own limiter allows
  // 30 requests a minute from the site's origin, and at 20-60 seconds a response
  // three in flight is roughly 3-9 a minute, well inside it; and the free NVIDIA
  // endpoint rate-limits per model, so a burst of ten is what would draw a 429
  // rather than the ten calls themselves. Three shortens a ten-part section from
  // five waves to four, and from eight waves to three when the chunks double it.
  // Measured, not chosen: five requests fired at the free endpoint at once came
  // back two answered, two 503 "content safety screening is temporarily
  // unavailable" and one 429. Three in flight did not draw a 429 in the same
  // test. More concurrency here buys fallbacks to the paid lane, which is the one
  // thing he asked us never to spend without telling him.
  const MAX_PARALLEL = 3
  let next = 0
  const workers = Array.from({ length: Math.min(MAX_PARALLEL, tasks.length) }, async () => {
    for (;;) {
      const index = next
      next += 1
      if (index >= tasks.length) return
      await runTask(index)
    }
  })
  // A failed task must not throw the run away. The parts that landed are already
  // paid for, so the run returns them flagged incomplete and the caller saves
  // them; the missing parts are asked for again on the next press, from the cache
  // that holds exactly the answers that did arrive.
  const failures: string[] = []
  const guarded = workers.map((worker) => worker.catch((error: unknown) => {
    failures.push(error instanceof Error ? error.message : String(error))
  }))
  await Promise.all(guarded)
  const landed = answers.filter((answer): answer is SectionStudy => Boolean(answer))
  if (!landed.length) {
    throw new Error(failures[0] ?? 'no part came back')
  }
  // The parts the cache already held are part of this pack, not discarded: the run
  // asked only for the hole, and the answer is the whole section.
  const study = mergeStudies(section, seed ? [seed, ...landed] : landed)
  // A pair the answer turned round is not written into the pack. The prompt asks
  // for the pair to be copied from the source; this is what happens when it was not.
  const swapped = swapCheck(study, section.text)
  const refused = new Set<StudyPart>()
  for (const finding of swapped) {
    if (refused.has(finding.part)) continue
    refused.add(finding.part)
    dropPart(study, finding.part)
    const label = PART_LABEL_TO_PART[finding.part]
    if (label && !openIssues.includes(label)) openIssues.push(label)
  }
  // One verdict per part, and it is the pack's own: a lane can call a part short
  // and a later lane can fill it, and the banner then named parts the reader was
  // looking at on the same screen - "أجزاء رجعت ناقصة" over a pack that held them
  // all. An issue survives only if the merged pack really lacks that part.
  const askedAll = Array.from(new Set([...wanted, ...tasks.flatMap((task) => task.group)]))
  // A slice that was restored from a partial pack has no reply to read, so its
  // parts are judged from the answer that was kept.
  tasks.forEach((task, index) => {
    const kept = answers[index]
    if (kept) noteChunk(task.chunkIndex, partsPresent(kept, task.text, task.group))
  })
  const sliceIndexes = Array.from(new Set(tasks.map((task) => task.chunkIndex)))
  const presentNow = new Set(
    partsPresent(study, section.text, askedAll).filter((part) => deliveredInEverySlice(deliveredByChunk, sliceIndexes, part)),
  )
  const issues = openIssuesFor(study, openIssues, section.text, askedAll)
  // Complete means every part the caller asked for is really in the pack - not
  // that every request came back. A request that returns an empty practical is an
  // answer, and treating it as a finished pack is what put the gap in the cache.
  const complete = landed.length === tasks.length && packIsWhole(study, section.text, wanted)
  // Only a complete pack is worth caching as an answer: caching a partial one
  // makes the next press a cache hit that returns the same holes for free.
  const cacheWritten = complete ? await writeCachedStudy(cacheKey, study) : false
  if (complete) await clearPartialPack(cacheKey)
  return {
    sectionId: section.id,
    title: section.title,
    study,
    usage,
    models: usedModels,
    flagged: flaggedStructures,
    issues,
    delivered: [...presentNow],
    requests: cost.requests,
    droppedQuestions: cost.dropped,
    cached: cacheWritten,
    incomplete: complete ? undefined : failures.join(' · '),
  }
}

const EXPLAIN_PROMPT = `You explain one line of a physical therapy lecture to a 5th-year PT student.
Answer in Modern Standard Arabic (فصحى), with every medical term left in English exactly as it appears. Never Egyptian dialect.
Explain what the line means, why it matters clinically, and how it is usually asked in an exam.
Six lines maximum. No preamble, no markdown, no lists.`

const ASK_LECTURE_PROMPT = `You answer a 5th-year physical therapy student's question about his own lecture.
Answer in Modern Standard Arabic (فصحى), with every medical term left in English exactly as it appears. Never Egyptian dialect.
Use the lecture text as the only source of fact. If the lecture does not answer the question, say so in one line and then answer from standard clinical knowledge, clearly marked as outside the lecture.
Answer the question directly first, then the reasoning. Eight lines maximum. No preamble, no markdown, no lists.`

/**
 * A question about one of his own lectures, answered from that lecture's own words.
 *
 * The lecture is the grounding, not decoration: this is the question he would ask in
 * the hall, and the answer has to agree with what the lecturer said. Same redaction
 * path as everything else, because a lecture carries the lecturer's name too.
 */
export async function askLecture(question: string, lectureText: string): Promise<string> {
  if (!hasModel()) throw new Error('No model key saved on this device and no cloud proxy configured')
  const redactionOn = await readRedactionOn()
  const terms = redactionOn ? await readTerms() : []
  const safeQuestion = terms.length ? redact(question, terms) : { text: question, map: {} as RedactionMap }
  const safeContext = terms.length ? redact(lectureText.slice(0, 12000), terms) : { text: lectureText.slice(0, 12000), map: {} as RedactionMap }
  const map = { ...safeContext.map, ...safeQuestion.map }
  const reply = await aiChat(
    [
      { role: 'system', content: ASK_LECTURE_PROMPT },
      { role: 'user', content: `The lecture (the only source of fact):\n${safeContext.text}\n\nHis question:\n${safeQuestion.text}` },
    ],
    { maxTokens: 800, temperature: 0.3 },
  )
  return Object.keys(map).length ? restoreDeep(reply.text.trim(), map) : reply.text.trim()
}

/** Instant explanation of a single line or slide fragment, with the section as context. */
export async function explainLine(line: string, context: string): Promise<string> {
  if (!hasModel()) throw new Error('No model key saved on this device and no cloud proxy configured')
  // A single line can carry the lecturer's name just as a whole page can, so this
  // path goes through the same list before the request leaves.
  const redactionOn = await readRedactionOn()
  const terms = redactionOn ? await readTerms() : []
  const safeLine = terms.length ? redact(line, terms) : { text: line, map: {} as RedactionMap }
  const safeContext = terms.length ? redact(context.slice(0, 4000), terms) : { text: context.slice(0, 4000), map: {} as RedactionMap }
  const map = { ...safeContext.map, ...safeLine.map }
  const reply = await aiChat(
    [
      { role: 'system', content: EXPLAIN_PROMPT },
      { role: 'user', content: `Section context (use only for grounding):\n${safeContext.text}\n\nLine to explain:\n${safeLine.text}` },
    ],
    { maxTokens: 600, temperature: 0.3 },
  )
  return Object.keys(map).length ? restoreDeep(reply.text.trim(), map) : reply.text.trim()
}
