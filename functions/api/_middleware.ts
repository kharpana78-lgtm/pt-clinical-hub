// Per-IP gate in front of every /api/* endpoint, before any token work.
// MemoryRateLimitStore is per-isolate: this is a cheap first filter, not a global cap.
// See docs/rate-limits.md for the limits and their caveats.
import { MemoryRateLimitStore, RATE_LIMITS, createRateLimiter } from '../../src/server/rate-limit';
import { clientIp, problem } from '../../src/server/http';

const store = new MemoryRateLimitStore();
const limiter = createRateLimiter({ rules: RATE_LIMITS.ipGate, store, keyPrefix: 'ip' });

export const onRequest = async (context: any) => {
  const request: Request = context.request;
  const decision = await limiter.check(clientIp(request));
  if (!decision.allowed) {
    return problem(429, 'rate_limited', 'Too many requests', {}, {
      'Retry-After': String(decision.retryAfterSec),
    });
  }
  return context.next();
};
