import { getKV, setKV } from './storage'

/**
 * إخفاء الأسماء قبل ما النص يسيب الجهاز.
 *
 * His lecture decks carry the university's name and the lecturer's name on every
 * page, and the text of those pages goes to a model provider to be turned into a
 * pack. This replaces the names with neutral words on this device, before the
 * request leaves, and puts the real names back when the answer is shown. The list
 * lives in the same store as his lectures and never goes anywhere.
 *
 * What it does not do, and says so on the screen: it hides names, not content. The
 * lecture itself still leaves the device exactly as it is.
 */
export interface RedactionTerm {
  id: string
  /** The words to hide, as they appear in his files. */
  find: string
  /** What the model sees instead. */
  replace: string
}

export const REDACTION_ON = 'redact.on'
export const REDACTION_TERMS = 'redact.terms'

/** The list he starts with: the university and the lecturer named in his decks. */
export const DEFAULT_TERMS: RedactionTerm[] = [
  { id: 't1', find: 'Badr University College of Medicine', replace: 'الجامعة' },
  { id: 't2', find: 'Badr University', replace: 'الجامعة' },
  { id: 't3', find: 'BUC', replace: 'الجامعة' },
  { id: 't4', find: 'Dr. Doha Al - Afifi', replace: 'المحاضر' },
  { id: 't5', find: 'Dr. Doha', replace: 'المحاضر' },
]

export interface RedactionMap {
  /** placeholder → the words it stands for */
  [placeholder: string]: string
}

export async function readTerms(): Promise<RedactionTerm[]> {
  const stored = await getKV<RedactionTerm[]>(REDACTION_TERMS, [])
  if (Array.isArray(stored) && stored.length) return stored
  await setKV(REDACTION_TERMS, DEFAULT_TERMS)
  return DEFAULT_TERMS
}

export async function writeTerms(terms: RedactionTerm[]): Promise<void> {
  await setKV(REDACTION_TERMS, terms)
}

export async function readRedactionOn(): Promise<boolean> {
  const value = await getKV<boolean | null>(REDACTION_ON, null)
  return value === null ? true : value === true
}

export async function writeRedactionOn(on: boolean): Promise<void> {
  await setKV(REDACTION_ON, on)
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * One pattern per term, built so the term is found across a line break and
 * whatever spacing the PDF happened to produce: "Badr University\nCollege of
 * Medicine" is the same name as "Badr University College of Medicine", and a
 * lecturer's name split across two lines is still the lecturer's name.
 */
function patternFor(find: string): RegExp {
  const words = find
    .trim()
    .split(/\s+/)
    .map((word) => escapeRegExp(word).replace(/\\?\s+/g, '\\s+'))
  const body = words.join('[\\s\\u00a0]*')
  // Latin terms get a boundary on both ends so "BUC" does not eat "BUCKLE";
  // Arabic terms are matched as they are, because Arabic word boundaries are not
  // what a JavaScript \b means.
  const latin = /^[\x20-\x7e]+$/.test(find.trim())
  return latin ? new RegExp(`(^|[^A-Za-z0-9])(${body})(?=$|[^A-Za-z0-9])`, 'gi') : new RegExp(`(${body})`, 'g')
}

export interface Redacted {
  text: string
  map: RedactionMap
}

/**
 * Replaces every term with its placeholder and returns the map needed to put the
 * words back. Placeholders are numbered per term and kept identical across a
 * request, so the model can follow "الجامعة" from one line to the next.
 */
export function redact(text: string, terms: RedactionTerm[]): Redacted {
  const map: RedactionMap = {}
  if (!text) return { text: '', map }
  let out = text
  for (const term of terms) {
    const find = term.find.trim()
    if (find.length < 2) continue
    const placeholder = term.replace.trim() || '—'
    // The same placeholder for the same words, whatever their case in the file.
    map[placeholder] = find
    out = out.replace(patternFor(find), (match, before: string | undefined, body: string | undefined) => {
      const prefix = typeof before === 'string' ? before : ''
      const hit = typeof body === 'string' ? body : match
      // Keep the original capitalisation out of the way: the placeholder is what
      // the model reads, so it is always the same word.
      return `${prefix}${placeholder}`
    })
  }
  return { text: out, map }
}

/** Arabic letters, so a placeholder can be matched as a whole word and not as a prefix. */
const ARABIC = '\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF'

/**
 * One pattern for one placeholder, matched as a WHOLE word.
 *
 * This used to be `split(placeholder).join(original)`, which is not a word match at
 * all: the placeholder "المحاضر" is a prefix of the ordinary word "المحاضرة" (the
 * lecture), so a summary that said "يغطي هذا الجزء من المحاضرة المراحل الحركية" came
 * back as "من Dr. Dohaة المراحل الحركية" - the name pasted into the middle of an
 * Arabic word, with its last letter left dangling and the word that belonged there
 * gone. The reader gets a broken sentence and a lecturer's name in the wrong place.
 *
 * A placeholder now replaces only when it stands on its own: no Arabic letter before
 * it and none after it. The same rule as the redaction side, which already refuses
 * to eat "BUCKLE" when the term is "BUC".
 */
function restorePattern(placeholder: string): RegExp {
  const body = escapeRegExp(placeholder).replace(/\ /g, '\\s+')
  const arabic = new RegExp(`[${ARABIC}]`).test(placeholder)
  return arabic
    ? new RegExp(`(^|[^${ARABIC}])(${body})(?=$|[^${ARABIC}])`, 'g')
    : new RegExp(`(^|[^A-Za-z0-9])(${body})(?=$|[^A-Za-z0-9])`, 'gi')
}

/** Puts the real words back wherever a placeholder survived into the answer. */
export function restore(text: string, map: RedactionMap): string {
  if (!text) return text
  let out = text
  for (const [placeholder, original] of Object.entries(map)) {
    if (!placeholder) continue
    out = out.replace(restorePattern(placeholder), (_match, before: string | undefined) => `${before ?? ''}${original}`)
  }
  return out
}

/** The same two operations over every string field of a pack. */
export function restoreDeep<T>(value: T, map: RedactionMap): T {
  if (typeof value === 'string') return restore(value, map) as unknown as T
  if (Array.isArray(value)) return value.map((item) => restoreDeep(item, map)) as unknown as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = restoreDeep(item, map)
    return out as T
  }
  return value
}

/** How many terms would actually change this text - what the settings screen shows. */
export function countHits(text: string, terms: RedactionTerm[]): number {
  let hits = 0
  for (const term of terms) {
    const find = term.find.trim()
    if (find.length < 2) continue
    const matches = text.match(patternFor(find))
    hits += matches ? matches.length : 0
  }
  return hits
}
