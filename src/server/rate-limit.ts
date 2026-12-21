/**
 * Rate limiting for serverless endpoints.
 *
 * Two stores:
 *   MemoryRateLimitStore  - per-isolate Map. Zero setup, but each Worker isolate and
 *                           each cold start keeps its own counters, so the effective
 *                           ceiling is (limit x live isolates). It stops one script
 *                           hammering one instance; it is not a global cap.
 *   KVRateLimitStore      - Cloudflare KV. Shared across isolates but eventually
 *                           consistent, so a concurrent burst can overshoot a little.
 *                           Practical middle ground on the free plan.
 *
 * For an exact global limit use Cloudflare's zone Rate Limiting rules or a Durable
 * Object counter. The documented limits below are the contract the tests assert.
 */

export interface RateLimitRule {
  name: string;
  limit: number;
  windowSec: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  rule: string;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSec: number;
}

export interface RateLimitStore {
  increment(key: string, windowMs: number, now: number): Promise<{ count: number; resetAt: number }>;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly maxKeys = 20_000) {}

  async increment(key: string, windowMs: number, now: number) {
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      const resetAt = now + windowMs;
      if (this.buckets.size >= this.maxKeys) this.prune(now);
      this.buckets.set(key, { count: 1, resetAt });
      return { count: 1, resetAt };
    }
    existing.count += 1;
    return { count: existing.count, resetAt: existing.resetAt };
  }

  private prune(now: number) {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
    let overflow = this.buckets.size - this.maxKeys;
    for (const key of this.buckets.keys()) {
      if (overflow-- <= 0) break;
      this.buckets.delete(key);
    }
  }
}

interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export class KVRateLimitStore implements RateLimitStore {
  constructor(private readonly kv: KVLike) {}

  async increment(key: string, windowMs: number, now: number) {
    const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
    const bucket = Math.floor(now / windowMs);
    const kvKey = `${key}:${bucket}`;
    const current = Number((await this.kv.get(kvKey)) ?? '0') || 0;
    const count = current + 1;
    await this.kv.put(kvKey, String(count), { expirationTtl: windowSec + 60 });
    return { count, resetAt: (bucket + 1) * windowMs };
  }
}

export interface RateLimiter {
  check(identifier: string): Promise<RateLimitDecision>;
}

export function createRateLimiter(options: {
  rules: RateLimitRule[];
  store: RateLimitStore;
  now?: () => number;
  keyPrefix?: string;
}): RateLimiter {
  const { rules, store, now = () => Date.now(), keyPrefix = 'rl' } = options;

  return {
    async check(identifier: string): Promise<RateLimitDecision> {
      const at = now();
      let tightest: RateLimitDecision | null = null;

      for (const rule of rules) {
        const windowMs = rule.windowSec * 1000;
        const { count, resetAt } = await store.increment(`${keyPrefix}:${rule.name}:${identifier}`, windowMs, at);
        const remaining = Math.max(0, rule.limit - count);
        const decision: RateLimitDecision = {
          allowed: count <= rule.limit,
          rule: rule.name,
          limit: rule.limit,
          remaining,
          resetAt,
          retryAfterSec: Math.max(1, Math.ceil((resetAt - at) / 1000)),
        };
        if (!decision.allowed) return decision;
        if (!tightest || remaining < tightest.remaining) tightest = decision;
      }

      return (
        tightest ?? {
          allowed: true,
          rule: rules[0]?.name ?? 'default',
          limit: rules[0]?.limit ?? 0,
          remaining: 0,
          resetAt: at,
          retryAfterSec: 1,
        }
      );
    },
  };
}

/** The documented limits. docs/rate-limits.md and the tests both read this table. */
export const RATE_LIMITS: Record<string, RateLimitRule[]> = {
  /** Search proxy: a human searching fast does ~10/min; a script gets cut off quickly. */
  search: [
    { name: 'search-min', limit: 30, windowSec: 60 },
    { name: 'search-hour', limit: 600, windowSec: 3600 },
  ],
  /** Library import: legitimate use is occasional; 5/min leaves room to retry a bad file. */
  importJson: [
    { name: 'import-min', limit: 5, windowSec: 60 },
    { name: 'import-hour', limit: 60, windowSec: 3600 },
  ],
  /** PDF / image upload to storage. */
  upload: [
    { name: 'upload-min', limit: 10, windowSec: 60 },
    { name: 'upload-hour', limit: 120, windowSec: 3600 },
  ],
  /** CSP violation reports are noisy by nature; keep them cheap but bounded. */
  cspReport: [{ name: 'csp-min', limit: 60, windowSec: 60 }],
  /** Unauthenticated traffic per IP, checked before token verification. */
  ipGate: [{ name: 'ip-min', limit: 100, windowSec: 60 }],
};
