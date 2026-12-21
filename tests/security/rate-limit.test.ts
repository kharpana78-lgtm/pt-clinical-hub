import { describe, expect, it } from 'vitest';
import {
  KVRateLimitStore,
  MemoryRateLimitStore,
  RATE_LIMITS,
  createRateLimiter,
} from '../../src/server/rate-limit';

function clock(start = 1_000_000) {
  let now = start;
  return { now: () => now, advance: (ms: number) => { now += ms; } };
}

describe('createRateLimiter', () => {
  it('allows up to the limit then blocks with a retry hint', async () => {
    const c = clock();
    const limiter = createRateLimiter({
      rules: [{ name: 'r', limit: 3, windowSec: 60 }],
      store: new MemoryRateLimitStore(),
      now: c.now,
    });
    for (let i = 0; i < 3; i += 1) {
      const d = await limiter.check('user-1');
      expect(d.allowed).toBe(true);
      expect(d.remaining).toBe(3 - i - 1);
    }
    const blocked = await limiter.check('user-1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBe(60);
  });

  it('resets when the window rolls over', async () => {
    const c = clock();
    const limiter = createRateLimiter({
      rules: [{ name: 'r', limit: 1, windowSec: 60 }],
      store: new MemoryRateLimitStore(),
      now: c.now,
    });
    expect((await limiter.check('user-1')).allowed).toBe(true);
    expect((await limiter.check('user-1')).allowed).toBe(false);
    c.advance(60_000);
    expect((await limiter.check('user-1')).allowed).toBe(true);
  });

  it('keeps identifiers independent', async () => {
    const limiter = createRateLimiter({
      rules: [{ name: 'r', limit: 1, windowSec: 60 }],
      store: new MemoryRateLimitStore(),
    });
    expect((await limiter.check('a')).allowed).toBe(true);
    expect((await limiter.check('b')).allowed).toBe(true);
    expect((await limiter.check('a')).allowed).toBe(false);
  });

  it('applies the tightest of several rules', async () => {
    const c = clock();
    const limiter = createRateLimiter({
      rules: [
        { name: 'minute', limit: 100, windowSec: 60 },
        { name: 'hour', limit: 2, windowSec: 3600 },
      ],
      store: new MemoryRateLimitStore(),
      now: c.now,
    });
    expect((await limiter.check('u')).allowed).toBe(true);
    expect((await limiter.check('u')).allowed).toBe(true);
    const third = await limiter.check('u');
    expect(third.allowed).toBe(false);
    expect(third.rule).toBe('hour');
  });

  it('works with a KV-backed store', async () => {
    const map = new Map<string, string>();
    const kv = {
      async get(key: string) {
        return map.get(key) ?? null;
      },
      async put(key: string, value: string) {
        map.set(key, value);
      },
    };
    const limiter = createRateLimiter({
      rules: [{ name: 'r', limit: 2, windowSec: 60 }],
      store: new KVRateLimitStore(kv),
      now: () => 1_000_000,
    });
    expect((await limiter.check('u')).allowed).toBe(true);
    expect((await limiter.check('u')).allowed).toBe(true);
    expect((await limiter.check('u')).allowed).toBe(false);
  });

  it('documents every limit the app relies on', () => {
    expect(RATE_LIMITS.search[0]).toMatchObject({ limit: 30, windowSec: 60 });
    expect(RATE_LIMITS.importJson[0]).toMatchObject({ limit: 5, windowSec: 60 });
    expect(RATE_LIMITS.ipGate[0].limit).toBeLessThanOrEqual(100);
    for (const rules of Object.values(RATE_LIMITS)) {
      for (const rule of rules) {
        expect(rule.limit).toBeGreaterThan(0);
        expect(rule.windowSec).toBeGreaterThan(0);
      }
    }
  });
});
