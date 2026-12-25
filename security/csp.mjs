/**
 * Single source of truth for the Content-Security-Policy and the security header set.
 *
 * Imported by:
 *   - scripts/gen-headers.mjs   -> writes public/_headers (Cloudflare Pages) + public/csp-meta.html (GitHub Pages fallback)
 *   - functions/_middleware.ts  -> sets the same headers on dynamic responses
 *   - tests/csp.test.ts         -> asserts the shipped files match this module
 *
 * Rule: never hand-edit public/_headers. Run `npm run headers`.
 */

/** Directives, in emission order. */
export const CSP_DIRECTIVES = {
  'default-src': ["'none'"],
  // No 'unsafe-inline', no 'unsafe-eval', no data: scripts. 'wasm-unsafe-eval'
  // is required for the on-device OCR reader (Tesseract compiles its decoder to
  // WebAssembly); it allows WebAssembly only, not JavaScript eval.
  // Vite emits external module scripts; index.html must contain no inline <script>.
  'script-src': ["'self'", "'wasm-unsafe-eval'"],
  // Inline event handlers (onclick=) and javascript: URLs are blocked outright.
  'script-src-attr': ["'none'"],
  // 'unsafe-inline' is required for style attributes set by the UI layer and by
  // framer-motion/radix-style animation libraries. Style injection is a far weaker
  // primitive than script injection; see docs/owasp-2025-map.md A02 for the upgrade path.
  'style-src': ["'self'", "'unsafe-inline'"],
  'style-src-attr': ["'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:', 'https://*.supabase.co'],
  'font-src': ["'self'"],
  'media-src': ["'self'", 'blob:', 'https://*.supabase.co'],
  // 3D anatomy viewer / PDF workers are bundled same-origin.
  'worker-src': ["'self'", 'blob:'],
  'child-src': ["'self'", 'blob:'],
  // Search is proxied server-side, so the browser never talks to PubMed/Europe PMC/PEDro.
  'connect-src': ["'self'", 'https://*.supabase.co', 'wss://*.supabase.co'],
  'manifest-src': ["'self'"],
  'frame-src': ["'none'"],
  'frame-ancestors': ["'none'"],
  'object-src': ["'none'"],
  'base-uri': ["'none'"],
  'form-action': ["'self'"],
  'upgrade-insecure-requests': [],
  // Not supported in <meta>; harmless in a header. Leave empty when unused.
  'report-uri': ['/api/csp-report'],
};

/** Directives that browsers ignore inside a <meta http-equiv> tag. */
export const META_UNSUPPORTED = new Set([
  'frame-ancestors',
  'report-uri',
  'report-to',
  'sandbox',
]);

/** Optional, opt-in: breaks React's innerHTML usage until a Trusted Types policy is wired. */
export const TRUSTED_TYPES_DIRECTIVE = "require-trusted-types-for 'script'";

/**
 * Serialize the policy.
 * @param {{includeReportUri?: boolean, trustedTypes?: boolean}} [opts]
 */
export function buildCsp(opts = {}) {
  const { includeReportUri = true, trustedTypes = false } = opts;
  const parts = [];
  for (const [name, values] of Object.entries(CSP_DIRECTIVES)) {
    if (name === 'report-uri' && !includeReportUri) continue;
    parts.push(values.length ? `${name} ${values.join(' ')}` : name);
  }
  if (trustedTypes) parts.push(TRUSTED_TYPES_DIRECTIVE);
  return parts.join('; ');
}

/** The same policy minus directives that a <meta> tag cannot enforce. */
export function buildMetaCsp(opts = {}) {
  return buildCsp({ ...opts, includeReportUri: false })
    .split('; ')
    .filter((d) => !META_UNSUPPORTED.has(d.split(' ')[0]))
    .join('; ');
}

/** Full response header set. Cloudflare Pages `_headers` cannot scope headers per-method. */
export const SECURITY_HEADERS = {
  'Content-Security-Policy': buildCsp(),
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Deny every powerful feature the app does not use. Voice input uses the mic, so
  // microphone=(self) is granted deliberately; everything else is off.
  'Permissions-Policy': [
    'accelerometer=()',
    'ambient-light-sensor=()',
    'autoplay=(self)',
    'battery=()',
    'camera=()',
    'display-capture=()',
    'geolocation=()',
    'gyroscope=()',
    'magnetometer=()',
    'microphone=(self)',
    'midi=()',
    'payment=()',
    'usb=()',
    'xr-spatial-tracking=()',
    'browsing-topics=()',
    'interest-cohort=()',
  ].join(', '),
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
  // Legacy auditor only creates new attack surface; modern browsers ignore it.
  'X-XSS-Protection': '0',
  // NOTE: Cross-Origin-Embedder-Policy is intentionally absent. `require-corp`
  // breaks third-party images/assets and `credentialless` still surprises media.
  // Add it only if you need SharedArrayBuffer (see docs/owasp-2025-map.md A02).
};
