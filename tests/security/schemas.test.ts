import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  importPayloadSchema,
  noteInputSchema,
  searchQuerySchema,
  toFieldIssues,
  uploadMetaSchema,
} from '../../src/security/schemas';

const uuid = '2f1c9f3a-6a1b-4f6f-9c4e-1d2b3a4c5d6e';

describe('note schema', () => {
  it('accepts a normal note', () => {
    const parsed = noteInputSchema.safeParse({ title: 'Shoulder special tests', bodyHtml: '<p>ok</p>', tags: ['shoulder'] });
    expect(parsed.success).toBe(true);
  });

  it('rejects an oversized title and an oversized body', () => {
    expect(noteInputSchema.safeParse({ title: 'x'.repeat(LIMITS.MAX_TITLE_CHARS + 1), bodyHtml: '' }).success).toBe(false);
    expect(noteInputSchema.safeParse({ title: 'ok', bodyHtml: 'x'.repeat(LIMITS.MAX_NOTE_HTML_CHARS + 1) }).success).toBe(false);
  });

  it('rejects too many tags and empty tags', () => {
    expect(noteInputSchema.safeParse({ title: 't', bodyHtml: '', tags: Array(30).fill('a') }).success).toBe(false);
    expect(noteInputSchema.safeParse({ title: 't', bodyHtml: '', tags: ['  '] }).success).toBe(false);
  });

  it('rejects control characters', () => {
    expect(noteInputSchema.safeParse({ title: 'bad\u0000title', bodyHtml: '' }).success).toBe(false);
  });

  it('rejects mass-assignment fields the client must not set', () => {
    const parsed = noteInputSchema.safeParse({ title: 't', bodyHtml: '', owner_id: uuid, role: 'service_role' });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const paths = toFieldIssues(parsed.error).map((i) => i.path);
      expect(paths).toContain('owner_id');
      expect(paths).toContain('role');
    }
  });

  it('rejects prototype pollution payloads and does not pollute Object.prototype', () => {
    const payload = JSON.parse('{"title":"t","bodyHtml":"","__proto__":{"polluted":true}}');
    const parsed = noteInputSchema.safeParse(payload);
    expect(parsed.success).toBe(false);
    expect(({} as any).polluted).toBeUndefined();
  });

  it('rejects a malformed id', () => {
    expect(noteInputSchema.safeParse({ id: 'not-a-uuid', title: 't', bodyHtml: '' }).success).toBe(false);
  });
});

describe('search query schema', () => {
  it('applies safe defaults', () => {
    const parsed = searchQuerySchema.parse({ q: 'rotator cuff' });
    expect(parsed.sources).toEqual(['pubmed', 'europepmc']);
    expect(parsed.mode).toBe('quick');
    expect(parsed.pageSize).toBe(10);
  });

  it('rejects a too-short, too-long or control-character query', () => {
    expect(searchQuerySchema.safeParse({ q: 'a' }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'a'.repeat(LIMITS.MAX_SEARCH_Q_CHARS + 1) }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'ok\u0000' }).success).toBe(false);
  });

  it('rejects an unknown source, mode, or extra parameter', () => {
    expect(searchQuerySchema.safeParse({ q: 'ok', sources: ['scihub'] }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'ok', mode: 'everything' }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'ok', upstream: 'http://169.254.169.254' }).success).toBe(false);
  });

  it('caps pagination', () => {
    expect(searchQuerySchema.safeParse({ q: 'ok', page: 51 }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'ok', pageSize: 51 }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: 'ok', pageSize: 0 }).success).toBe(false);
  });
});

describe('import payload schema', () => {
  const base = { schemaVersion: 1, notes: [{ title: 'a', bodyHtml: '<p>x</p>' }] };

  it('accepts a small valid export', () => {
    expect(importPayloadSchema.safeParse(base).success).toBe(true);
  });

  it('rejects a wrong or missing schema version', () => {
    expect(importPayloadSchema.safeParse({ ...base, schemaVersion: 2 }).success).toBe(false);
    expect(importPayloadSchema.safeParse({ notes: [] }).success).toBe(false);
  });

  it('rejects malformed item shapes', () => {
    expect(importPayloadSchema.safeParse({ schemaVersion: 1, notes: [{ bodyHtml: '' }] }).success).toBe(false);
    expect(importPayloadSchema.safeParse({ schemaVersion: 1, notes: 'nope' }).success).toBe(false);
    expect(importPayloadSchema.safeParse({ schemaVersion: 1, notes: [null] }).success).toBe(false);
  });

  it('rejects too many items', () => {
    const notes = Array.from({ length: LIMITS.MAX_IMPORT_ITEMS + 1 }, () => ({ title: 't', bodyHtml: '' }));
    expect(importPayloadSchema.safeParse({ schemaVersion: 1, notes }).success).toBe(false);
  });

  it('rejects a total body size over the budget', () => {
    const chunk = 'x'.repeat(LIMITS.MAX_NOTE_HTML_CHARS);
    const notes = Array.from({ length: 30 }, () => ({ title: 't', bodyHtml: chunk }));
    expect(importPayloadSchema.safeParse({ schemaVersion: 1, notes }).success).toBe(false);
  });
});

describe('upload metadata schema', () => {
  it('rejects a 50 MB file', () => {
    const parsed = uploadMetaSchema.safeParse({ filename: 'lecture.pdf', size: 50 * 1024 * 1024, mime: 'application/pdf' });
    expect(parsed.success).toBe(false);
  });

  it('rejects path tricks and dotfiles in the filename', () => {
    expect(uploadMetaSchema.safeParse({ filename: '../../etc/passwd', size: 10, mime: 'text/plain' }).success).toBe(false);
    expect(uploadMetaSchema.safeParse({ filename: '.env', size: 10, mime: 'text/plain' }).success).toBe(false);
  });

  it('rejects a dangerous mime type', () => {
    expect(uploadMetaSchema.safeParse({ filename: 'a.html', size: 10, mime: 'text/html' }).success).toBe(false);
  });
});
