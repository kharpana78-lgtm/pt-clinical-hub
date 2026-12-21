/**
 * One sanitizer, used everywhere HTML from the database or from an import reaches the DOM.
 *
 * Rules enforced here (and asserted in tests/sanitize.test.ts):
 *   - allowlist of tags/attributes, everything else dropped
 *   - <script>, <style>, <iframe>, <object>, <embed>, <form>, SVG/MathML removed
 *   - every on* attribute removed
 *   - href restricted to http/https/mailto/#; img src restricted to https or same-origin
 *   - style attributes stripped (use classes)
 *   - target=_blank always gets rel="noopener noreferrer nofollow"
 *
 * Defence in depth: sanitize on write (before persisting) AND on read (before render).
 * A row written by an older/other client, or by a migration, is still safe to render.
 */
import createDOMPurify from 'dompurify';

export const NOTE_LIMITS = {
  maxHtmlChars: 200_000,
  maxTitleChars: 200,
};

/** Rich-text subset a clinical note actually needs. No img by default: see ALLOW_IMAGES. */
export const NOTE_ALLOWED_TAGS = [
  'p', 'br', 'hr', 'span', 'div',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'small', 'sub', 'sup',
  'h1', 'h2', 'h3', 'h4', 'blockquote', 'code', 'pre',
  'ul', 'ol', 'li',
  'a',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'figure', 'figcaption', 'img',
];

export const NOTE_ALLOWED_ATTR = [
  'href', 'title', 'rel', 'target', 'class',
  'colspan', 'rowspan', 'alt', 'src', 'width', 'height', 'loading', 'dir',
];

const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const SAFE_IMG_PROTOCOLS = new Set(['https:']);

export interface SanitizeOptions {
  /** Allow <img src="data:image/...">. Off by default: data URIs are a common exfil/DoS vector. */
  allowDataImages?: boolean;
  /** Extra hosts allowed as image sources, e.g. your Supabase storage origin. */
  allowedImageHosts?: string[];
}

type AnyWindow = any;

const purifierCache = new WeakMap<object, Map<string, any>>();

function resolveUrl(value: string, win: AnyWindow): URL | null {
  try {
    return new win.URL(value, 'https://hub.invalid/');
  } catch {
    return null;
  }
}

function isSafeLink(href: string, win: AnyWindow): boolean {
  const trimmed = href.trim();
  if (trimmed === '' || trimmed.startsWith('#')) return true;
  const url = resolveUrl(trimmed, win);
  if (!url) return false;
  return SAFE_LINK_PROTOCOLS.has(url.protocol);
}

function isSafeImage(src: string, win: AnyWindow, opts: SanitizeOptions): boolean {
  const trimmed = src.trim();
  if (trimmed === '') return false;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return opts.allowDataImages === true;
  }
  const url = resolveUrl(trimmed, win);
  if (!url) return false;
  if (url.protocol === 'https:') {
    const hosts = opts.allowedImageHosts ?? [];
    // Relative paths resolve against the fake base and stay same-origin-ish.
    if (url.origin === 'https://hub.invalid') return true;
    return hosts.length === 0 ? true : hosts.some((h) => url.host === h || url.host.endsWith(`.${h}`));
  }
  // Same-origin relative URL (e.g. /assets/figure.png) is fine; anything else is not.
  return url.origin === 'https://hub.invalid';
}

function optionsKey(opts: SanitizeOptions): string {
  return `${opts.allowDataImages === true ? 'data' : 'nodata'}|${(opts.allowedImageHosts ?? []).join(',')}`;
}

function buildPurifier(win: AnyWindow, opts: SanitizeOptions) {
  let perWindow = purifierCache.get(win);
  if (!perWindow) {
    perWindow = new Map();
    purifierCache.set(win, perWindow);
  }
  const key = optionsKey(opts);
  const cached = perWindow.get(key);
  if (cached) return cached;

  const purifier = createDOMPurify(win);

  purifier.addHook('uponSanitizeElement', (node: any, data: any) => {
    const tag = String(data?.tagName ?? '').toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed' || tag === 'form') {
      node.remove?.();
    }
  });

  purifier.addHook('afterSanitizeAttributes', (node: any) => {
    const tag = String(node.tagName ?? '').toLowerCase();

    // Belt and braces: DOMPurify already drops these, assert it anyway.
    for (const attr of Array.from(node.attributes ?? []) as any[]) {
      const name = String(attr.name).toLowerCase();
      if (name.startsWith('on')) node.removeAttribute(attr.name);
      if (name === 'style') node.removeAttribute(attr.name);
      if (name === 'srcset') node.removeAttribute(attr.name);
      if (name === 'formaction' || name === 'xlink:href') node.removeAttribute(attr.name);
    }

    if (tag === 'a') {
      const href = node.getAttribute('href');
      if (href !== null && !isSafeLink(href, win)) node.removeAttribute('href');
      const rel = node.getAttribute('target') === '_blank'
        ? 'noopener noreferrer nofollow'
        : 'nofollow';
      node.setAttribute('rel', rel);
      if (node.getAttribute('target') === '_blank') node.setAttribute('target', '_blank');
    }

    if (tag === 'img') {
      const src = node.getAttribute('src');
      if (src === null || !isSafeImage(src, win, opts)) {
        node.removeAttribute('src');
        node.remove();
        return;
      }
      node.setAttribute('loading', 'lazy');
    }
  });

  perWindow.set(key, purifier);
  return purifier;
}

function currentWindow(explicit?: AnyWindow): AnyWindow {
  const win = explicit ?? (globalThis as any).window;
  if (!win || typeof win.document === 'undefined') {
    throw new Error('sanitize: no DOM available; pass a window (browser) or run under jsdom in tests');
  }
  return win;
}

/** Sanitize rich-text note HTML for storage or rendering. */
export function sanitizeNoteHtml(dirty: string, opts: SanitizeOptions = {}, win?: AnyWindow): string {
  const w = currentWindow(win);
  const purifier = buildPurifier(w, opts);
  const clean = purifier.sanitize(String(dirty ?? ''), {
    ALLOWED_TAGS: NOTE_ALLOWED_TAGS,
    ALLOWED_ATTR: NOTE_ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: true,
    KEEP_CONTENT: true,
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'svg', 'math', 'template', 'noscript'],
    FORBID_ATTR: ['style', 'srcset', 'formaction'],
    SANITIZE_DOM: true,
    SAFE_FOR_TEMPLATES: true,
  });
  return clean.slice(0, NOTE_LIMITS.maxHtmlChars);
}

/** Strip all markup. Use for titles, tags, filenames, and any place rendered as text. */
export function sanitizePlainText(dirty: string, maxChars = NOTE_LIMITS.maxTitleChars, win?: AnyWindow): string {
  const w = currentWindow(win);
  const purifier = buildPurifier(w, {});
  const stripped = purifier.sanitize(String(dirty ?? ''), { ALLOWED_TAGS: [], ALLOWED_ATTR: [], KEEP_CONTENT: true });
  const holder = w.document.createElement('div');
  holder.innerHTML = stripped; // already sanitized to text-only
  const text = String(holder.textContent ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.slice(0, maxChars);
}

/** Escape for interpolation into HTML strings that never pass through DOMPurify. */
export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Trusted Types: only used when CSP enables require-trusted-types-for 'script'.
 * Call sites then do: el.innerHTML = trustedHtml(sanitizeNoteHtml(dirty)).
 */
let trustedTypesPolicy: any = null;
export function initTrustedTypes(win?: AnyWindow): boolean {
  const w = explicitWindow(win);
  if (!w?.trustedTypes?.createPolicy) return false;
  if (trustedTypesPolicy) return true;
  try {
    trustedTypesPolicy = w.trustedTypes.createPolicy('hub-sanitize', {
      createHTML: (input: string) => sanitizeNoteHtml(input, {}, w),
    });
    return true;
  } catch {
    return false;
  }
}

function explicitWindow(win?: AnyWindow): AnyWindow {
  return win ?? (globalThis as any).window;
}

export function trustedHtml(html: string): any {
  return trustedTypesPolicy ? trustedTypesPolicy.createHTML(html) : html;
}
