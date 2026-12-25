/*
 * Reading a scanned lecture.
 *
 * A scanned PDF has no text layer, so the page is rendered to a canvas and read
 * by Tesseract in a worker: the page stays responsive, progress is reported per
 * page, and the text is cached by the file's content hash so the same scan is
 * never read twice. Arabic and English are both loaded, because a PT handout
 * mixes them.
 */
import type { PdfPage } from './pdf'

const LANG = 'ara+eng'
const RENDER_SCALE = 2.0
const CACHE_DB = 'hub-ocr'
const CACHE_STORE = 'text'

async function openCache(): Promise<IDBDatabase | null> {
  try {
    return await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(CACHE_DB, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(CACHE_STORE)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } catch {
    return null
  }
}

async function readCached(hash: string): Promise<PdfPage[] | null> {
  const db = await openCache()
  if (!db) return null
  return new Promise((resolve) => {
    const tx = db.transaction(CACHE_STORE, 'readonly')
    const request = tx.objectStore(CACHE_STORE).get(hash)
    request.onsuccess = () => resolve((request.result as PdfPage[]) ?? null)
    request.onerror = () => resolve(null)
  })
}

async function writeCached(hash: string, pages: PdfPage[]): Promise<void> {
  const db = await openCache()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(CACHE_STORE, 'readwrite')
    tx.objectStore(CACHE_STORE).put(pages, hash)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}

export async function hashFile(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export interface OcrProgress {
  page: number
  total: number
  phase: 'init' | 'render' | 'read'
}

/**
 * Reads a scanned PDF page by page. A cached result returns immediately, which
 * is the case that matters: the same scan, uploaded again, costs nothing.
 */
export async function ocrPdf(
  file: File,
  options: { onProgress?: (progress: OcrProgress) => void; signal?: AbortSignal } = {},
): Promise<PdfPage[]> {
  const hash = await hashFile(file)
  const cached = await readCached(hash)
  if (cached) {
    options.onProgress?.({ page: cached.length, total: cached.length, phase: 'read' })
    return cached
  }

  const pdfjs = await import('pdfjs-dist')
  const workerSource = await import('pdfjs-dist/build/pdf.worker.min.mjs?raw')
  const blob = new Blob([workerSource.default], { type: 'text/javascript' })
  pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob)
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise

  options.onProgress?.({ page: 0, total: doc.numPages, phase: 'init' })
  const { createWorker } = await import('tesseract.js')
  const base = new URL('ocr/', document.baseURI).href
  const worker = await createWorker(LANG, 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: `${base}lang`,
    // The trained data we ship is uncompressed, so do not ask for .gz files.
    gzip: false,
    cacheMethod: 'none',
  })

  const pages: PdfPage[] = []
  try {
    for (let index = 1; index <= doc.numPages; index += 1) {
      if (options.signal?.aborted) break
      options.onProgress?.({ page: index, total: doc.numPages, phase: 'render' })
      const page = await doc.getPage(index)
      const viewport = page.getViewport({ scale: RENDER_SCALE })
      const canvas = document.createElement('canvas')
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('The browser refused a drawing surface for the page')
      await page.render({ canvasContext: context, viewport } as never).promise
      options.onProgress?.({ page: index, total: doc.numPages, phase: 'read' })
      const result = await worker.recognize(canvas)
      pages.push({ page: index, text: result.data.text.trim() })
    }
  } finally {
    await worker.terminate()
  }

  await writeCached(hash, pages)
  return pages
}
