import { looksLikeHeading } from './pdf'

/**
 * How the cram sheet lays out a pack: the key points under the source's own
 * headings, and the numbers pulled out of the pack without printing one twice.
 *
 * Both rules live here rather than in the page so they can be tested against a
 * real section's text: a sheet is printed and handed around, and a heading that
 * reads "reflex" or a number stated twice is exactly what a reader notices.
 */

/** The parts of a pack this sheet reads. Kept structural so a pack can be passed in whole. */
export interface SheetStudy {
  summary?: string
  keyPoints?: string[]
  practical?: string[]
  examPrediction?: string[]
  questions?: unknown[]
  tables?: unknown[]
}

// A number that carries a unit, a percentage, or three or more digits. The last
// case is what catches the epidemiological figures ("26.8 per 100000") that this
// material asks for, where the unit is a word in Arabic rather than a suffix.
const NUMBER_FACT =
  /(\d+(?:[.,]\d+)?\s?(?:%|°|º|degrees?|mm|cm|kg|mg|ml|sec|min|minutes?|hours?|days?|weeks?|months?|years?|Hz|Nm|reps?|sets?))/i
const BIG_NUMBER = /\d[\d.,]{2,}/

/** A line that stops mid-word is a cut answer, not a fact worth printing. */
export function looksCut(text: string): boolean {
  const value = text.trim()
  if (!value) return true
  if (/(?:^|\s)(?:ال|[A-Za-z\u0600-\u06FF])$/.test(value)) return true
  return false
}

/**
 * The key points under the source's own headings.
 *
 * Twelve long lines in one run is a wall, and it was the only part on the sheet
 * printed flat. The sheet now follows the source: each point is matched to the
 * source line it came from, and that line sits under one of the source's own
 * headings. A heading the source wrote is printed exactly as the source wrote it,
 * and a heading nothing came from is not printed at all - an empty heading over
 * no points is the same lie as an empty part.
 *
 * A source with no headings (the Electro section is one paragraph of bullets) is
 * grouped by its own recurring terms instead, and the heading there is the whole
 * term as the source spells it: "H reflex", never the "reflex" that a term match
 * left behind.
 */
const LATIN_TERM = /[A-Za-z][A-Za-z0-9-]{2,}/g

function latinTerms(text: string): string[] {
  return [...new Set((String(text).match(LATIN_TERM) ?? []).map((word) => word.toLowerCase()))]
}

/** The source's own headings, in the order the source prints them. */
function sourceHeadings(text: string): string[] {
  const out: string[] = []
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const trimmed = line.replace(/\s+/g, ' ').trim()
    if (trimmed.length < 3 || trimmed.length > 60) continue
    if (!looksLikeHeading(trimmed)) continue
    const named = trimmed.replace(/^#{1,6}\s*/, '')
    if (out.some((heading) => heading.toLowerCase() === named.toLowerCase())) continue
    out.push(named)
  }
  return out
}

/** Where each line of the source sits, and which heading it sits under. */
function sourceLines(text: string): Array<{ text: string; heading: string; terms: string[] }> {
  const lines: Array<{ text: string; heading: string; terms: string[] }> = []
  let heading = ''
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const trimmed = line.replace(/\s+/g, ' ').trim()
    if (!trimmed) continue
    if (trimmed.length <= 60 && looksLikeHeading(trimmed)) {
      // The PDF's text layer writes some headings with a leading "# ", and a group
      // heading printed as "# Measurements" reads like a note to self, not a title.
      heading = trimmed.replace(/^#{1,6}\s*/, '')
      continue
    }
    if (trimmed.length < 12) continue
    lines.push({ text: trimmed, heading, terms: latinTerms(trimmed) })
  }
  return lines
}

export function groupedPoints(points: string[], source: string): Array<{ heading: string; items: string[] }> {
  if (points.length < 4) return [{ heading: '', items: points }]
  // The source's own headings, when it has them.
  const headings = sourceHeadings(source)
  const lines = sourceLines(source)
  if (headings.length >= 2 && lines.length) {
    const groups = new Map<string, string[]>()
    const orphans: string[] = []
    for (const point of points) {
      const own = latinTerms(point)
      let best: { heading: string; score: number } | undefined
      for (const line of lines) {
        if (!line.heading) continue
        const score = line.terms.filter((term) => own.includes(term)).length
        if (!best || score > best.score) best = { heading: line.heading, score }
      }
      if (best && best.score > 0) groups.set(best.heading, [...(groups.get(best.heading) ?? []), point])
      else orphans.push(point)
    }
    const ordered = headings.filter((heading) => (groups.get(heading) ?? []).length > 0)
    if (ordered.length >= 2) {
      const out = ordered.map((heading) => ({ heading, items: groups.get(heading) ?? [] }))
      // A point that matches no source line is still his material, so it is not
      // dropped: it prints under the heading it is closest to, and if there is no
      // such heading it prints without one rather than under a wrong one.
      if (orphans.length) out[out.length - 1].items.push(...orphans)
      return out
    }
  }
  // No headings to follow: cluster by the terms the source keeps returning to.
  const groups: Array<{ heading: string; items: string[]; vocab: Set<string> }> = []
  for (const point of points) {
    const own = latinTerms(point)
    let target: { heading: string; items: string[]; vocab: Set<string> } | undefined = groups[groups.length - 1]
    if (target) {
      const shared = own.filter((term) => target!.vocab.has(term))
      if (!shared.length) target = undefined
      else for (const term of own) target.vocab.add(term)
    }
    if (!target) {
      target = { heading: '', items: [], vocab: new Set(own) }
      groups.push(target)
    }
    target.items.push(point)
  }
  // A cluster of one is a continuation, not a topic: it joins its neighbour.
  const merged: Array<{ heading: string; items: string[]; vocab: Set<string> }> = []
  for (const group of groups) {
    const previous = merged[merged.length - 1]
    if (group.items.length === 1 && previous) {
      previous.items.push(...group.items)
      for (const term of group.vocab) previous.vocab.add(term)
    } else merged.push(group)
  }
  if (merged.length < 2) return [{ heading: '', items: points }]
  const taken = new Set<string>()
  for (const group of merged) {
    const counts = new Map<string, number>()
    for (const item of group.items) for (const term of latinTerms(item)) counts.set(term, (counts.get(term) ?? 0) + 1)
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1])
    const pick = ranked.find(([term]) => !taken.has(term)) ?? ranked[0]
    if (!pick) continue
    taken.add(pick[0])
    // The whole term as the source spells it: a word that a longer term carries
    // ("reflex" inside "H reflex") prints with its modifier, never cut in half.
    const [term] = pick
    let label = ''
    for (const item of group.items) {
      const match = new RegExp(`(?:[A-Za-z]{1,4}\\s+)?${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').exec(item)
      if (!match) continue
      const source = headings.find((heading) => heading.toLowerCase().includes(term))
      label = source ?? match[0].replace(/\s+/g, ' ')
      break
    }
    group.heading = label || term
  }
  return merged.map((group) => ({ heading: group.heading, items: group.items }))
}

/**
 * The numbers worth pulling out of the pack, each printed once.
 *
 * This block is an extract of the numbers, not a second copy of the key points:
 * a number already stated above it is not printed again, because a sheet that says
 * the same thing twice wastes the one glance he has. It used to skip everything
 * above it and then showed no numbers block at all, so the rule is per number, not
 * per line: a line whose numbers are all already on the sheet is dropped, and a
 * line carrying a number that is not up there is kept.
 */
const NUMBER_TOKEN = /\d+(?:[.,]\d+)?/g

function numbersIn(text: string): string[] {
  return [...new Set((String(text ?? '').match(NUMBER_TOKEN) ?? []).map((value) => value.replace(',', '.')))]
}

export function numericFacts(study: SheetStudy, printed: string[], limit = 12): string[] {
  const source = [...(study.keyPoints ?? []), ...(study.practical ?? []), ...(study.examPrediction ?? [])]
  const above = new Set(printed.flatMap((line) => numbersIn(line)))
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of source) {
    const text = String(line ?? '').trim()
    if (!text || looksCut(text)) continue
    if (!NUMBER_FACT.test(text) && !BIG_NUMBER.test(text)) continue
    // An instruction is not a fact, but deleting it took the number with it: the
    // 1.5 ms threshold this section exists to teach was written as "ذكر القيمة
    // العتبة لفرق زمن الكمون (1.5 ms)" and the whole block disappeared. The value
    // is the reason the line is here, so the verb goes and the fact stays.
    const fact = text.replace(/^(?:ذكر|اذكر|عدد|عدّد|قارن|ناقش|حدد|حدّد|عرّف|اشرح|اكتب|بيّن|وضح|احسب|صنّف|راجع)\s+/, '')
    const numbers = numbersIn(fact)
    if (numbers.length && numbers.every((value) => above.has(value))) continue
    const key = fact.slice(0, 40).toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(fact.length > 200 ? `${fact.slice(0, 197).trimEnd()}...` : fact)
    if (out.length >= limit) break
  }
  return out
}

