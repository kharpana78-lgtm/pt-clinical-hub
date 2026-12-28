import { getKV, setKV } from './storage'

/**
 * غلطاتك: the questions he got wrong, kept so the last hour before the exam can
 * be spent on them and nothing else.
 *
 * One record per question, not per attempt: getting the same question wrong twice
 * is one thing to revise, and a list that grows every time he retries a quiz is a
 * list he stops reading. The record is rewritten on the later attempt, so the file
 * always shows the last answer he gave and the last reason.
 *
 * It lives in the same on-device store as everything else (IndexedDB through the
 * kv record), so it needs no account and survives a reload.
 */
export type MistakeSource = 'quiz' | 'pack' | 'case'

export interface Mistake {
  /** Stable across attempts: the question's own text, so a re-generated pack still matches. */
  id: string
  at: number
  source: MistakeSource
  stem: string
  chosen: string
  correct: string
  /** One line: why the chosen answer is wrong, or the distinction that decides it. */
  why: string
  /** Where it came from, so he can go back and read the section again. */
  lectureId?: string
  lectureTitle?: string
  sectionId?: string
  sectionTitle?: string
  /** The case, or the quiz, it came from when there is no lecture. */
  origin?: string
  /** Where to send him back to: the quiz, or the case at that step. */
  quizId?: string
  caseId?: string
  caseStep?: number
  /** Why the right answer is right, when the source has that line. */
  whyRight?: string
  /** He marked it as learned. The record stays, so a long file can hide it. */
  learnedAt?: number
}

const KEY = 'mistakes.v1'

function keyOf(parts: Array<string | undefined>): string {
  return parts.filter(Boolean).join('|').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 240)
}

export async function listMistakes(): Promise<Mistake[]> {
  const rows = await getKV<Mistake[]>(KEY, [])
  if (!Array.isArray(rows)) return []
  // Newest first: the last thing he got wrong is the thing he still has in mind.
  return [...rows].sort((a, b) => b.at - a.at)
}

/** Records one wrong answer, replacing an older record of the same question. */
export async function recordMistake(entry: Omit<Mistake, 'id' | 'at'>): Promise<void> {
  const id = keyOf([entry.source, entry.stem])
  const rows = await getKV<Mistake[]>(KEY, [])
  const kept = (Array.isArray(rows) ? rows : []).filter((row) => row && row.id !== id)
  kept.push({ ...entry, id, at: Date.now() })
  await setKV(KEY, kept.slice(-500))
}

/**
 * He has learned this one.
 *
 * The record is kept and marked, not deleted: a file of twenty that silently drops
 * the ones he has learned cannot be trusted to still be his file, and he may want
 * to see them again before the exam. What changes is that a long file hides them.
 */
export async function setLearned(id: string, learned: boolean): Promise<void> {
  const rows = await getKV<Mistake[]>(KEY, [])
  await setKV(
    KEY,
    (Array.isArray(rows) ? rows : []).map((row) => (row && row.id === id ? { ...row, learnedAt: learned ? Date.now() : undefined } : row)),
  )
}

/** Removes one record for good, for the entry he does not want in the file at all. */
export async function removeMistake(id: string): Promise<void> {
  const rows = await getKV<Mistake[]>(KEY, [])
  await setKV(KEY, (Array.isArray(rows) ? rows : []).filter((row) => row && row.id !== id))
}

/** The file as he reads it: newest first, and the learned ones only when asked for. */
export function visibleMistakes(rows: Mistake[], options: { showLearned: boolean; threshold?: number }): Mistake[] {
  const threshold = options.threshold ?? 10
  // Up to ten entries the whole file prints, learned ones included: hiding anything
  // from a page that fits on one screen makes him wonder what is missing.
  if (rows.length <= threshold) return rows
  return options.showLearned ? rows : rows.filter((row) => !row.learnedAt)
}

export async function clearMistakes(): Promise<void> {
  await setKV(KEY, [])
}

/** The file grouped the way he revises: by the section it came from. */
export function groupMistakes(rows: Mistake[]): Array<{ title: string; lectureId?: string; sectionId?: string; items: Mistake[] }> {
  const groups: Array<{ title: string; lectureId?: string; sectionId?: string; items: Mistake[] }> = []
  for (const row of rows) {
    const title = row.sectionTitle
      ? `${row.lectureTitle ? `${row.lectureTitle} · ` : ''}${row.sectionTitle}`
      : row.origin ?? ''
    const found = groups.find((group) => group.title === title)
    if (found) found.items.push(row)
    else groups.push({ title, lectureId: row.lectureId, sectionId: row.sectionId, items: [row] })
  }
  return groups
}
