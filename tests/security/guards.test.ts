import { describe, expect, it } from 'vitest';
import { safeRedirectPath } from '../../src/security/redirect';
import { csvCell, toCsv } from '../../src/security/csv';
import { buildStorageKey, safeJoin, sanitizeFilename } from '../../src/security/paths';
import { redact, makeLogger } from '../../src/server/log';
import { findActiveMarkup, getBearerToken } from '../../src/server/http';

describe('open redirect guard', () => {
  it('allows same-origin paths', () => {
    expect(safeRedirectPath('/library')).toBe('/library');
    expect(safeRedirectPath('/library?tab=notes')).toBe('/library?tab=notes');
  });

  it('rejects every escape attempt', () => {
    for (const target of [
      'https://evil.test',
      '//evil.test',
      '/\\evil.test',
      '\\\\evil.test',
      '%2F%2Fevil.test',
      '/%2F%2Fevil.test',
      'javascript:alert(1)',
      '/%0d%0aLocation:%20https://evil.test',
      'library',
      '',
      null,
    ]) {
      expect(safeRedirectPath(target as any), String(target)).toBe('/');
    }
  });
});

describe('CSV formula injection', () => {
  it('neutralises formulas and quotes every cell', () => {
    expect(csvCell('=HYPERLINK("http://evil.test")')).toBe('"\'=HYPERLINK(""http://evil.test"")"');
    expect(csvCell('+1+1')).toBe('"\'+1+1"');
    expect(csvCell('-2+3')).toBe('"\'-2+3"');
    expect(csvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(csvCell('normal')).toBe('"normal"');
  });

  it('escapes quotes and newlines across a row', () => {
    const csv = toCsv([['a"b', 'c,d'], ['line\nbreak', '=cmd']]);
    expect(csv.split('\r\n')[0]).toBe('"a""b","c,d"');
    expect(csv).toContain('"line\nbreak"');
  });
});

describe('storage keys and archive paths', () => {
  it('strips traversal out of filenames', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('..\\..\\windows\\win.ini')).toBe('win.ini');
    expect(sanitizeFilename('.env')).toBe('env');
    expect(sanitizeFilename('lecture 1; rm -rf *).pdf')).toBe('lecture_1_rm_-rf_.pdf');
    expect(sanitizeFilename('')).toBe('file');
  });

  it('builds keys inside the user prefix only', () => {
    const userId = '2f1c9f3a-6a1b-4f6f-9c4e-1d2b3a4c5d6e';
    const key = buildStorageKey(userId, '../../../other-user/secret.pdf');
    expect(key.startsWith(`${userId}/`)).toBe(true);
    expect(key).not.toContain('..');
    expect(key).toContain('secret.pdf');
  });

  it('refuses a key for a non-uuid owner', () => {
    expect(() => buildStorageKey('not-a-uuid', 'a.pdf')).toThrow(/invalid user id/);
  });

  it('blocks zip-slip entries', () => {
    const root = '/tmp/import/user-1';
    expect(safeJoin(root, 'notes/a.md')).toBe('/tmp/import/user-1/notes/a.md');
    expect(safeJoin(root, './a.md')).toBe('/tmp/import/user-1/a.md');
    expect(() => safeJoin(root, '../other-user/a.md')).toThrow(/traversal/);
    expect(() => safeJoin(root, '/etc/passwd')).toThrow(/absolute/);
    expect(() => safeJoin(root, 'C:/windows/system32')).toThrow(/absolute/);
    expect(() => safeJoin(root, 'a/../../b')).toThrow(/traversal/);
  });
});

describe('log redaction (token leakage)', () => {
  const jwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: 'u', role: 'authenticated' })).toString('base64url')}.c2lnbmF0dXJlc2ln`;

  it('redacts tokens, keys and email addresses', () => {
    expect(redact(`token=${jwt}`)).toBe('token=[jwt]');
    expect(redact('Authorization: Bearer abc.def.ghi')).not.toContain('abc.def.ghi');
    expect(redact('key sb_secret_ABCDEFGHIJKLMNOP')).toContain('[supabase-secret]');
    expect(redact('mail medo@example.com')).toContain('[email]');
    expect(redact('ghp_' + 'a'.repeat(36))).toContain('[github-token]');
  });

  it('strips control characters so a value cannot forge a log line', () => {
    expect(redact('a\n2026-01-01 ERROR fake')).not.toContain('\n');
  });

  it('emits structured JSON through the logger', () => {
    const lines: string[] = [];
    const log = makeLogger((line) => lines.push(line));
    log('search.ok', { rid: 'abc', userId: 'u1', token: jwt });
    const parsed = JSON.parse(lines[0]);
    expect(parsed.event).toBe('search.ok');
    expect(parsed.level).toBe('info');
    expect(parsed.token).toBe('[jwt]');
    expect(parsed.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe('regex safety (ReDoS)', () => {
  const nasty = [
    'a'.repeat(100_000),
    `${'a'.repeat(50_000)}!`,
    `${' '.repeat(20_000)}on`,
    '('.repeat(20_000),
    'eyJ' + 'A'.repeat(20_000),
    '<'.repeat(20_000),
  ];

  it('scan rules stay linear on adversarial input', () => {
    const started = performance.now();
    for (const input of nasty) {
      for (let i = 0; i < 5; i += 1) findActiveMarkup(input);
    }
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('bearer parsing stays linear', () => {
    const started = performance.now();
    for (let i = 0; i < 200; i += 1) {
      const req = new Request('https://hub.test/api', {
        headers: { authorization: `Bearer ${'a'.repeat(4000)}${i}`, },
      });
      getBearerToken(req);
    }
    expect(performance.now() - started).toBeLessThan(500);
  });

  it('rejects an over-long bearer token instead of parsing it', () => {
    const req = new Request('https://hub.test/api', { headers: { authorization: `Bearer ${'a'.repeat(5000)}` } });
    expect(getBearerToken(req)).toBeNull();
  });
});
