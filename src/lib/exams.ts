import { getKV, setKV } from './storage'
import { displayTitle, listLectures, type SavedLecture } from './lectures'
import { sectionHeading } from './pdf'

/**
 * امتحانات قديمة: a past exam read against his own lectures.
 *
 * The question this answers is the one he asks the night before a paper: which
 * parts of the lecture does the examiner keep coming back to. So each question is
 * matched to the section of his own lecture it turns on, and the match carries the
 * line that decides it - a section name alone is a guess dressed as an answer.
 *
 * The matching is deliberately plain and local: the shared medical terms and the
 * numbers. That keeps it free, offline, and explainable ("these three terms, this
 * line"), and it makes the honest answer possible - a question that shares nothing
 * with his lectures says so instead of being pushed into the nearest section.
 */

export interface ExamQuestion {
  /** The number it carries in the paper, as printed. */
  n: string
  text: string
}

export interface ExamMatch {
  /** Strong when two distinctive terms agree, weak when one rare term carries it. */
  confidence: 'strong' | 'weak'
  lectureId: string
  lectureTitle: string
  sectionId: string
  sectionTitle: string
  /** The line of his lecture the question turns on. */
  why: string
  /** The terms the match is built on, so he can check it himself. */
  shared: string[]
}

export interface ExamResult {
  question: ExamQuestion
  match: ExamMatch | null
}

export interface SavedExam {
  id: string
  name: string
  at: number
  /** The paper's questions, hashed: the same paper uploaded twice is one exam. */
  fingerprint?: string
  pages: number
  /** True when the pages had to be read as images. */
  scanned: boolean
  questions: ExamQuestion[]
  results: ExamResult[]
}

const KEY = 'exams.v1'

/** Words that carry no subject and would match every section equally. */
const EMPTY = new Set([
  'with', 'that', 'this', 'from', 'which', 'what', 'when', 'where', 'their', 'there', 'these', 'those',
  'patient', 'patients', 'following', 'most', 'least', 'best', 'true', 'false', 'except', 'about',
  'into', 'than', 'then', 'they', 'have', 'has', 'been', 'will', 'would', 'should', 'could', 'your',
  'which', 'while', 'because', 'after', 'before', 'during', 'between', 'within', 'under', 'over',
  'answer', 'question', 'correct', 'incorrect', 'statement', 'statements', 'option', 'options',
  'explanation', 'explain', 'explains', 'resulting', 'result', 'results', 'without', 'with', 'within',
  'according', 'presents', 'present', 'presented', 'described', 'describe', 'including', 'include',
  'includes', 'mainly', 'primarily', 'primary', 'often', 'usually', 'always', 'never', 'sometimes',
  'because', 'since', 'therefore', 'however', 'although', 'while', 'during', 'after', 'before',
  'following', 'given', 'gives', 'given', 'shows', 'show', 'shown', 'known', 'called', 'termed',
  'course', 'content', 'chapter', 'section', 'figure', 'table', 'page', 'note', 'notes', 'example',
  'examples', 'case', 'cases', 'type', 'types', 'form', 'forms', 'part', 'parts', 'side', 'sides',
  'level', 'levels', 'value', 'values', 'amount', 'amounts', 'number', 'numbers', 'result', 'effect',
  'effects', 'cause', 'causes', 'caused', 'used', 'using', 'use', 'uses', 'make', 'makes', 'made',
  'take', 'takes', 'taken', 'give', 'gives', 'get', 'gets', 'may', 'might', 'must', 'can', 'could',
  'also', 'more', 'most', 'much', 'many', 'some', 'any', 'all', 'both', 'each', 'every', 'other',
  'another', 'same', 'different', 'such', 'only', 'even', 'still', 'just', 'very', 'well', 'good',
  'best', 'worse', 'worst', 'better', 'common', 'commonly', 'rare', 'rarely', 'usual', 'usual',
  'initially', 'finally', 'later', 'early', 'late', 'size', 'large', 'small', 'larger', 'smaller',
  'high', 'low', 'higher', 'lower', 'first', 'second', 'third', 'next', 'last', 'new', 'old', 'once',
  'twice', 'again', 'else', 'aspect', 'manner', 'way', 'ways', 'kind', 'sort', 'term', 'terms',
  'يكون', 'تكون', 'يتم', 'يوجد', 'حالة', 'حالات', 'شكل', 'مثال', 'أمثلة', 'قيمة', 'قيم', 'عدد',
  'أرقام', 'نوع', 'أنواع', 'جزء', 'أجزاء', 'جانب', 'مستوى', 'نتيجة', 'سبب', 'أسباب', 'تأثير',

  'سبب', 'التالي', 'الآتي', 'أي', 'اى', 'ما', 'هو', 'هي', 'في', 'من', 'على', 'عن', 'إلى', 'الى',
  'الذي', 'التي', 'هذا', 'هذه', 'ذلك', 'تكون', 'يكون', 'أفضل', 'أكثر', 'أقل', 'جميع', 'كل', 'غير',
])

/**
 * Medical words that appear in every section of every lecture.
 *
 * They are the reason a question about an axillary nerve lesion landed under an
 * H-reflex section: three shared words, none of them evidence. They are weighted
 * near zero wherever they appear, so a match has to rest on a term that actually
 * belongs to one part of the material.
 */
const GENERIC = new Set([
  'muscle', 'muscles', 'nerve', 'nerves', 'lesion', 'lesions', 'joint', 'joints', 'pain', 'test', 'tests',
  'treatment', 'patient', 'patients', 'clinical', 'sign', 'signs', 'syndrome', 'disease', 'injury',
  'therapy', 'exercise', 'exercises', 'range', 'motion', 'movement', 'strength', 'weakness', 'normal',
  'increase', 'decrease', 'increased', 'decreased', 'following', 'which', 'these', 'there', 'their',
  'عضلة', 'عضلات', 'عصب', 'أعصاب', 'مفصل', 'ألم', 'اختبار', 'علاج', 'مريض', 'حركة', 'قوة', 'ضعف',
])

/** The terms a question and a lecture can share: Latin words, Arabic words, numbers. */
export function termsOf(text: string): string[] {
  const latin = (text.match(/[A-Za-z][A-Za-z0-9-]{3,}/g) ?? []).map((word) => word.toLowerCase())
  const arabic = (text.match(/[\u0621-\u064A]{4,}/g) ?? []).map((word) => word)
  const numbers = (text.match(/\d+(?:[.,]\d+)?\s?(?:ms|mm|cm|kg|mg|ml|%|°|hz|nm|sec|min)?/gi) ?? []).map((value) =>
    value.replace(/\s+/g, '').toLowerCase(),
  )
  return [...new Set([...latin, ...arabic, ...numbers])].filter((term) => term.length >= 3 && !EMPTY.has(term))
}

/**
 * The questions of a paper, in the order they are printed.
 *
 * A paper numbers its questions and a scanner does not respect the layout, so the
 * rule is: a line that starts a number, then the text that follows it until the
 * next number. A numbered line with no words after it is a page artefact, not a
 * question, and is dropped.
 */
/**
 * The question itself, without its answer options.
 *
 * A paper prints four options under each stem, and the options carry words the
 * question is not about: "how much pain is acceptable" pulled in "maximal" and
 * "intensity" from an option and landed in a section about stimulus intensity. The
 * stem is what the examiner is asking, so the stem is what is matched.
 */
export function stemOnly(text: string): string {
  const markers = [...text.matchAll(/\s\(?[A-Da-d][).]\s/g)]
  // One "(B)" can be prose; a list of them is an option set.
  if (markers.length >= 2) {
    const cut = markers[0].index ?? -1
    if (cut >= 12) return text.slice(0, cut).trim()
  }
  return text.trim()
}

export function splitQuestions(text: string): ExamQuestion[] {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim())
  const out: ExamQuestion[] = []
  let current: ExamQuestion | null = null
  for (const line of lines) {
    if (!line) continue
    const numbered = /^(\d{1,3})\s*[.)\-–:]\s*(.*)$/.exec(line)
    const bare = /^(\d{1,3})\s+(.{8,})$/.exec(line)
    const hit = numbered ?? bare
    if (hit) {
      if (current && current.text.trim().length >= 12) out.push(current)
      current = { n: hit[1], text: (hit[2] ?? '').trim() }
      continue
    }
    if (current) current.text = `${current.text} ${line}`.trim()
  }
  if (current && current.text.trim().length >= 12) out.push(current)
  return out
    .map((question) => ({ ...question, text: stemOnly(question.text) }))
    .filter((question) => question.text.split(' ').length >= 4)
}

interface IndexedSection {
  lectureId: string
  lectureTitle: string
  sectionId: string
  sectionTitle: string
  lines: Array<{ text: string; terms: Set<string> }>
  terms: Set<string>
}

export function indexLectures(lectures: SavedLecture[]): IndexedSection[] {
  const out: IndexedSection[] = []
  // The same deck uploaded twice is one section, not two: duplicate texts used to tie
  // with each other on every term, and the rule that a match has to win clearly then
  // rejected every question on that material.
  const seen = new Set<string>()
  // The same deck uploaded a dozen times is one lecture. Counting the copies made its
  // own subject words look common across the corpus, and the match on its own
  // material was refused for being unremarkable.
  const seenLectures = new Set<string>()
  for (const lecture of lectures) {
    const lectureTitle = displayTitle(lecture)
    const fingerprintLecture = `${(lecture.sections ?? []).map((section) => String(section.text ?? '').length).join(',')}|${(lecture.sections ?? []).map((section) => String(section.text ?? '').slice(0, 60)).join('|')}`
    if (seenLectures.has(fingerprintLecture)) continue
    seenLectures.add(fingerprintLecture)
    for (const section of lecture.sections ?? []) {
      const text = String(section.text ?? '')
      if (text.trim().length < 40) continue
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter((line) => line.length >= 25)
        .map((line) => ({ text: line, terms: new Set(termsOf(line)) }))
      const terms = new Set(termsOf(text))
      if (!terms.size) continue
      const fingerprint = `${text.trim().slice(0, 400)}|${text.length}`
      if (seen.has(fingerprint)) continue
      seen.add(fingerprint)
      out.push({
        lectureId: lecture.id,
        lectureTitle,
        sectionId: section.id,
        sectionTitle: sectionHeading(section, (lecture.sections ?? []).findIndex((item) => item.id === section.id)),
        lines,
        terms,
      })
    }
  }
  return out
}

/**
 * The section a question turns on, or nothing.
 *
 * A match needs two shared terms at least, and it needs to carry a real share of
 * the question: a single word in common is how a question about the ankle ends up
 * under a section about the knee. When the best section does not clear that bar the
 * answer is "no match", which is a fact about his material, not a failure.
 */
/** How much a term is worth: a term every section uses proves nothing. */
export type TermWeights = (term: string) => number

/** How much a shared term is worth as evidence. */
export function termWeights(sections: IndexedSection[]): TermWeights {
  // Counted per lecture, not per section. A lecture with six sections says "rotator
  // cuff" six times, and counting sections made its own subject terms look common -
  // which is how a rotator-cuff exam matched nothing in a rotator-cuff lecture.
  const perLecture = new Map<string, Set<string>>()
  for (const section of sections) {
    const bucket = perLecture.get(section.lectureId) ?? new Set<string>()
    for (const term of section.terms) bucket.add(term)
    perLecture.set(section.lectureId, bucket)
  }
  const df = new Map<string, number>()
  for (const terms of perLecture.values()) for (const term of terms) df.set(term, (df.get(term) ?? 0) + 1)
  const total = Math.max(1, perLecture.size)
  const rareCut = Math.max(1, Math.floor(total * 0.5))
  return (term: string) => {
    if (GENERIC.has(term)) return 0.15
    if (/^\d/.test(term)) return 2.5
    const seen = df.get(term) ?? 1
    // A term only a few sections use is evidence; one that every section carries is
    // not. A single-use term is not automatically strong - in a small corpus a
    // sentence like "initially" appears once too, and that is how a rotator-cuff
    // question landed in an H-reflex section.
    return seen <= rareCut ? 1.2 : 0.5
  }
}

/**
 * The section a question turns on, or nothing.
 *
 * Terms are weighted by what they prove: a number ("1.5 ms") belongs to one place,
 * a term only a few sections use is evidence, and the medical words every section
 * carries are worth almost nothing. A match needs a distinctive term and a score
 * the common words cannot reach, so a question that has nothing to do with his
 * lectures says so instead of being pushed into the nearest section.
 */
export function matchQuestion(question: string, sections: IndexedSection[], weights?: TermWeights): ExamMatch | null {
  if (!sections.length) return null
  const weight = weights ?? termWeights(sections)
  const own = termsOf(question)
  if (own.length < 2) return null
  const scored: Array<{ section: IndexedSection; shared: string[]; score: number; strong: number }> = []
  for (const section of sections) {
    const shared = own.filter((term) => section.terms.has(term))
    if (!shared.length) continue
    const score = shared.reduce((sum, term) => sum + weight(term), 0)
    const strong = shared.filter((term) => weight(term) >= 1.2).length
    scored.push({ section, shared, score, strong })
  }
  if (!scored.length) return null
  scored.sort((a, b) => b.score - a.score)
  const best = scored[0]
  const second = scored[1]
  // A distinctive term has to be shared, and the winner has to win clearly: a section
  // that ties with another is a section the question does not decide between.
  // Two distinctive terms, not one: a single rare word is how a question lands in a
  // section that happens to share a word with it, and that is the match that teaches
  // the wrong thing. A section that cannot offer two is a section the paper does not
  // point at.
  if (best.strong < 2 || best.score < 2.4) return null
  // Two parts of the same lecture can both own a question - the anatomy section and
  // the special-tests section of the rotator cuff - and a rule that demanded the
  // winner beat the runner-up by half threw every such question away. A close second
  // is not a reason to say no match; it is a reason to say the match is weaker.
  const close = Boolean(second && second.score >= best.score * 0.8)
  let why = ''
  let whyScore = 0
  let whyAt = -1
  for (const [index, line] of best.section.lines.entries()) {
    const hits = best.shared.filter((term) => line.terms.has(term))
    if (!hits.length) continue
    const score = hits.reduce((sum, term) => sum + weight(term), 0)
    if (score > whyScore) {
      whyScore = score
      why = line.text
      whyAt = index
    }
  }
  // The lecture is stored line by line as the PDF broke it, so the line that
  // matched usually stops at a comma: "…in the glenoid: supraspinatus,". The
  // quote is carried forward over the following lines until the sentence ends,
  // because a quote that stops mid-clause reads as a fault in the page.
  if (whyAt >= 0) {
    let extended = why
    for (let index = whyAt + 1; index < best.section.lines.length && extended.length < 240; index += 1) {
      if (SENTENCE_END.test(extended.trim())) break
      const next = best.section.lines[index].text.trim()
      if (!next) break
      extended = `${extended.trimEnd()} ${next}`
    }
    why = extended
  }
  return {
    confidence: !close && (best.strong >= 2 || best.score >= 3.5) ? 'strong' : 'weak',
    lectureId: best.section.lectureId,
    lectureTitle: best.section.lectureTitle,
    sectionId: best.section.sectionId,
    sectionTitle: best.section.sectionTitle,
    why: quoteLine(why, 240),
    shared: best.shared.slice(0, 6),
  }
}

/**
 * A quoted lecture line, cut where it still reads as a sentence.
 *
 * The quote used to be cut at 200 characters wherever that landed, and on his own
 * paper it landed on a comma in the middle of the rotator cuff list: "…centre the
 * humeral head in the glenoid: supraspinatus,". A quote that stops mid-clause
 * reads as a mistake, so the cut goes to the last full stop that fits, and only
 * when there is none does it fall back to a word boundary with an ellipsis.
 */
const SENTENCE_END = /[.!?؟:]\s*$/

export function quoteLine(text: string, limit: number): string {
  const line = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (line.length <= limit) return line
  const window = line.slice(0, limit)
  const stop = Math.max(window.lastIndexOf('. '), window.lastIndexOf('؟ '), window.lastIndexOf('! '))
  if (stop > limit * 0.35) return window.slice(0, stop + 1).trim()
  const space = window.lastIndexOf(' ')
  return `${window.slice(0, space > 0 ? space : limit).trimEnd()}…`
}

export async function matchExam(questions: ExamQuestion[]): Promise<ExamResult[]> {
  const lectures = await listLectures()
  const sections = indexLectures(lectures)
  const weights = termWeights(sections)
  return questions.map((question) => ({ question, match: matchQuestion(question.text, sections, weights) }))
}

/**
 * What makes two uploads the same paper: its questions, not its file name.
 *
 * Uploading the same past paper again used to add a second exam, so his device
 * held fifteen records for two files and the page drew twelve identical chips.
 * The same questions are the same paper, whichever day they were read.
 */
export function examFingerprint(name: string, questions: ExamQuestion[]): string {
  // Name and size, not a hash of every character: two readings of the same paper
  // differ by an OCR character here and there, and hashing the text split them
  // into separate exams that he then could not tell apart. A paper he re-uploads
  // keeps its name and its question count, and that is the identity that matters.
  const clean = String(name ?? '').replace(/\.pdf$/i, '').replace(/\s+/g, ' ').trim().toLowerCase()
  return `${clean}|${questions.length}`
}

function fingerprintOf(exam: SavedExam): string {
  return examFingerprint(exam.name, exam.questions ?? [])
}

export async function listExams(): Promise<SavedExam[]> {
  const rows = await getKV<SavedExam[]>(KEY, [])
  if (!Array.isArray(rows)) return []
  // One row per paper, newest kept: the records written before this rule existed
  // are folded here, so his fifteen become two without him re-uploading anything.
  const byPrint = new Map<string, SavedExam>()
  for (const exam of [...rows].sort((a, b) => b.at - a.at)) {
    const print = fingerprintOf(exam)
    if (!byPrint.has(print)) byPrint.set(print, { ...exam, fingerprint: print })
  }
  return [...byPrint.values()].sort((a, b) => b.at - a.at)
}

export async function saveExam(exam: SavedExam): Promise<void> {
  const rows = await getKV<SavedExam[]>(KEY, [])
  const print = fingerprintOf(exam)
  const next = { ...exam, fingerprint: print }
  const kept = (Array.isArray(rows) ? rows : []).filter(
    (row) => row.id !== exam.id && fingerprintOf(row) !== print,
  )
  kept.push(next)
  await setKV(KEY, kept.slice(-20))
}

/**
 * Re-quotes the papers already on his device.
 *
 * The quote was stored cut at 200 characters, so fixing the cut in the matcher
 * alone would leave his two saved papers showing the old broken line forever.
 * Matching is local work - no model, no quota - so a paper whose quote was cut is
 * simply matched again and saved once.
 */
export async function repairExamQuotes(): Promise<void> {
  const rows = await getKV<SavedExam[]>(KEY, [])
  if (!Array.isArray(rows) || !rows.length) return
  const unfinished = /[^.!?؟:\s]\s*$/
  const stale = rows.filter((row) =>
    (row.results ?? []).some((result) => result.match && unfinished.test(result.match.why ?? '')),
  )
  if (!stale.length) return
  const fresh = await Promise.all(
    stale.map(async (row) => ({ ...row, results: await matchExam(row.questions) })),
  )
  const byId = new Map(fresh.map((row) => [row.id, row]))
  await setKV(KEY, rows.map((row) => byId.get(row.id) ?? row))
}

/**
 * Folds the store itself down to one record per paper.
 *
 * The list collapsed duplicates while reading, which hid them but left the store
 * holding fifteen records for two papers: the next upload of the same file would
 * have written a sixteenth behind the same chip, and the growth would never stop.
 * This runs once on the page, keeps the newest record of each paper and writes the
 * store back, so what the page shows and what the device holds are the same thing.
 */
export async function compactExams(): Promise<{ before: number; after: number }> {
  const rows = await getKV<SavedExam[]>(KEY, [])
  if (!Array.isArray(rows) || !rows.length) return { before: 0, after: 0 }
  const byPrint = new Map<string, SavedExam>()
  for (const exam of [...rows].sort((a, b) => b.at - a.at)) {
    const print = fingerprintOf(exam)
    const held = byPrint.get(print)
    // The newest wins, and its record is stamped with the key it was kept under.
    if (!held) byPrint.set(print, { ...exam, fingerprint: print })
  }
  const folded = [...byPrint.values()].sort((a, b) => a.at - b.at)
  if (folded.length !== rows.length) await setKV(KEY, folded)
  return { before: rows.length, after: folded.length }
}

export async function deleteExam(id: string): Promise<void> {
  const rows = await listExams()
  await setKV(KEY, rows.filter((row) => row.id !== id))
}

/** The results grouped the way he revises: by lecture, then by the part it came from. */
export function groupResults(results: ExamResult[]): Array<{
  lectureTitle: string
  sectionTitle: string
  items: ExamResult[]
  matched: boolean
}> {
  const groups: Array<{ lectureTitle: string; sectionTitle: string; items: ExamResult[]; matched: boolean }> = []
  for (const result of results) {
    const lectureTitle = result.match?.lectureTitle ?? ''
    const sectionTitle = result.match?.sectionTitle ?? ''
    const found = groups.find((group) => group.lectureTitle === lectureTitle && group.sectionTitle === sectionTitle)
    if (found) found.items.push(result)
    else groups.push({ lectureTitle, sectionTitle, items: [result], matched: Boolean(result.match) })
  }
  // The parts he must read first are the ones the paper returns to most.
  return groups.sort((a, b) => {
    if (a.matched !== b.matched) return a.matched ? -1 : 1
    return b.items.length - a.items.length
  })
}
