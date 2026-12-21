/**
 * Open-redirect guard for the auth callback (?next=...).
 *
 * Only same-origin absolute paths are allowed. Rejected: absolute URLs, protocol-relative
 * "//evil.com", backslash variants browsers normalise to "//", encoded newlines/CR that
 * some proxies strip, and anything that does not start with a single "/".
 */
export function safeRedirectPath(target: string | null | undefined, fallback = '/'): string {
  if (!target) return fallback;
  let value = String(target);
  // Decode once so "%2F%2Fevil.com" and "%0d%0aLocation:" are judged as what they are.
  try {
    value = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (/[\u0000-\u001F\u007F]/.test(value)) return fallback;
  if (!value.startsWith('/')) return fallback;
  if (value.startsWith('//')) return fallback;
  if (value.startsWith('/\\')) return fallback;
  if (value.includes('\\')) return fallback;
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(value)) return fallback;
  try {
    const url = new URL(value, 'https://hub.invalid');
    if (url.origin !== 'https://hub.invalid') return fallback;
  } catch {
    return fallback;
  }
  return value;
}
