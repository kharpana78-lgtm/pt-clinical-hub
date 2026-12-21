// POST /api/import -> handleImport
import { createSupabaseVerifier } from '../../src/server/auth';
import { handleImport } from '../../src/server/import';
import { KVRateLimitStore, MemoryRateLimitStore, RATE_LIMITS, createRateLimiter } from '../../src/server/rate-limit';
import { makeLogger } from '../../src/server/log';

const memoryStore = new MemoryRateLimitStore();

export const onRequest = async (context: any) => {
  const env = context.env ?? {};
  if (!env.SUPABASE_URL) {
    return new Response(JSON.stringify({ error: { code: 'not_configured', message: 'Server not configured' } }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  const store = env?.RATE_LIMIT_KV ? new KVRateLimitStore(env.RATE_LIMIT_KV) : memoryStore;
  return handleImport(context.request, {
    verifyToken: createSupabaseVerifier({ supabaseUrl: env.SUPABASE_URL }),
    userLimiter: createRateLimiter({ rules: RATE_LIMITS.importJson, store, keyPrefix: 'import' }),
    log: makeLogger(),
  });
};
