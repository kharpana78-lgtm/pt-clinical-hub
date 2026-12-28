import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CSP_DIRECTIVES,
  META_UNSUPPORTED,
  SECURITY_HEADERS,
  buildCsp,
  buildMetaCsp,
} from '../../security/csp.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const headersFile = readFileSync(join(root, 'public/_headers'), 'utf8');
const metaFile = readFileSync(join(root, 'public/csp-meta.html'), 'utf8');

function parseHeaderBlocks(source: string): Record<string, Record<string, string>> {
  const blocks: Record<string, Record<string, string>> = {};
  let current: string | null = null;
  for (const rawLine of source.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!line.startsWith(' ') && !line.startsWith('\t')) {
      current = line.trim();
      blocks[current] = {};
      continue;
    }
    if (!current) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    blocks[current][line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return blocks;
}

const blocks = parseHeaderBlocks(headersFile);
const globalHeaders = blocks['/*'] ?? {};
const csp = globalHeaders['Content-Security-Policy'] ?? '';

function directive(name: string): string[] {
  const part = csp.split(';').map((s) => s.trim()).find((s) => s === name || s.startsWith(`${name} `));
  return part ? part.split(/\s+/).slice(1) : [];
}

describe('Content-Security-Policy', () => {
  it('is emitted for every path and matches the single source of truth', () => {
    expect(globalHeaders['Content-Security-Policy']).toBe(buildCsp());
    expect(blocks['/*']).toBeDefined();
  });

  it('blocks inline and eval script', () => {
    const scriptSrc = directive('script-src');
    // 'wasm-unsafe-eval' is deliberate and it is the only addition: the on-device
    // OCR reader is Tesseract, whose decoder is WebAssembly, and WebAssembly cannot
    // compile under a policy that omits it. It permits WebAssembly only - not
    // JavaScript eval, and not inline script - so the two bans below stay.
    expect(scriptSrc).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc.some((v) => v.includes('data:'))).toBe(false);
    // Nothing else may be added to this directive without failing here.
    expect(scriptSrc.length).toBe(2);
  });

  it('keeps the WebAssembly permission for the OCR reader only', () => {
    // The permission exists because a shipped feature needs it, and that feature is
    // the scanner. If OCR ever stops using Tesseract, this test should fail so the
    // directive is narrowed in the same change.
    const ocr = readFileSync(join(root, 'src/lib/ocr.ts'), 'utf8');
    expect(ocr).toContain("import('tesseract.js')");
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies['tesseract.js']).toBeTruthy();
  });

  it('blocks inline event handler attributes outright', () => {
    expect(directive('script-src-attr')).toEqual(["'none'"]);
  });

  it('locks down the dangerous directives', () => {
    expect(directive('default-src')).toEqual(["'none'"]);
    expect(directive('object-src')).toEqual(["'none'"]);
    expect(directive('base-uri')).toEqual(["'none'"]);
    expect(directive('frame-ancestors')).toEqual(["'none'"]);
    expect(directive('frame-src')).toEqual(["'none'"]);
    expect(directive('form-action')).toEqual(["'self'"]);
  });

  it('allows only same-origin, Supabase API and Supabase realtime connections', () => {
    const connect = directive('connect-src');
    expect(connect).toContain("'self'");
    expect(connect).toContain('https://*.supabase.co');
    expect(connect).toContain('wss://*.supabase.co');
    // Literature search goes through /api/search, never straight from the browser.
    expect(connect.some((v) => /ncbi|ebi\.ac\.uk|pedro/i.test(v))).toBe(false);
    expect(connect).not.toContain('*');
  });

  it('has no wildcard script or object source anywhere', () => {
    for (const [name, values] of Object.entries(CSP_DIRECTIVES)) {
      if (name === 'img-src' || name === 'media-src' || name === 'connect-src') continue;
      expect(values, `${name} must not contain a bare wildcard`).not.toContain('*');
    }
  });

  it('upgrades insecure requests and reports violations', () => {
    expect(csp).toContain('upgrade-insecure-requests');
    expect(directive('report-uri')).toEqual(['/api/csp-report']);
  });
});

describe('security header set', () => {
  it('ships HSTS, nosniff, frame denial, referrer and permissions policy', () => {
    expect(globalHeaders['Strict-Transport-Security']).toMatch(/max-age=\d{6,}/);
    expect(globalHeaders['Strict-Transport-Security']).toContain('includeSubDomains');
    expect(globalHeaders['X-Content-Type-Options']).toBe('nosniff');
    expect(globalHeaders['X-Frame-Options']).toBe('DENY');
    expect(globalHeaders['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(globalHeaders['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(globalHeaders['Cross-Origin-Resource-Policy']).toBe('same-origin');
    expect(globalHeaders['X-Permitted-Cross-Domain-Policies']).toBe('none');
    expect(globalHeaders['X-XSS-Protection']).toBe('0');
  });

  it('denies the powerful browser features the app does not need', () => {
    const policy = globalHeaders['Permissions-Policy'] ?? '';
    for (const feature of ['camera=()', 'geolocation=()', 'payment=()', 'usb=()', 'display-capture=()']) {
      expect(policy).toContain(feature);
    }
    expect(policy).toContain('microphone=(self)');
  });

  it('never lets HTML or API responses be cached', () => {
    expect(globalHeaders['Cache-Control']).toContain('no-store');
    expect(blocks['/api/*']?.['Cache-Control']).toBe('no-store');
    expect(blocks['/assets/*']?.['Cache-Control']).toContain('immutable');
  });

  it('matches the exported header map exactly', () => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(globalHeaders[name], `header ${name}`).toBe(value);
    }
  });
});

describe('meta tag fallback (GitHub Pages)', () => {
  it('exists and carries the same policy minus directives meta cannot enforce', () => {
    expect(metaFile).toContain('http-equiv="Content-Security-Policy"');
    const match = /content="([^"]+)"/.exec(metaFile);
    expect(match).not.toBeNull();
    const metaCsp = match![1];
    expect(metaCsp).toBe(buildMetaCsp());
    for (const name of META_UNSUPPORTED) {
      expect(metaCsp, `${name} is ignored in meta and must be omitted`).not.toContain(`${name} `);
    }
    expect(metaCsp).toContain("script-src 'self'");
  });

  it('says which protections are lost on a host without headers', () => {
    expect(metaFile).toMatch(/frame-ancestors/);
    expect(metaFile).toMatch(/Strict-Transport-Security/);
  });
});
