/**
 * Zod schemas for every boundary where untrusted data enters the app:
 *   - note writes (body + title + tags)
 *   - library import (JSON file)
 *   - search query (proxy endpoint)
 *   - upload metadata
 *
 * Every object is a strictObject: unknown keys are a 400, which blocks mass-assignment
 * (a client sending `owner_id` or `role` to overwrite a column) and prototype pollution
 * payloads (`__proto__`, `constructor`).
 */
import { z } from 'zod';

export const LIMITS = {
  MAX_TITLE_CHARS: 200,
  MAX_NOTE_HTML_CHARS: 200_000,
  MAX_NOTE_TEXT_CHARS: 200_000,
  MAX_TAGS: 25,
  MAX_TAG_CHARS: 40,
  MAX_COLLECTION_NAME: 120,
  MAX_SEARCH_Q_CHARS: 300,
  MAX_IMPORT_ITEMS: 5_000,
  MAX_IMPORT_TOTAL_HTML_CHARS: 5_000_000,
  MAX_JSON_IMPORT_BYTES: 10 * 1024 * 1024, // 10 MiB
  MAX_UPLOAD_BYTES: 25 * 1024 * 1024, // 25 MiB
  MAX_FILENAME_CHARS: 180,
} as const;

/** C0 control characters (except tab/newline) and DEL: never legitimate in these fields. */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const boundedText = (max: number) =>
  z
    .string()
    .max(max, `must be at most ${max} characters`)
    .refine((s) => !CONTROL_CHARS.test(s), 'contains control characters');

export const searchSources = ['pubmed', 'europepmc', 'pedro'] as const;
export const summaryModes = ['quick', 'pico', 'critique', 'deep'] as const;
export const locales = ['en', 'ar'] as const;
export const itemKinds = ['note', 'summary', 'flashcards', 'mindmap', 'quiz', 'case'] as const;

export type SearchSource = (typeof searchSources)[number];
export type SummaryMode = (typeof summaryModes)[number];

export const tagSchema = boundedText(LIMITS.MAX_TAG_CHARS).refine((s) => s.trim().length > 0, 'empty tag');

export const searchQuerySchema = z
  .strictObject({
    q: boundedText(LIMITS.MAX_SEARCH_Q_CHARS).refine((s) => s.trim().length >= 2, 'query too short'),
    sources: z.array(z.enum(searchSources)).min(1).max(searchSources.length).default(['pubmed', 'europepmc']),
    mode: z.enum(summaryModes).default('quick'),
    page: z.coerce.number().int().min(1).max(50).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(10),
    lang: z.enum(locales).default('en'),
  });

export const noteInputSchema = z.strictObject({
  id: z.uuid().optional(),
  collectionId: z.uuid().nullable().optional(),
  kind: z.enum(itemKinds).default('note'),
  title: boundedText(LIMITS.MAX_TITLE_CHARS).refine((s) => s.trim().length >= 1, 'title required'),
  bodyHtml: z.string().max(LIMITS.MAX_NOTE_HTML_CHARS),
  bodyText: z.string().max(LIMITS.MAX_NOTE_TEXT_CHARS).optional(),
  tags: z.array(tagSchema).max(LIMITS.MAX_TAGS).default([]),
  updatedAt: z.string().max(40).optional(),
});

export const notePatchSchema = noteInputSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  'patch must change at least one field',
);

export const collectionSchema = z.strictObject({
  id: z.uuid().optional(),
  name: boundedText(LIMITS.MAX_COLLECTION_NAME).refine((s) => s.trim().length >= 1, 'name required'),
  parentId: z.uuid().nullable().optional(),
});

export const importPayloadSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    exportedAt: z.string().max(40).optional(),
    collections: z.array(collectionSchema).max(500).default([]),
    notes: z.array(noteInputSchema).max(LIMITS.MAX_IMPORT_ITEMS).default([]),
  })
  .refine(
    (v) => v.notes.reduce((n, note) => n + note.bodyHtml.length, 0) <= LIMITS.MAX_IMPORT_TOTAL_HTML_CHARS,
    'imported note bodies exceed the total size budget',
  );

export const uploadMetaSchema = z.strictObject({
  filename: z
    .string()
    .min(1)
    .max(LIMITS.MAX_FILENAME_CHARS)
    .refine((s) => !/[\\/\u0000]/.test(s), 'filename must not contain a path')
    .refine((s) => !s.startsWith('.'), 'filename must not start with a dot'),
  size: z.number().int().positive().max(LIMITS.MAX_UPLOAD_BYTES, 'file larger than 25 MiB'),
  mime: z.enum([
    'application/pdf',
    'application/json',
    'text/plain',
    'image/png',
    'image/jpeg',
    'image/webp',
    'audio/mpeg',
    'audio/mp4',
  ]),
});

export type SearchQuery = z.infer<typeof searchQuerySchema>;
export type NoteInput = z.infer<typeof noteInputSchema>;
export type ImportPayload = z.infer<typeof importPayloadSchema>;
export type UploadMeta = z.infer<typeof uploadMetaSchema>;

export interface FieldIssue {
  path: string;
  message: string;
}

/** Flatten a ZodError into stable, non-echoing field issues for a 400 body. */
export function toFieldIssues(error: z.ZodError): FieldIssue[] {
  const issues: FieldIssue[] = [];
  for (const issue of error.issues) {
    // Unknown keys arrive as one issue listing every key; surface them one by one so a
    // client can point at the exact field that must not be sent (owner_id, role, ...).
    if (issue.code === 'unrecognized_keys') {
      for (const key of (issue as unknown as { keys: string[] }).keys ?? []) {
        issues.push({ path: key, message: 'unexpected field' });
      }
      continue;
    }
    issues.push({ path: issue.path.map(String).join('.') || '(root)', message: issue.message });
  }
  return issues.slice(0, 10);
}
