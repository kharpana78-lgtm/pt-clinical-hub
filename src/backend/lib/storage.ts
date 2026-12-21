/**
 * Files in Supabase Storage.
 *
 * The bucket is private (`public = false` in supabase/schema.sql). Nothing is
 * reachable by URL: the app asks the Storage API for a short-lived signed URL
 * and renders that. Policies on `storage.objects` scope every operation to the
 * caller's own folder, `<user-id>/...`, so one user can never sign or overwrite
 * another user's file even with a crafted path.
 *
 * Uploads need a network connection. The offline queue in sync.ts covers rows,
 * not blobs: a PDF picked while offline has to wait until the device is back
 * online (the UI should say so rather than pretend).
 */

import { requireSupabase } from './supabase.js';

export const HUB_BUCKET = 'hub-files';

/** 15 minutes: long enough to read a PDF, short enough to be useless if leaked. */
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 900;

export interface UploadResult {
  path: string;
  size: number;
  contentType: string | null;
}

export interface StoredFile {
  name: string;
  path: string;
  size: number | null;
  updatedAt: string | null;
}

/** Keep names URL-safe; the folder prefix is what matters for the policies. */
function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  return cleaned.length > 0 ? cleaned : 'file';
}

/** `<user-id>/<timestamp>-<name>`, the one shape the storage policies allow. */
export function buildObjectPath(
  userId: string,
  fileName: string,
  stamp: number = Date.now(),
): string {
  if (!userId) throw new Error('buildObjectPath needs a user id');
  return `${userId}/${stamp}-${safeFileName(fileName)}`;
}

export async function uploadFile(
  file: Blob,
  fileName: string,
  options: { userId: string; contentType?: string; upsert?: boolean },
): Promise<UploadResult> {
  const client = requireSupabase();
  const path = buildObjectPath(options.userId, fileName);

  const { error } = await client.storage.from(HUB_BUCKET).upload(path, file, {
    contentType: options.contentType ?? (file instanceof File ? file.type : undefined),
    upsert: options.upsert ?? false,
  });

  if (error) throw new Error(`Upload failed: ${error.message}`);
  return {
    path,
    size: file.size,
    contentType: options.contentType ?? null,
  };
}

/** A time-limited URL for one object. Never store it; ask again when it expires. */
export async function createSignedUrl(
  path: string,
  expiresInSeconds: number = DEFAULT_SIGNED_URL_TTL_SECONDS,
): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.storage
    .from(HUB_BUCKET)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(`Signed URL failed: ${error?.message ?? 'no URL returned'}`);
  }
  return data.signedUrl;
}

/** Files in the caller's own folder (the policies hide everyone else's). */
export async function listMyFiles(userId: string): Promise<StoredFile[]> {
  const client = requireSupabase();
  const { data, error } = await client.storage.from(HUB_BUCKET).list(userId, {
    limit: 200,
    sortBy: { column: 'created_at', order: 'desc' },
  });

  if (error) throw new Error(`List failed: ${error.message}`);
  return (data ?? []).map((entry) => ({
    name: entry.name,
    path: `${userId}/${entry.name}`,
    size: typeof entry.metadata?.size === 'number' ? entry.metadata.size : null,
    updatedAt: entry.updated_at ?? null,
  }));
}

export async function deleteFile(path: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.storage.from(HUB_BUCKET).remove([path]);
  if (error) throw new Error(`Delete failed: ${error.message}`);
}
