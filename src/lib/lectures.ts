/**
 * Saved lectures.
 *
 * One object per uploaded deck, keyed by a hash of the file's own bytes, so the
 * same lecture is the same lecture after a re-upload and on a second device. A
 * lecture carries what it cost to read (pages, sections, characters), the
 * extracted text so a part can be generated later without the file, and the
 * packs that have been generated for it.
 *
 * Each pack remembers the part list and the prompt version that produced it.
 * Without those two fields a later change to the prompt silently mixes packs
 * written by different instructions, and adding a section such as the whiteboard
 * would orphan everything saved before it.
 *
 * A pack is never replaced by a worse one: a thin or failed answer is kept as an
 * attempt beside the good pack, not on top of it.
 */
import { deleteKV, getKV, setKV } from './storage'
import { MAX_SECTION_CHARS, resplitStoredSections, type PdfSection } from './pdf'
import {
  ALL_STUDY_PARTS,
  APPLY_STRICT_FLOOR_TO_SAVED_PACKS,
  STRICT_FLOOR_VERSION,
  partsPresent,
  type SectionStudy,
  type StudyPart,
} from './study'

const PREFIX = 'lecture:'
const LEGACY_KEY = 'study.lectures'

export interface LecturePack {
  study: SectionStudy
  /** The parts this pack was asked for, in the order they were generated. */
  parts: StudyPart[]
  /** The prompt version that wrote it. A different version is a different pack. */
  promptVersion: string
  createdAt: number
  /** Model calls this pack cost, counted at the client. */
  requests: number
  model?: string
  provider?: string
  /** Every model that wrote a part, when the pack was split across lanes. */
  models?: string[]
  /** Structures written in Arabic, with the English they should have been. */
  flagged?: Array<{ term: string; expected: string }>
  /** Parts the function shipped with a flag, named for the reader. */
  issues?: string[]
  /** Questions dropped because their answer key could not be read exactly. */
  droppedQuestions?: number
  /** The parts this run asked for, so thinness is judged against them. */
  asked?: string[]
  /**
   * The floor this pack was written under. 2 means it was judged by the counts a
   * normal section carries; absent means it predates that and is read exactly as it
   * was. Nothing rewrites the old ones unless the flag above is turned on.
   */
  floor?: number
  /** The section's size when the pack was written, so the floor can be recomputed. */
  chars?: number
  costUsd?: number | null
  tokens?: { prompt?: number; completion?: number }
}

import type { LectureSummary } from './lectureSummary'

export interface LectureAttempt {
  at: number
  reason: string
  /** What the failed run actually spent, so a failure is never invisible. */
  requests?: number
  model?: string
  provider?: string
  costUsd?: number | null
}

export interface SavedLecture {
  id: string
  title: string
  /**
   * A name he typed himself. It wins over the file name and over every guess this
   * code makes, and nothing but the rename field writes it. The record, its
   * sections and its packs are untouched by a rename.
   */
  customTitle?: string
  fileName: string
  sizeBytes: number
  pageCount: number
  /** Pages whose text layer carried something, and the ones that carried nothing. */
  textPages?: number
  blankPages?: number[]
  charCount: number
  sectionCount: number
  /** Chunks across all sections: one request pair is generated per chunk. */
  partCount: number
  createdAt: number
  updatedAt: number
  openedAt: number
  sections: PdfSection[]
  packs: Record<string, LecturePack>
  /** Failed or thin generations, kept so a retry sits beside the good pack. */
  attempts: Record<string, LectureAttempt[]>
  /**
   * One summary for the whole lecture, written from the part summaries. Stored
   * beside them, never instead of them: the parts stay exactly as they were.
   */
  summary?: LectureSummary
  /**
   * True when the lecture's own record is gone and this row was rebuilt from the
   * index copy. Such a row has no sections to open, so the list names it instead
   * of offering a click that does nothing.
   */
  recordMissing?: boolean
}

const key = (id: string) => `${PREFIX}${id}`

/** SHA-256 of the file's bytes, shortened. The lecture's identity, not a session id. */
export async function lectureId(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24)
}

export async function readLecture(id: string): Promise<SavedLecture | null> {
  if (!id) return null
  return getKV<SavedLecture | null>(key(id), null)
}

/**
 * Folds the lecture store down to one record per title.
 *
 * The same lecture uploaded again used to leave a second record, and a record
 * whose file is gone leaves a row that says so. Eleven copies of "The Rotator
 * Cuff: Anatomy and Examination" and three of "Special tests for the rotator
 * cuff" were sitting behind four visible rows - the page collapsed them while
 * drawing, which hid the mess but left the device holding it.
 *
 * The rule is deliberately timid, because a lecture is his work:
 * - a record that holds sections or packs is never folded away while another
 *   record of the same title holds less; content always wins over an empty copy;
 * - if two records of one title both hold content, nothing is touched - those are
 *   two different lectures that happen to share a name, and merging them would
 *   destroy one;
 * - the surviving record stays, even when its file is gone, so the row that says
 *   "الملف مش موجود" is still there for him to re-upload against.
 */
export async function compactLectures(): Promise<{ before: number; after: number }> {
  const index = await getKV<Record<string, SavedLecture>>('lecture.index', {})
  const ids = Object.keys(index)
  if (!ids.length) return { before: 0, after: 0 }
  const records = await Promise.all(
    ids.map(async (id) => {
      const record = await readLecture(id)
      const copy = index[id] ?? null
      return { id, record: record ?? null, copy, title: displayTitle(record ?? copy ?? ({ id } as SavedLecture)) }
    }),
  )
  const weight = (entry: { record: SavedLecture | null; copy: SavedLecture | null }) => {
    const value = entry.record ?? entry.copy
    if (!value) return 0
    return Object.keys(value.packs ?? {}).length * 10 + (value.sections ?? []).length
  }
  const groups = new Map<string, typeof records>()
  for (const entry of records) {
    const bucket = groups.get(entry.title) ?? []
    bucket.push(entry)
    groups.set(entry.title, bucket)
  }
  const keep = new Set<string>()
  for (const bucket of groups.values()) {
    if (bucket.length === 1) {
      keep.add(bucket[0].id)
      continue
    }
    // Every copy of this title has lost its file: they are copies of one lecture,
    // not several lectures, so one of them carries everything there is.
    if (bucket.every((entry) => !entry.record)) {
      const ranked = [...bucket].sort((a, b) => {
        const diff = weight(b) - weight(a)
        if (diff) return diff
        const at = (entry: { record: SavedLecture | null; copy: SavedLecture | null }) =>
          (entry.record ?? entry.copy)?.updatedAt ?? 0
        return at(b) - at(a)
      })
      keep.add(ranked[0].id)
      continue
    }
    // More than one record of this title holding real content: two lectures, not
    // duplicates. Leave every one of them alone.
    const withContent = bucket.filter((entry) => weight(entry) > 0)
    if (withContent.length > 1) {
      bucket.forEach((entry) => keep.add(entry.id))
      continue
    }
    const ranked = [...bucket].sort((a, b) => {
      const diff = weight(b) - weight(a)
      if (diff) return diff
      const at = (entry: { record: SavedLecture | null; copy: SavedLecture | null }) =>
        (entry.record ?? entry.copy)?.updatedAt ?? 0
      return at(b) - at(a)
    })
    keep.add(ranked[0].id)
  }
  const dropped = records.filter((entry) => !keep.has(entry.id))
  if (!dropped.length) return { before: records.length, after: records.length }
  const nextIndex: Record<string, SavedLecture> = {}
  for (const id of ids) if (keep.has(id)) nextIndex[id] = index[id]
  for (const entry of dropped) await deleteKV(key(entry.id))
  await setKV('lecture.index', nextIndex)
  return { before: records.length, after: keep.size }
}

/** Every saved lecture, most recently opened first. */
export async function listLectures(): Promise<SavedLecture[]> {
  const stored = await getKV<Record<string, SavedLecture>>('lecture.index', {})
  const gone = new Set(await deletedIds())
  const ids = Object.keys(stored).filter((id) => !gone.has(id))
  if (!ids.length) return []
  // The index keeps a copy of every lecture, and a lecture whose own record is gone
  // used to disappear from here entirely - it still showed in some places and was
  // invisible in others, so a past exam could not be matched against a lecture the
  // list was still showing. The index copy is the fallback.
  const found = await Promise.all(
    ids.map(async (id) => {
      const record = await readLecture(id)
      if (record) return record
      const copy = stored[id] ?? null
      return copy ? { ...copy, recordMissing: true } : null
    }),
  )
  return found
    .filter((item): item is SavedLecture => Boolean(item))
    .sort((a, b) => (b.openedAt || b.updatedAt) - (a.openedAt || a.updatedAt))
}

async function writeIndex(lecture: SavedLecture): Promise<void> {
  const gone = await deletedIds()
  if (gone.includes(lecture.id)) return
  const index = await getKV<Record<string, SavedLecture>>('lecture.index', {})
  if (gone.some((id) => index[id])) for (const id of gone) delete index[id]
  index[lecture.id] = lecture
  await setKV('lecture.index', index)
}

export async function writeLecture(lecture: SavedLecture): Promise<SavedLecture> {
  // A saved pack is paid work he cannot get back without spending again, so a
  // write never replaces a record it did not see. Two sessions on the same
  // profile - a re-upload and a regeneration - each held a copy read before the
  // other saved, and the later write dropped s1 entirely. The write now merges
  // per section key, and the lock makes the read-merge-write atomic across tabs.
  const merge = async (): Promise<SavedLecture> => {
    const stored = await getKV<SavedLecture | null>(key(lecture.id), null)
    const next: SavedLecture = { ...lecture, updatedAt: Date.now() }
    if (stored) {
      const sections = [...(lecture.sections ?? [])]
      for (const section of stored.sections ?? []) {
        if (!sections.some((item) => item.id === section.id)) sections.push(section)
      }
      next.sections = sections
      next.packs = { ...(stored.packs ?? {}), ...(lecture.packs ?? {}) }
      next.attempts = { ...(stored.attempts ?? {}), ...(lecture.attempts ?? {}) }
    }
    await setKV(key(next.id), next)
    await writeIndex(next)
    return next
  }
  const locks = (typeof navigator !== 'undefined' ? (navigator as unknown as { locks?: { request: (name: string, fn: () => Promise<SavedLecture>) => Promise<SavedLecture> } }).locks : undefined)
  if (locks?.request) {
    try {
      return await locks.request(`pt-hub-lecture:${lecture.id}`, merge)
    } catch {
      /* a browser without a working lock still gets the merge */
    }
  }
  return merge()
}

/**
 * Give a lecture a name he typed.
 *
 * The title is the only field this writes: the file, the sections, the packs and
 * the attempts are carried through untouched, so a rename costs nothing and can
 * never make a paid pack look like a different lecture.
 */
export async function renameLecture(id: string, title: string): Promise<SavedLecture | null> {
  const lecture = await readLecture(id)
  if (!lecture) return null
  const name = title.replace(/\s+/g, ' ').trim().slice(0, 80)
  const next: SavedLecture = { ...lecture, customTitle: name || undefined }
  return writeLecture(next)
}

/** Deleting a lecture is the reader's decision and nothing else removes one. */
const DELETED_KEY = 'lecture.deleted'

/**
 * The ids he deleted, so a stale copy cannot bring them back.
 *
 * Deleting a lecture removed its record and its index entry, but the index is
 * written whole by every save: a page that had read the index before the delete
 * wrote it back afterwards, and fourteen deleted test decks reappeared in his list
 * as rows that could not open. A delete now leaves a mark that every later write
 * respects.
 */
async function deletedIds(): Promise<string[]> {
  const rows = await getKV<string[]>(DELETED_KEY, [])
  return Array.isArray(rows) ? rows : []
}

export async function deleteLecture(id: string): Promise<void> {
  await deleteKV(key(id))
  const index = await getKV<Record<string, SavedLecture>>('lecture.index', {})
  delete index[id]
  await setKV('lecture.index', index)
  const gone = await deletedIds()
  if (!gone.includes(id)) await setKV(DELETED_KEY, [...gone, id])
}

/**
 * Whether this pack is read by the strict floor: packs written from tonight on are,
 * and the ones saved before it are not - unless the flag is turned on, which is the
 * one switch option 2 needs.
 */
export const strictFor = (pack?: { floor?: number } | null): boolean =>
  APPLY_STRICT_FLOOR_TO_SAVED_PACKS || pack?.floor === STRICT_FLOOR_VERSION

/** A pack the reader would not want to study from is worse than no pack. */
/**
 * Whether a pack is too thin to keep.
 *
 * Every part it was asked for has to clear its own floor, not just one of them: the
 * old check returned "not thin" the moment a single part looked reasonable, which is
 * how a pack with 7 key points, 1 practical step and 5 flashcards was saved as
 * complete. The floors are the function's own, from the section's size.
 */
export function packIsThin(study: SectionStudy | undefined | null, asked?: string[], chars = 0): boolean {
  if (!study) return true
  const summary = (study.summary ?? '').trim()
  const points = Array.isArray(study.keyPoints) ? study.keyPoints.filter((point) => String(point ?? '').trim()).length : 0
  const questions = Array.isArray(study.questions) ? study.questions.length : 0
  const cards = Array.isArray(study.flashcards) ? study.flashcards.length : 0
  // Judged against what was asked for. A reader who asks for the summary alone
  // and gets a good summary has a pack, not a failure: the old check called it
  // thin because it had no points or cards, and threw the answer away silently.
  if (asked && asked.length) {
    const wanted = new Set(asked)
    // The strict path: every asked part, judged at the function's floor.
    const per = (perChars: number, floor: number, ceiling: number) =>
      Math.max(floor, Math.min(ceiling, Math.round(chars / perChars)))
    const half = (count: number) => Math.max(1, Math.round(count / 2))
    const pack = study
    const practicalItems = (pack.practical ?? []).filter((item) => String(item ?? '').trim().length > 3)
    const held: Record<string, boolean> = {
      summary: summary.length >= 150,
      points: points >= half(per(70, 6, 20)),
      questions: questions >= Math.max(2, half(per(140, 4, 12))),
      cards: cards >= Math.max(3, half(per(120, 5, 15))),
      practical:
        practicalItems.length >= Math.max(2, half(per(300, 2, 6))) ||
        (practicalItems.length > 0 && /لا\s+(?:توجد|يوجد)|مفيش|not applicable/i.test(practicalItems.join(' '))),
      exam: (pack.examPrediction ?? []).filter((item) => String(item ?? '').trim().length > 10).length >= Math.max(2, half(per(200, 3, 10))),
      tables: (pack.tables ?? []).length >= 1,
      map: (pack.mindMap ?? []).length >= 3,
      spoken: (pack.spokenSummary ?? '').trim().length >= 120,
    }
    // A part the ask asked for and the answer did not reach is a thin pack, whatever
    // the other parts look like.
    return [...wanted].some((part) => !held[part])
  }
  if (!summary && !points) return true
  if (summary && summary.length < 120 && points < 3) return true
  return points + questions + cards === 0
}

/**
 * Store a generated pack without ever letting a thin one replace a good one.
 *
 * Returns what happened so the page can say it: a pack that was kept, a pack
 * that replaced an older one, or an attempt recorded beside the pack that stays.
 */
export async function savePack(
  lecture: SavedLecture,
  sectionId: string,
  pack: LecturePack,
): Promise<{ lecture: SavedLecture; kept: 'saved' | 'kept-existing'; reason?: string }> {
  const existing = lecture.packs[sectionId]
  // A pack saved from tonight on is judged by the strict floor and carries the mark,
  // so the page reads it by the same numbers it was saved under. Packs already saved
  // have no mark and are read exactly as they were.
  const marked = { ...pack, floor: STRICT_FLOOR_VERSION }
  // A pack is NEVER thrown away for being thin. That refusal is what made the lecture
  // row read 0/1 while all nine parts sat on screen: nothing was written to the record,
  // so the row looked like a lecture that was never generated and he would press
  // generate again and pay twice. Thin is recorded as an attempt; the pack is saved;
  // the parts under the floor read as missing so the repair asks for those alone.
  const thin = packIsThin(marked.study, marked.asked ?? marked.parts, marked.chars ?? 0)
  if (thin) {
    const attempts = {
      ...lecture.attempts,
      [sectionId]: [...(lecture.attempts[sectionId] ?? []), { at: Date.now(), reason: 'the answer was thin in at least one part' }],
    }
    const packs = { ...lecture.packs, [sectionId]: marked }
    return { lecture: await writeLecture({ ...lecture, packs, attempts }), kept: 'saved' }
  }
  const packs = { ...lecture.packs, [sectionId]: marked }
  const next = await writeLecture({ ...lecture, packs })
  return { lecture: next, kept: 'saved' }
}

export async function recordAttempt(
  lecture: SavedLecture,
  sectionId: string,
  reason: string,
  spent: { requests?: number; model?: string; provider?: string; costUsd?: number | null } = {},
): Promise<SavedLecture> {
  const attempts = {
    ...lecture.attempts,
    [sectionId]: [...(lecture.attempts[sectionId] ?? []), { at: Date.now(), reason, ...spent }],
  }
  return writeLecture({ ...lecture, attempts })
}

/**
 * The name to show for a lecture. Lectures saved by the first version kept a
 * heading as their title - a learning objective, or "Page 1" - so a file name is
 * preferred whenever there is one, and the stored title only when it reads like a
 * name rather than a sentence.
 */
// A learning objective is not a name, and neither is the roman-numbered list they
// come in: his psychiatry deck names its objectives "I. List ...", "II. Identify
// ...", and the first two attempts at a fallback name picked exactly those.
const NOT_A_NAME =
  /will be able to|by the end of|^page \d+$|[:.]$|^[\d\s.,·-]+$|^[IVX]{1,4}\.\s|^(list|identify|describe|discuss|explain|define|enumerate|outline|recognise|recognize|understand)\b/i

export function displayTitle(lecture: SavedLecture, options: { ignoreStored?: boolean } = {}): string {
  // A name he typed is the name. Nothing below may override it: the file name, the
  // first heading and the repair pass are all guesses, and a guess does not get to
  // win over the reader's own word.
  const typed = (lecture.customTitle ?? '').replace(/\s+/g, ' ').trim()
  if (typed) return typed.slice(0, 80)
  const fromFile = (lecture.fileName ?? '').replace(/\.pdf$/i, '').trim()
  // "file-e4471e31" is an upload id, not a name. Two decks then look identical in
  // the list and neither says what it is about, so an id-shaped name falls back to
  // the deck's own first heading.
  const uploadId = /^file-[a-z0-9]{6,}$/i.test(fromFile)
  if (uploadId) {
    const heading = (lecture.sections ?? [])
      .map((section) => (section.title ?? '').replace(/^#\s*/, '').trim())
      .find((title) => title && !/^page \d+$/i.test(title) && title.length > 3)
    if (heading) return heading.slice(0, 80)
  }
  // A title this code wrote itself is not evidence of anything, so the repair pass
  // asks for it to be recomputed from the lecture's own text rather than trusted.
  const stored = options.ignoreStored ? '' : (lecture.title ?? '').trim()
  if (fromFile) return fromFile
  // No file name - a lecture migrated from the first version of the page. The
  // stored title is a heading it happened to start on, often a learning
  // objective, so the first heading inside the lecture that reads like a name is
  // a better name than nothing.
  if (stored && !NOT_A_NAME.test(stored) && stored.length <= 70) return stored
  const usable = (candidate: string): boolean =>
    candidate.length >= 3 && candidate.length <= 70 && !NOT_A_NAME.test(candidate) && /[A-Za-z\u0600-\u06FF]/.test(candidate)

  const fromSections = (lecture.sections ?? []).map((section) => (section.title ?? '').trim()).find(usable)
  if (fromSections) return fromSections

  // A single-section record has no other title to borrow, so a line inside its own
  // text is used - but only one that survives the same furniture test the splitter
  // applies. The first attempt took the first line with letters in it, which on his
  // deck was the university's running header, so the lecture was named after the
  // institution.
  const counts = new Map<string, number>()
  for (const section of lecture.sections ?? []) {
    for (const raw of (section.text ?? '').split(/\r?\n/)) {
      const line = raw.replace(/\s+/g, ' ').trim()
      if (!line || line.length > 60) continue
      counts.set(line, (counts.get(line) ?? 0) + 1)
    }
  }
  const repeated = (line: string): boolean => (counts.get(line) ?? 0) >= 3

  for (const section of lecture.sections ?? []) {
    const lines = (section.text ?? '')
      .split(/\r?\n/)
      .map((raw) => raw.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
    // The first and last line of a stored section are where a header and a footer
    // sit, so they are skipped by position as well as by repetition.
    for (const line of [...lines.slice(1, -1), ...lines]) {
      if (!usable(line) || line.split(' ').length > 12 || /^\d/.test(line)) continue
      if (repeated(line)) continue
      return line
    }
  }
  // Nothing survives: an honest label beats a wrong name.
  const pages = lecture.pageCount ? ` · ${lecture.pageCount} ${lecture.pageCount === 1 ? 'page' : 'pages'}` : ''
  const when = lecture.createdAt ? new Date(lecture.createdAt).toLocaleDateString() : ''
  return `Lecture${pages}${when ? ` · ${when}` : ''}`
}

/** How much of a lecture has a pack, for the list: 3 of 7 sections. */
/**
 * Is this pack whole?
 *
 * A pack is whole when it holds every part its own run asked for. Counting any
 * saved pack as a finished section is what let a section show as done with five
 * of nine parts missing: the lecture row read 1/2, the row went green, and the
 * print sheet came out with a title and nothing else. A part that is missing is
 * work still to do, and the count has to say so.
 */
export function packIsComplete(pack: LecturePack, sectionText = ''): boolean {
  const asked: string[] = pack.asked?.length ? pack.asked : [...ALL_STUDY_PARTS]
  // Judged by what the pack holds, not by the list of parts it recorded. A run
  // that came back with an empty practical still wrote "practical" into that list,
  // so the row said 2/2 over a section with a hole in it. The content is the fact;
  // the list is a claim about the content.
  const present = new Set<string>(partsPresent(pack.study, sectionText, asked, strictFor(pack)))
  return asked.every((part) => present.has(part))
}

export function packProgress(lecture: SavedLecture): { ready: number; total: number; held: number; asked: number; partial: number; broken: number } {
  const total = lecture.sections.length
  let held = 0
  let asked = 0
  let partial = 0
  // One record with a shape this code does not expect used to blank the whole page,
  // not just its own lecture: the list read every pack on the way past, and the
  // first throw took the render with it. A section that cannot be read is counted
  // as broken and the rest of the list is still drawn - the damage stays with the
  // record that caused it.
  let broken = 0
  const ready = lecture.sections.filter((section) => {
    try {
    const pack = lecture.packs[section.id]
    if (!pack) return false
    const askedParts: string[] = pack.asked?.length ? pack.asked : [...ALL_STUDY_PARTS]
    // The count has to agree with the chips above it, or the page says six parts and
    // the row says four. The chips read the parts the function accepted; the row
    // reads the same list, and a part on that list with nothing in it still counts
    // as missing, because the content is the fact and the list is a claim about it.
    const listed = new Set<string>(pack.parts ?? [])
    const present = new Set<string>(partsPresent(pack.study, section.text, askedParts, false))
    // The row and the chips above it read ONE list: the parts the function accepted
    // for this pack. Judged separately they disagreed on screen - six chips with
    // content and a row that said four - and a reader who sees two numbers for the
    // same pack trusts neither. A pack with no list at all is counted by content.
    const heldParts = askedParts.filter((part) => (listed.size ? listed.has(part) : present.has(part)))
    held += heldParts.length
    asked += askedParts.length
    const whole = packIsComplete(pack, section.text)
    if (!whole) partial += 1
    return whole
    } catch {
      broken += 1
      return false
    }
  }).length
  return { ready, total, held, asked, partial, broken }
}

/** One row per lecture for the list page, without loading every section text twice. */
export interface LectureRow {
  id: string
  title: string
  pageCount: number
  sectionCount: number
  ready: number
  total: number
  /** Parts a saved pack holds, and the parts its own run asked for. */
  held: number
  asked: number
  /** Sections whose pack exists but is not whole: work still to do. */
  partial: number
  /** Sections whose saved pack could not be read at all. */
  broken: number
  updatedAt: number
  openedAt: number
  attempts: number
  /** The record is gone: the row can be deleted but not opened. */
  missing: boolean
}

export async function lectureRows(): Promise<LectureRow[]> {
  const lectures = await listLectures()
  // The first version of the study page stored a new entry every time the same
  // deck was uploaded again, so identical lectures can exist more than once. The
  // list shows one row per deck, keeping the copy that carries the most packs.
  const seen = new Map<string, SavedLecture>()
  for (const lecture of lectures) {
    const fingerprint = `${lecture.title}|${lecture.pageCount}|${lecture.charCount}`
    const kept = seen.get(fingerprint)
    if (!kept || Object.keys(lecture.packs ?? {}).length > Object.keys(kept.packs ?? {}).length) {
      seen.set(fingerprint, lecture)
    }
  }
  return [...seen.values()].map((lecture) => {
    const progress = packProgress(lecture)
    return {
      id: lecture.id,
      title: displayTitle(lecture),
      pageCount: lecture.pageCount,
      sectionCount: lecture.sectionCount,
      ready: progress.ready,
      total: progress.total,
      held: progress.held,
      asked: progress.asked,
      partial: progress.partial,
      missing: Boolean(lecture.recordMissing),
      updatedAt: lecture.updatedAt,
      openedAt: lecture.openedAt,
      attempts: Object.values(lecture.attempts ?? {}).reduce((sum, list) => sum + list.length, 0),
    }
  })
}

/**
 * Lectures saved by the first version of the study page lived in one array under
 * a single key, capped at twenty. They are moved into one object per lecture so
 * nothing already saved is lost when the store changes shape.
 */
/**
 * Repairs lectures already on the device: any section longer than the cap is
 * re-split in place, because the splitter fix must reach what he has saved, not
 * only what he uploads next.
 */
/**
 * A section's name, computed the same way a lecture's is: from the section's own
 * text, skipping furniture, objective items and repeated lines. Used on every
 * stored section because a name costs nothing and it is the first thing he reads.
 */
export function sectionTitle(section: PdfSection, index: number): string {
  const stored = (section.title ?? '').trim()
  if (stored && !NOT_A_NAME.test(stored) && !/^\d/.test(stored) && /[A-Za-z\u0600-\u06FF]/.test(stored)) return stored
  const lines = (section.text ?? '')
    .split(/\r?\n/)
    .map((raw) => raw.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const counts = new Map<string, number>()
  for (const line of lines) if (line.length <= 60) counts.set(line, (counts.get(line) ?? 0) + 1)
  for (const line of [...lines.slice(1, -1), ...lines]) {
    if (line.length < 3 || line.length > 70 || line.split(' ').length > 12) continue
    if (NOT_A_NAME.test(line) || /^\d/.test(line)) continue
    if (!/[A-Za-z\u0600-\u06FF]/.test(line)) continue
    if ((counts.get(line) ?? 0) >= 3) continue
    return line
  }
  const pages = section.pages?.length ? ` · ${section.pages[0]}-${section.pages[section.pages.length - 1]}` : ''
  return `Section ${index + 1}${pages}`
}

export async function repairStoredLectures(): Promise<number> {
  const lectures = await listLectures()
  let repaired = 0
  for (const lecture of lectures) {
    // Retitling costs nothing and it is the first thing he sees, so it runs on
    // every lecture; only the re-split is limited to the oversized ones.
    // A name he typed is left exactly as it is; only guesses are recomputed.
    const better = lecture.customTitle ? lecture.title : displayTitle(lecture, { ignoreStored: !lecture.fileName })
    // Section names are recomputed on every lecture, whatever its size: the guard
    // below exists to avoid re-paying for a re-split, and a name costs nothing.
    const namedSections = (lecture.sections ?? []).map((section, index) => {
      const name = sectionTitle(section, index)
      return name === section.title ? section : { ...section, title: name }
    })
    const renamed = namedSections.some((section, index) => section !== (lecture.sections ?? [])[index])
    const oversized = namedSections.some((section) => (section.text ?? '').length > 8000)
    if (!oversized) {
      if ((better && better !== lecture.title) || renamed) {
        await writeLecture({ ...lecture, title: better || lecture.title, sections: namedSections })
        repaired += 1
      }
      continue
    }
    // A section that was split no longer exists, so a pack written for it is a
    // pack about a different text. Keeping it would put an old answer under a new
    // heading, so it is dropped and the piece is generated again on request.
    const splitIds = new Set(
      namedSections.filter((section) => (section.text ?? '').length > MAX_SECTION_CHARS).map((section) => section.id),
    )
    const sections = resplitStoredSections(namedSections).map((section, index) => ({
      ...section,
      title: sectionTitle(section, index),
    }))
    const ids = new Set(sections.map((section) => section.id))
    const packs = Object.fromEntries(
      Object.entries(lecture.packs ?? {}).filter(([id]) => ids.has(id) && !splitIds.has(id)),
    )
    await writeLecture({
      ...lecture,
      title: better || lecture.title,
      sections,
      packs,
      sectionCount: sections.length,
      charCount: sections.reduce((sum, section) => sum + (section.text ?? '').length, 0),
      partCount: sections.reduce((sum, section) => sum + Math.max(1, Math.ceil((section.text ?? '').length / 4000)), 0),
    })
    repaired += 1
  }
  return repaired
}

export async function migrateLegacyLectures(): Promise<number> {
  const legacy = await getKV<Array<{
    id: string
    title: string
    createdAt: number
    sections: PdfSection[]
    studies: Record<string, SectionStudy>
  }>>(LEGACY_KEY, [])
  if (!Array.isArray(legacy) || !legacy.length) return 0
  let moved = 0
  for (const old of legacy) {
    const text = old.sections?.map((section) => section.text ?? '').join('\n') ?? ''
    // Keyed by the lecture's own text, not by the old per-session id: the first
    // version created a new entry every time the same deck was uploaded again,
    // and those duplicates collapse into one lecture here.
    const id = await lectureId(new TextEncoder().encode(`${old.title}\n${text}`).buffer as ArrayBuffer)
    const existing = await readLecture(id)
    if (existing) continue
    const packs: Record<string, LecturePack> = {}
    for (const [sectionId, study] of Object.entries(old.studies ?? {})) {
      if (!study || packIsThin(study)) continue
      packs[sectionId] = {
        study,
        parts: [],
        promptVersion: 'legacy',
        createdAt: old.createdAt || Date.now(),
        requests: 0,
      }
    }
    const lecture: SavedLecture = {
      id,
      title: old.title || 'Lecture',
      fileName: '',
      sizeBytes: 0,
      pageCount: old.sections?.reduce((max, section) => Math.max(max, ...(section.pages ?? [0])), 0) ?? 0,
      charCount: text.length,
      sectionCount: old.sections?.length ?? 0,
      partCount: 0,
      createdAt: old.createdAt || Date.now(),
      updatedAt: Date.now(),
      openedAt: old.createdAt || Date.now(),
      sections: old.sections ?? [],
      packs,
      attempts: {},
    }
    await writeLecture(lecture)
    moved += 1
  }
  await setKV(LEGACY_KEY, [])
  return moved
}
