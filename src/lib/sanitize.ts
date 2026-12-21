import DOMPurify from 'dompurify'

/**
 * Every string that comes from a user, an import or an API is sanitized before
 * it reaches the DOM. Rendering goes through React text nodes, so this is a
 * second line of defence on top of React's escaping - and it strips markup
 * entirely rather than allowing a subset.
 */
export function sanitizeText(input: string): string {
  if (!input) return ''
  return DOMPurify.sanitize(input, { ALLOWED_TAGS: [], ALLOWED_ATTR: [], KEEP_CONTENT: true })
}

/** Only http(s) links survive; javascript:, data: and friends are dropped. */
export function safeUrl(url?: string): string | undefined {
  if (!url) return undefined
  try {
    const parsed = new URL(url, typeof window === 'undefined' ? 'https://localhost' : window.location.href)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href
  } catch {
    return undefined
  }
  return undefined
}

/** Shorten a URL for display without breaking it. */
export function displayHost(url?: string): string {
  const safe = safeUrl(url)
  if (!safe) return ''
  try {
    return new URL(safe).host
  } catch {
    return ''
  }
}
