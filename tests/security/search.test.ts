import { describe, expect, it } from 'vitest';
import { buildUpstreamUrl, handleSearch, UPSTREAM_ALLOWLIST } from '../../src/server/search-proxy';
import { MemoryRateLimitStore, createRateLimiter } from '../../src/server/rate-limit';

const ENDPOINT = 'https://hub.test/api/search';
const TOKEN = 'header.payload.signature-value';

function makeDeps(options: { limit?: number; fetchImpl?: typeof fetch } = {}) {
  const calls: string[] = [];
  const fetchImpl =
    options.fetchImpl ??
    (async (input: any) => {
      calls.push(String(input));
      return new Response(JSON.stringify({ esearchresult: { count: '1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
  return {
    calls,
    deps: {
      verifyToken: async (token: string) => (token === TOKEN ? { userId: 'user-1' } : null),
      userLimiter: createRateLimiter({
        rules: [{ name: 'search-min', limit: options.limit ?? 30, windowSec: 60 }],
        store: new MemoryRateLimitStore(),
      }),
      fetchImpl: fetchImpl as typeof fetch,
    },
  };
}

function get(query: string, token: string | null = TOKEN) {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request(`${ENDPOINT}?${query}`, { method: 'GET', headers });
}

describe('GET /api/search', () => {
  it('requires authentication', async () => {
    expect((await handleSearch(get('q=rotator+cuff', null), makeDeps().deps)).status).toBe(401);
    expect((await handleSearch(get('q=rotator+cuff', 'bad-token-value-here'), makeDeps().deps)).status).toBe(401);
  });

  it('proxies an allowed query to the allowlisted host only', async () => {
    const { deps, calls } = makeDeps();
    const res = await handleSearch(get('q=rotator+cuff&sources=pubmed'), deps);
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0]);
    expect(url.origin).toBe(UPSTREAM_ALLOWLIST.pubmed.origin);
    expect(url.searchParams.get('term')).toBe('rotator cuff');
  });

  it('cannot be redirected to another host by the query', async () => {
    const hostile = [
      'q=http%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data%2F&sources=pubmed',
      'q=%40evil.test&sources=pubmed',
      'q=test%26retmax%3D100000&sources=pubmed',
      'q=test%23fragment&sources=pubmed',
    ];
    for (const query of hostile) {
      const { deps, calls } = makeDeps();
      const res = await handleSearch(get(query), deps);
      expect(res.status).toBe(200);
      const url = new URL(calls[0]);
      expect(url.origin, query).toBe(UPSTREAM_ALLOWLIST.pubmed.origin);
      expect(url.hostname).not.toContain('169.254');
    }
  });

  it('rejects oversized and malformed queries', async () => {
    const { deps, calls } = makeDeps();
    expect((await handleSearch(get(`q=${'a'.repeat(400)}`), deps)).status).toBe(400);
    expect((await handleSearch(get('q=a'), deps)).status).toBe(400);
    expect((await handleSearch(get('q=ok&sources=scihub'), deps)).status).toBe(400);
    expect((await handleSearch(get('q=ok&pageSize=500'), deps)).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('rate limits per user with a Retry-After', async () => {
    const { deps } = makeDeps({ limit: 2 });
    expect((await handleSearch(get('q=one'), deps)).status).toBe(200);
    expect((await handleSearch(get('q=two'), deps)).status).toBe(200);
    const limited = await handleSearch(get('q=three'), deps);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('returns a generic error when upstream fails, never upstream text', async () => {
    const { deps } = makeDeps({
      fetchImpl: (async () =>
        new Response('SQL error near "select" at line 1: internal-host-42', { status: 500 })) as unknown as typeof fetch,
    });
    const res = await handleSearch(get('q=knee'), deps);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.errors?.[0]?.message).toBe('upstream error');
    expect(JSON.stringify(body)).not.toMatch(/internal-host-42|SQL error/);
  });

  it('survives an upstream that throws', async () => {
    const { deps } = makeDeps({
      fetchImpl: (async () => {
        throw new Error('ECONNRESET 10.0.0.5:5432');
      }) as unknown as typeof fetch,
    });
    const res = await handleSearch(get('q=knee'), deps);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/10\.0\.0\.5|ECONNRESET/);
  });

  it('returns a PEDro deep link instead of scraping a site with no API', async () => {
    const { deps, calls } = makeDeps();
    const res = await handleSearch(get('q=low+back+pain&sources=pedro'), deps);
    const body = await res.json();
    expect(calls).toHaveLength(0);
    expect(body.externalLinks[0].source).toBe('pedro');
    expect(body.externalLinks[0].url).toContain('search.pedro.org.au');
  });

  it('handles duplicated parameters without letting the last one win silently', async () => {
    const { deps, calls } = makeDeps();
    // HTTP parameter pollution: q appears twice. The parser takes one value, the schema
    // still validates it, and the upstream URL carries exactly one encoded term.
    const res = await handleSearch(get('q=first&q=second'), deps);
    expect(res.status).toBe(200);
    const url = new URL(calls[0]);
    expect(url.searchParams.getAll('term')).toHaveLength(1);
  });

  it('rejects non-GET/POST methods', async () => {
    const res = await handleSearch(new Request(`${ENDPOINT}?q=knee`, { method: 'DELETE' }), makeDeps().deps);
    expect(res.status).toBe(405);
  });
});

describe('buildUpstreamUrl', () => {
  it('only ever produces allowlisted origins', () => {
    for (const source of ['pubmed', 'europepmc'] as const) {
      const url = buildUpstreamUrl(source, 'x'.repeat(200), 1, 10);
      expect(url.origin).toBe(UPSTREAM_ALLOWLIST[source].origin);
      expect(url.protocol).toBe('https:');
    }
  });

  it('encodes the query rather than concatenating it', () => {
    const url = buildUpstreamUrl('europepmc', 'a&b=c#d', 2, 5);
    expect(url.searchParams.get('query')).toBe('a&b=c#d');
    expect(url.searchParams.get('page')).toBe('2');
  });
});
