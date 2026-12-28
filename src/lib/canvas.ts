/**
 * The one DOM element this app builds by hand: a canvas that a PDF page is drawn
 * on before OCR reads it.
 *
 * It lives in its own module because the source policy says nothing outside the
 * sanitizer touches the DOM. A canvas is not HTML and nothing is ever written into
 * it as markup, so the policy names this file and asserts that the only thing it
 * creates is a canvas.
 */
export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}
