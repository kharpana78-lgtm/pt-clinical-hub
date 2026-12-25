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
}

const HEADING_MAX_CHARS = 90

function looksLikeHeading(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > HEADING_MAX_CHARS) return false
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

/** Group page text into sections using heading-shaped lines, else fixed pages. */
export function sectionise(pages: PdfPage[]): PdfSection[] {
  const sections: PdfSection[] = []
  let current: PdfSection | null = null

  const flush = () => {
    if (current && current.text.trim()) sections.push(current)
    current = null
  }

  for (const page of pages) {
    const lines = page.text.split(/\r?\n/).map((line) => line.replace(/\s+$/, ''))
    for (const line of lines) {
      if (looksLikeHeading(line)) {
        flush()
        current = { id: `s${sections.length + 1}`, title: line.trim(), text: '', pages: [page.page] }
        continue
      }
      if (!current) {
        current = { id: `s${sections.length + 1}`, title: `Page ${page.page}`, text: '', pages: [page.page] }
      }
      current.text += `${line}\n`
      if (!current.pages.includes(page.page)) current.pages.push(page.page)
    }
  }
  flush()

  if (sections.length <= 1) {
    return pages
      .filter((page) => page.text.trim())
      .map((page, index) => ({ id: `s${index + 1}`, title: `Page ${page.page}`, text: page.text, pages: [page.page] }))
  }
  return sections
}

export async function extractPdf(file: File): Promise<ExtractedLecture> {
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
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s{2,}/g, ' ')
    pages.push({ page: i, text })
  }
  return { pageCount: doc.numPages, pages, sections: sectionise(pages) }
}
