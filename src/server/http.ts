/** Small response helpers. Every error path returns a generic body: no stack traces, no SQL, no upstream text. */

const BASE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...extraHeaders },
  });
}

export function problem(
  status: number,
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
  extraHeaders: Record<string, string> = {},
): Response {
  return jsonResponse({ error: { code, message, ...extra } }, status, extraHeaders);
}

export function methodNotAllowed(allowed: string[]): Response {
  return problem(405, 'method_not_allowed', 'Method not allowed', {}, { Allow: allowed.join(', ') });
}

export function getBearerToken(req: Request): string | null {
  const header = req.headers.get('authorization') ?? '';
  const match = /^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/.exec(header.trim());
  if (!match) return null;
  const token = match[1];
  if (token.length < 20 || token.length > 4096) return null;
  return token;
}

export function clientIp(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip');
  if (cf) return cf;
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}

/** Stable per-request id for correlating a client error with a server log line. */
export function requestId(req: Request): string {
  const incoming = req.headers.get('x-request-id');
  if (incoming && /^[A-Za-z0-9-]{8,64}$/.test(incoming)) return incoming;
  return crypto.randomUUID();
}

/**
 * Reject active markup at the trust boundary.
 * Workers have no DOM, so the server cannot rewrite HTML safely; it refuses it instead
 * and the render path sanitizes with an allowlist (src/security/sanitize.ts).
 */
const ACTIVE_MARKUP: Array<[string, RegExp]> = [
  ['script tag', /<\s*script/i],
  ['iframe tag', /<\s*iframe/i],
  ['object tag', /<\s*object/i],
  ['embed tag', /<\s*embed/i],
  ['base tag', /<\s*base/i],
  ['meta tag', /<\s*meta/i],
  ['link tag', /<\s*link/i],
  ['inline event handler', /\son[a-z]+\s*=/i],
  ['javascript: url', /javascript\s*:/i],
  ['vbscript: url', /vbscript\s*:/i],
  ['data:text/html url', /data\s*:\s*text\/html/i],
  ['css expression', /expression\s*\(/i],
];

export function findActiveMarkup(html: string): string | null {
  for (const [label, re] of ACTIVE_MARKUP) {
    if (re.test(html)) return label;
  }
  return null;
}
