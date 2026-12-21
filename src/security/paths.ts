/**
 * Storage keys and archive entries.
 *
 * Supabase Storage object keys are paths, so a filename from an import or an upload can
 * carry "../" and land outside the user's folder. Keys are built here, never concatenated
 * at the call site, and every entry name from an archive is checked against the target root.
 */
import { LIMITS } from './schemas';

const UNSAFE = /[^A-Za-z0-9._\u0600-\u06FF-]+/g;

export function sanitizeFilename(name: string): string {
  const base = String(name ?? '')
    .split(/[\\/]/)
    .pop() ?? '';
  const cleaned = base
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(UNSAFE, '_')
    .replace(/^\.+/, '')
    .replace(/_+/g, '_')
    .slice(0, LIMITS.MAX_FILENAME_CHARS);
  return cleaned.length > 0 ? cleaned : 'file';
}

/** Keys are always "<userId>/<random>/<safe name>": a user can never write to another's prefix. */
export function buildStorageKey(userId: string, filename: string, id = crypto.randomUUID()): string {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('invalid user id');
  const safe = sanitizeFilename(filename);
  const key = `${userId}/${id}/${safe}`;
  if (key.includes('..') || key.startsWith('/')) throw new Error('unsafe storage key');
  return key;
}

/**
 * Zip-slip guard for any archive import. Resolve the entry against the root and require
 * the result to stay inside it. Rejects absolute entries, drive letters, and "..".
 */
export function safeJoin(root: string, entry: string): string {
  const normalizedRoot = root.endsWith('/') ? root : `${root}/`;
  if (!entry || entry.startsWith('/') || /^[A-Za-z]:/.test(entry)) throw new Error('absolute path in archive');
  const parts: string[] = [];
  for (const segment of entry.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') throw new Error('path traversal in archive');
    parts.push(segment);
  }
  const resolved = `${normalizedRoot}${parts.join('/')}`;
  if (!resolved.startsWith(normalizedRoot)) throw new Error('path escapes archive root');
  return resolved;
}
