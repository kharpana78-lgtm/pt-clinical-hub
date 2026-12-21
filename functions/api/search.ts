// POST/GET /api/search -> handleSearch
import { createSupabaseVerifier } from '../../src/server/auth';
import { handleSearch } from '../../src/server/search-proxy';
import { KVRateLimitStore, MemoryRateLimitStore, RATE_LIMITS, createRateLimiter } from '../../src/server/rate-limit';
import { makeLogger } from '../../src/server/log';

const memoryStore = new MemoryRateLimitStore();

function limiterFor(env: any) {
  const store = env?.RATE_LIMIT_KV ? new KVRateLimitStore(env.RATE_LIMIT_KV) : memoryStore;
  return createRateLimiter({ rules: RATE_LIMITS.search, store, keyPrefix: 'search' });
}

export const onRequest = async (context: any) => {
  const env = context.env ?? {};
  if (!env.SUPABASE_URL) {
    return new Response(JSON.stringify({ error: { code: 'not_configured', message: 'Server not configured' } }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  return handleSearch(context.request, {
    verifyToken: createSupabaseVerifier({ supabaseUrl: env.SUPABASE_URL }),
    userLimiter: limiterFor(env),
    log: makeLogger(),
  });
};
