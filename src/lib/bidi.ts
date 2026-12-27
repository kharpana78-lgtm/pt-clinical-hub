/**
 * Bidi isolation for mixed Arabic and Latin text.
 *
 * The bidi algorithm decides where a Latin run sits inside an Arabic sentence,
 * and it does it by surrounding context: "في مصر لكل 100000: muscular dystrophy
 * 26.8" comes out with the number on the wrong side of its colon and the English
 * run split across the line. Isolating each Latin or numeric run in its own
 * element makes the run one unit, so the sentence reads in the order it was
 * written.
 *
 * Returns runs, not HTML: the caller renders them as elements, so nothing here
 * can inject markup into the page.
 */
// A run is a whole Latin phrase, spaces included: isolating one word at a time
// puts the words of "Neuromuscular junction disorders" in reverse order, because
// each isolated unit is then placed by the paragraph's direction.
const WORD = "[A-Za-z][A-Za-z0-9''’.\\-–_/&+()]*"
const RUN = new RegExp(`(${WORD}(?:\\s+${WORD})*|\\d+(?:[.,:/]\\d+)*%?)`, 'g')

export interface BidiRun {
  latin: boolean
  text: string
}

export function bidiRuns(text: string): BidiRun[] {
  const value = String(text ?? '')
  if (!value) return []
  const runs: BidiRun[] = []
  let last = 0
  for (const match of value.matchAll(RUN)) {
    const start = match.index ?? 0
    if (start > last) runs.push({ latin: false, text: value.slice(last, start) })
    runs.push({ latin: true, text: match[0] })
    last = start + match[0].length
  }
  if (last < value.length) runs.push({ latin: false, text: value.slice(last) })
  return runs
}
