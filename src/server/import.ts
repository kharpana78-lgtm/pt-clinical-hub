/**
 * /api/import - library import (JSON export from the app) and upload pre-flight.
 *
 * Controls:
 *   - authentication, per-user rate limit
 *   - body cap enforced on Content-Length AND while streaming (a chunked body with no
 *     Content-Length cannot slip past the limit)
 *   - strict zod schema: unknown keys rejected, item counts capped, total size capped
 *   - active markup refused at the boundary (no DOM on the server to sanitize with)
 *   - generic error bodies
 */
import { LIMITS, importPayloadSchema, toFieldIssues, uploadMetaSchema } from '../security/schemas';
import { buildStorageKey, sanitizeFilename } from '../security/paths';
import { findActiveMarkup, getBearerToken, jsonResponse, problem, requestId } from './http';
import type { RateLimiter } from './rate-limit';

export const MAX_JSON_IMPORT_BYTES = LIMITS.MAX_JSON_IMPORT_BYTES;

export class PayloadTooLargeError extends Error {
  constructor(readonly limitBytes: number) {
    super('payload too large');
    this.name = 'PayloadTooLargeError';
  }
}

/** Read at most maxBytes, rejecting as soon as the cap is crossed. */
export async function readBodyCapped(req: Request, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(req.headers.get('content-length') ?? Number.NaN);
  if (Number.isFinite(declared) && declared > maxBytes) throw new PayloadTooLargeError(maxBytes);
  if (!req.body) return new Uint8Array(0);

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new PayloadTooLargeError(maxBytes);
    }
    chunks.push(value);
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export interface ImportDeps {
  verifyToken(token: string): Promise<{ userId: string; role?: string } | null>;
  userLimiter: RateLimiter;
  log?: (event: string, fields: Record<string, unknown>) => void;
}

export async function handleImport(req: Request, deps: ImportDeps): Promise<Response> {
  const rid = requestId(req);
  const log = deps.log ?? (() => {});

  if (req.method !== 'POST') {
    return problem(405, 'method_not_allowed', 'Method not allowed', {}, { Allow: 'POST' });
  }

  const token = getBearerToken(req);
  if (!token) return problem(401, 'unauthenticated', 'Sign in required');
  let user: { userId: string; role?: string } | null = null;
  try {
    user = await deps.verifyToken(token);
  } catch {
    user = null;
  }
  if (!user?.userId) return problem(401, 'unauthenticated', 'Sign in required');

  const decision = await deps.userLimiter.check(user.userId);
  if (!decision.allowed) {
    log('import.rate_limited', { rid, userId: user.userId, rule: decision.rule });
    return problem(429, 'rate_limited', 'Too many imports. Try again shortly.', { requestId: rid }, {
      'Retry-After': String(decision.retryAfterSec),
    });
  }

  const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return problem(415, 'unsupported_media_type', 'Expected application/json');
  }

  let bytes: Uint8Array;
  try {
    bytes = await readBodyCapped(req, MAX_JSON_IMPORT_BYTES);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      log('import.too_large', { rid, userId: user.userId, limit: err.limitBytes });
      return problem(413, 'payload_too_large', `Import must be under ${Math.floor(MAX_JSON_IMPORT_BYTES / (1024 * 1024))} MB`);
    }
    throw err;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return problem(400, 'invalid_json', 'File is not valid JSON');
  }

  const parsed = importPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    log('import.invalid_schema', { rid, userId: user.userId, issues: parsed.error.issues.length });
    return problem(400, 'invalid_import', 'Import does not match the expected format', {
      fields: toFieldIssues(parsed.error),
    });
  }

  for (const [index, note] of parsed.data.notes.entries()) {
    const active = findActiveMarkup(note.bodyHtml);
    if (active) {
      log('import.active_markup', { rid, userId: user.userId, index, kind: active });
      return problem(422, 'active_content', 'Import contains active content', {
        fields: [{ path: `notes.${index}.bodyHtml`, message: `contains ${active}` }],
      });
    }
  }

  log('import.ok', {
    rid,
    userId: user.userId,
    notes: parsed.data.notes.length,
    collections: parsed.data.collections.length,
  });

  return jsonResponse({
    accepted: {
      notes: parsed.data.notes.length,
      collections: parsed.data.collections.length,
    },
    requestId: rid,
  });
}

export interface UploadDeps extends ImportDeps {
  createUploadTarget(userId: string, key: string, mime: string): Promise<{ uploadUrl: string; expiresIn: number }>;
}

/** Pre-flight for a PDF/image upload: validate metadata, then hand back a scoped upload target. */
export async function handleUploadInit(req: Request, deps: UploadDeps): Promise<Response> {
  const rid = requestId(req);
  if (req.method !== 'POST') {
    return problem(405, 'method_not_allowed', 'Method not allowed', {}, { Allow: 'POST' });
  }
  const token = getBearerToken(req);
  if (!token) return problem(401, 'unauthenticated', 'Sign in required');
  const user = await deps.verifyToken(token).catch(() => null);
  if (!user?.userId) return problem(401, 'unauthenticated', 'Sign in required');

  const decision = await deps.userLimiter.check(user.userId);
  if (!decision.allowed) {
    return problem(429, 'rate_limited', 'Too many uploads. Try again shortly.', { requestId: rid }, {
      'Retry-After': String(decision.retryAfterSec),
    });
  }

  const text = await req.text();
  if (text.length > 2_048) return problem(413, 'payload_too_large', 'Request too large');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return problem(400, 'invalid_json', 'Body must be valid JSON');
  }

  const parsed = uploadMetaSchema.safeParse(body);
  if (!parsed.success) {
    return problem(400, 'invalid_upload', 'Check the file details', { fields: toFieldIssues(parsed.error) });
  }

  const key = buildStorageKey(user.userId, sanitizeFilename(parsed.data.filename));
  const target = await deps.createUploadTarget(user.userId, key, parsed.data.mime);
  return jsonResponse({ key, uploadUrl: target.uploadUrl, expiresIn: target.expiresIn, requestId: rid });
}
