/**
 * Lecture PDF -> text, with a guess at where sections start.
 *
 * Everything here runs in the browser: the file never leaves the device unless
 * the student asks the model for an explanation.
 */
export interface PdfPage {
  page: number
  text: string
}

export interface PdfSection {
  id: string
  title: string
  text: string
  pages: number[]
}

export interface ExtractedLecture {
  pageCount: number
  pages: PdfPage[]
  sections: PdfSection[]
  /** Pages whose text layer carried something a reader could study. */
  textPages: number
  /**
   * Pages with no text layer at all. They are pictures of words: nothing in them
   * reaches the model, so the pack cannot cover them however good the model is.
   * A deck of nineteen pages where six have text produces a pack about six pages,
   * and the reader has to be told that before they spend a request on it.
   */
  blankPages: number[]
}

const HEADING_MAX_CHARS = 90

function median(values: number[]): number {
  if (!values.length) return 10
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/**
 * A slide's learning objectives read like a heading - "By the end of the lecture
 * the candidate will be able to" - and the detector took them as one, so a deck
 * was named after its objectives instead of its subject.
 */
const NOT_A_HEADING =
  /will be able to|by the end of (this |the )?(lecture|chapter|session)|intended learning outcomes?|^objectives?\b/i

export function looksLikeHeading(line: string): boolean {
  if (line.startsWith('# ')) return true
  // A PDF's text layer is full of double spaces and non-breaking spaces, so every
  // test here runs on a line with its whitespace collapsed. Without that, the rule
  // that rejects a learning objective failed to match "By the end of the  lecture"
  // and the objective became the section's name.
  const trimmed = line.replace(/\s+/g, ' ').trim()
  if (!trimmed || trimmed.length > HEADING_MAX_CHARS) return false
  if (NOT_A_HEADING.test(trimmed)) return false
  // A row of numbers is a table row, not a title. Two sections of his big deck
  // were named "12 ... 12" and "2 ... 2" because any line starting with a digit
  // and a space counted as a heading, and one of them was the largest section in
  // the deck - so the slowest section to generate was named "12 12".
  if (!/[A-Za-z\u0600-\u06FF]/.test(trimmed)) return false
  if (/[.:;]$/.test(trimmed)) return false
  const words = trimmed.split(/\s+/)
  if (words.length > 12) return false
  if (/^\d+([.)-]\s|\s)/.test(trimmed)) return true
  if (/^(chapter|section|lecture|part|unit)\b/i.test(trimmed)) return true
  if (trimmed === trimmed.toUpperCase() && /[A-Z\u0600-\u06FF]/.test(trimmed) && words.length <= 10) return true
  // Title case with no sentence punctuation is a decent heading signal.
  const capitalised = words.filter((w) => /^[A-Z\u0600-\u06FF]/.test(w)).length
  return words.length <= 8 && capitalised >= Math.ceil(words.length * 0.6)
}

/**
 * A section has no business being longer than this. A run of pages with no
 * detected heading used to become one section of whatever length it was - 14
 * pages and 41,000 characters in one case - which is a quarter of an hour of
 * generation from a single press.
 */
export const MAX_SECTION_CHARS = 8000

/**
 * Lines that repeat across pages are slide furniture: page numbers, the course
 * name, a running footer. They were detected as headings, so sections were named
 * "Months Year" and "Calf Girth", and the merge wrote those titles into the body,
 * which put the same footer inside the text the model is told to work from.
 */
function furnitureLines(pages: PdfPage[]): Set<string> {
  const counts = new Map<string, number>()
  for (const page of pages) {
    const seen = new Set<string>()
    for (const raw of page.text.split(/\r?\n/)) {
      const line = raw.trim().replace(/\s+/g, ' ')
      if (!line || line.length > 60 || seen.has(line)) continue
      seen.add(line)
      counts.set(line, (counts.get(line) ?? 0) + 1)
    }
  }
  const threshold = Math.max(3, Math.ceil(pages.length * 0.5))
  const repeated = new Set([...counts.entries()].filter(([, count]) => count >= threshold).map(([line]) => line))

  // A footer or a running header does not have to be on every page to be
  // furniture: anything that keeps turning up in the first two or last two lines
  // of a page is a position, not a title. That is the rule the repetition count
  // alone missed - the university's name on a third of the slides was still being
  // taken as a section heading.
  const edgeCounts = new Map<string, number>()
  for (const page of pages) {
    const lines = page.text
      .split(/\r?\n/)
      .map((line) => normaliseLine(line))
      .filter(Boolean)
    if (!lines.length) continue
    const edges = new Set([...lines.slice(0, 2), ...lines.slice(-2)])
    for (const line of edges) {
      if (line.length > 60) continue
      edgeCounts.set(line, (edgeCounts.get(line) ?? 0) + 1)
    }
  }
  for (const [line, count] of edgeCounts) {
    if (count >= Math.max(3, Math.ceil(pages.length * 0.25))) repeated.add(line)
  }
  return repeated
}

const normaliseLine = (line: string): string => line.trim().replace(/\s+/g, ' ')

/** Splits anything still too long at page boundaries, so no section exceeds the cap. */
function capSections(sections: PdfSection[], pages: PdfPage[]): PdfSection[] {
  const byPage = new Map(pages.map((page) => [page.page, page.text]))
  const out: PdfSection[] = []
  for (const section of sections) {
    if (section.text.length <= MAX_SECTION_CHARS) {
      out.push(section)
      continue
    }
    let buffer = ''
    let bufferPages: number[] = []
    const flush = () => {
      if (!buffer.trim()) return
      const range = bufferPages.length ? ` (${bufferPages[0]}-${bufferPages[bufferPages.length - 1]})` : ''
      out.push({ id: '', title: `${section.title.slice(0, 64)}${range}`, text: buffer, pages: [...bufferPages] })
      buffer = ''
      bufferPages = []
    }
    for (const pageNumber of section.pages) {
      let text = byPage.get(pageNumber) ?? ''
      if (buffer && buffer.length + text.length > MAX_SECTION_CHARS) flush()
      // One dense table page can be over the cap on its own, so the page itself is
      // cut at a word boundary rather than allowed through at 8,332 characters.
      while (text.length > MAX_SECTION_CHARS) {
        const window = text.slice(0, MAX_SECTION_CHARS)
        const breakAt = Math.max(window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf(' '))
        const cut = breakAt > MAX_SECTION_CHARS * 0.5 ? breakAt + 1 : MAX_SECTION_CHARS
        buffer += text.slice(0, cut)
        text = text.slice(cut)
        flush()
      }
      buffer += text
      bufferPages.push(pageNumber)
    }
    flush()
  }
  return out.map((section, index) => ({ ...section, id: `s${index + 1}` }))
}

/** One section per slide, titled by the first heading on it when there is one. */
function perPageSections(pages: PdfPage[], furniture: Set<string> = new Set()): PdfSection[] {
  return pages
    .filter((page) => page.text.trim())
    .map((page, index) => {
      const heading = page.text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line && looksLikeHeading(line) && !furniture.has(normaliseLine(line)))
      return {
        id: `s${index + 1}`,
        title: cleanSectionTitle((heading ?? `Page ${page.page}`).replace(/^#{1,6}\s*/, '')),
        text: page.text,
        pages: [page.page],
      }
    })
}

/**
 * Re-splits sections that were stored before the splitter was fixed.
 *
 * The old merge folded a whole deck into one section, and the text is still there
 * even though the page boundaries were merged away - so a lecture he already has
 * can be repaired in place. Re-uploading must never be the answer.
 */
export function resplitStoredSections(sections: PdfSection[]): PdfSection[] {
  const out: PdfSection[] = []
  for (const section of sections) {
    const text = section.text ?? ''
    if (text.length <= MAX_SECTION_CHARS) {
      out.push(section)
      continue
    }
    let buffer = ''
    const pieces: string[] = []
    const flush = () => {
      if (buffer.trim()) pieces.push(buffer.trim())
      buffer = ''
    }
    for (const line of text.split(/\r?\n/)) {
      const heading = looksLikeHeading(line)
      if (heading && buffer.trim().length > MAX_SECTION_CHARS * 0.35) flush()
      if (buffer.length + line.length + 1 > MAX_SECTION_CHARS) flush()
      buffer += `${line}\n`
    }
    flush()
    pieces.forEach((piece) => {
      // No inherited name: a piece of a long section is about whatever its own
      // text says, and a name taken from the parent puts the wrong title on nine
      // sections out of ten. The display function names it from the piece itself.
      out.push({ id: '', title: '', text: piece, pages: section.pages })
    })
  }
  return out.map((section, index) => ({ ...section, id: `s${index + 1}` }))
}

/** Group page text into sections using heading-shaped lines, else fixed pages. */
export function sectionise(pages: PdfPage[]): PdfSection[] {
  const furniture = furnitureLines(pages)
  const isHeading = (line: string) => looksLikeHeading(line) && !furniture.has(normaliseLine(line))
  const sections: PdfSection[] = []
  let current: PdfSection | null = null

  const flush = () => {
    if (current && current.text.trim()) sections.push(current)
    current = null
  }

  for (const page of pages) {
    const lines = page.text.split(/\r?\n/).map((line) => line.replace(/\s+$/, ''))
    for (const line of lines) {
      if (isHeading(line)) {
        flush()
        // The heading line stays in the section's text as well as in its title.
        // Consuming it left a merged section with only its first heading: this
        // deck's four pages hold "Measurements" and "USES", the section kept the
        // first as its title and the second vanished, so the print sheet had
        // nothing to head its second half with. The heading is part of what the
        // section says, and the model reads it as structure rather than as prose.
        const headingLine = furniture.has(normaliseLine(line)) ? '' : `${line}\n`
        current = { id: `s${sections.length + 1}`, title: cleanSectionTitle(line), text: headingLine, pages: [page.page] }
        continue
      }
      if (!current) {
        current = { id: `s${sections.length + 1}`, title: `Page ${page.page}`, text: '', pages: [page.page] }
      }
      // Furniture is dropped rather than fed to the model as if it were content.
      if (!furniture.has(normaliseLine(line))) current.text += `${line}\n`
      if (!current.pages.includes(page.page)) current.pages.push(page.page)
    }
  }
  flush()

  // A slide deck carries about sixty words a page, and the merge rule below folds
  // anything under 120 words into its neighbour - so a deck of slides merged until
  // it hit the word cap and the whole lecture became one section. One section per
  // slide instead: that is the unit he reads, the unit he generates, and the unit
  // that costs about five requests rather than fifty.
  const wordsPerPage = pages.map((page) => page.text.split(/\s+/).filter(Boolean).length)
  const looksLikeSlides = median(wordsPerPage) < MIN_SECTION_WORDS
  // A slide deck used to become one section because the merge had no upper bound.
  // One page per section fixed that and overshot the other way: the nine parts are
  // asked in five pairs, so a page-per-section deck costs five requests a page. The
  // section is now topic-sized - pages merged under one heading while they stay
  // under the character cap - which keeps the fixed cost per section low.
  void looksLikeSlides
  if (sections.length <= 1) {
    return capSections(
      pages
        .filter((page) => page.text.trim())
        .map((page, index) => ({ id: `s${index + 1}`, title: `Page ${page.page}`, text: page.text, pages: [page.page] })),
      pages,
    )
  }
  return capSections(mergeSmallSections(sections), pages)
}

const MIN_SECTION_WORDS = 120
const MAX_MERGED_WORDS = 1800

/**
 * A deck with a heading on every slide would otherwise produce one section per
 * slide. Small neighbours are folded into the section before them, up to a
 * readable size, so a 300-page deck becomes a handful of study units instead of
 * three hundred.
 */
export function mergeSmallSections(sections: PdfSection[]): PdfSection[] {
  const merged: PdfSection[] = []
  for (const section of sections) {
    const words = section.text.split(/\s+/).filter(Boolean).length
    const previous = merged[merged.length - 1]
    const previousWords = previous ? previous.text.split(/\s+/).filter(Boolean).length : 0
    if (
      previous &&
      (words < MIN_SECTION_WORDS || previousWords < MIN_SECTION_WORDS) &&
      previousWords + words <= MAX_MERGED_WORDS &&
      previous.text.length + section.text.length <= MAX_SECTION_CHARS
    ) {
      // The neighbour's title is not content. Writing it into the body is how a
      // footer ended up repeated eleven times inside the text the model reads.
      previous.text = `${previous.text.trim()}\n${section.text}`.trim()
      previous.pages = Array.from(new Set([...previous.pages, ...section.pages]))
      continue
    }
    merged.push({ ...section })
  }
  return merged.map((section, index) => ({ ...section, id: `s${index + 1}` }))
}

export class NoTextLayerError extends Error {
  constructor(public readonly pageCount: number) {
    super('This PDF has no text layer, so it has to be read as images first')
    this.name = 'NoTextLayerError'
  }
}

export async function extractPdf(
  file: File,
  options: { onProgress?: (page: number, total: number) => void } = {},
): Promise<ExtractedLecture> {
  const pdfjs = await import('pdfjs-dist')
  // The worker is inlined as text and started from a blob URL: that keeps the
  // single-file build (iPad, opened from Files) working with no server and no
  // second request.
  const workerSource = await import('pdfjs-dist/build/pdf.worker.min.mjs?raw')
  const blob = new Blob([workerSource.default], { type: 'text/javascript' })
  pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob)

  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const pages: PdfPage[] = []
  let characters = 0
  for (let i = 1; i <= doc.numPages; i += 1) {
    options.onProgress?.(i, doc.numPages)
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    // Rebuild lines from the text geometry: pdf.js gives items in reading order
    // but with no line breaks, and section detection needs the line structure.
    interface Piece { str: string; x: number; y: number; size: number }
    const pieces: Piece[] = []
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue
      pieces.push({ str: item.str, x: item.transform[4], y: item.transform[5], size: Math.abs(item.transform[3]) || item.height || 10 })
    }
    const rows = new Map<number, Piece[]>()
    for (const piece of pieces) {
      const key = Math.round(piece.y / 3) * 3
      const row = rows.get(key) ?? []
      row.push(piece)
      rows.set(key, row)
    }
    const lines = [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, row]) => {
        row.sort((a, b) => a.x - b.x)
        return row.map((piece) => piece.str).join(' ').replace(/\s{2,}/g, ' ').trim()
      })
      .filter(Boolean)
    // A line set larger than the body text is a heading candidate.
    const bodySize = median(pieces.map((piece) => piece.size))
    const orderedRows = [...rows.entries()].sort((a, b) => b[0] - a[0])
    const text = lines
      .map((line, index) => {
        const row = orderedRows[index]?.[1] ?? []
        const lineSize = row.length ? Math.max(...row.map((piece) => piece.size)) : bodySize
        return lineSize > bodySize * 1.12 ? `# ${line}` : line
      })
      .join('\n')
    characters += text.replace(/\s/g, '').length
    pages.push({ page: i, text })
  }
  // Scanned slides carry images, not text. Twenty characters a page across the
  // document means there is nothing to read, and OCR is the only way in.
  if (pages.length && characters / pages.length < 20) throw new NoTextLayerError(pages.length)
  // Per page, not per document: a slide deck usually has a few pages of real text
  // and a lot of images, and an average hides exactly that.
  const blankPages = pages.filter((page) => page.text.replace(/\s/g, '').length < 20).map((page) => page.page)
  return {
    pageCount: doc.numPages,
    pages,
    sections: sectionise(pages),
    textPages: pages.length - blankPages.length,
    blankPages,
  }
}

/**
 * A heading a person would print.
 *
 * Parsed titles were taken from the first line of a section, and a first line is
 * often a bullet or the middle of a sentence: a real sheet came out titled
 * " Latency: The H reflex with the shortest latency is measured and", with the
 * source's bullet character rendering as an empty box. A title is a label, so the
 * bullet and symbol characters go, a colon ends it when there is one, and a line
 * that is plainly prose falls back to the section's position.
 */
/**
 * The heading a section prints under.
 *
 * A multi-page section that the splitter opened on a page boundary was stored as
 * "Page 1", and that became the print sheet's heading - a sheet with no title,
 * because "Page 1" names the PDF, not the topic. The stored title is used whenever
 * it says something; when it is only a page number, the section's own first
 * heading names it, and the first line of its text is the last resort.
 */
export function sectionHeading(section: { title?: string; text?: string }, index?: number): string {
  const raw = String(section.title ?? '').replace(/^#{1,6}\s*/, '').trim()
  const fallback = typeof index === 'number' ? `القسم ${index + 1}` : 'قسم'
  const placeholder = !raw || /^page\s*\d+$/i.test(raw) || /^\d+$/.test(raw)
  if (!placeholder) return cleanSectionTitle(raw, index)
  const lines = String(section.text ?? '')
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 3)
  for (const line of lines) {
    if (!looksLikeHeading(line)) continue
    const named = cleanSectionTitle(line, index)
    if (named && named !== fallback && named !== 'قسم' && !/^page\s*\d+$/i.test(named)) return named
  }
  for (const line of lines) {
    const named = cleanSectionTitle(line, index)
    if (named && named !== fallback && named !== 'قسم') return named
  }
  return cleanSectionTitle(raw, index)
}

export function cleanSectionTitle(raw: string, index?: number): string {
  const fallback = typeof index === 'number' ? `القسم ${index + 1}` : 'قسم'
  let text = String(raw ?? '')
    // Private-use glyphs (symbol fonts) and bullets, wherever they sit.
    .replace(/[\uE000-\uF8FF]/g, ' ')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/[•▪◦‣·∙●○■□◆◇►▶→–—*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return fallback
  // A colon is the boundary a heading uses: keep the label, drop the sentence.
  const colon = text.search(/[:：]/)
  if (colon >= 3 && colon <= 48) {
    const head = text.slice(0, colon).trim()
    if (head) return head
  }
  // A full stop ends it.
  const stop = text.search(/[.!?؟؛]/)
  if (stop >= 3 && stop <= 64) text = text.slice(0, stop).trim()
  // Prose, not a heading: more than ten words with no label shape.
  if (text.split(' ').length > 10) return fallback
  if (text.length > 64) {
    const cut = text.slice(0, 64)
    const space = cut.lastIndexOf(' ')
    text = (space > 24 ? cut.slice(0, space) : cut).trim()
  }
  return text || fallback
}
