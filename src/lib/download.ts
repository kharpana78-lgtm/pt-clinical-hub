/**
 * Downloads through an <a download> element rendered by React, so no component
 * touches `document` directly (source policy: DOM access stays in the sanitizer).
 */
export function triggerDownload(
  anchor: HTMLAnchorElement | null,
  filename: string,
  data: Blob | string,
  type = 'application/json',
): void {
  if (!anchor) return
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data
  const url = URL.createObjectURL(blob)
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
