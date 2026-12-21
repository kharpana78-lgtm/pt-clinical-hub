/**
 * /api/search - the only place the app talks to PubMed / Europe PMC.
 *
 * Why a proxy at all: a direct browser call to NCBI would leak the user's IP to NCBI,
 * hit their rate limits per visitor, and put upstream URLs in the CSP connect-src.
 * The proxy keeps one allowlisted egress, one rate limit, one audit point.
 *
 * Controls here:
 *   - authentication required, token verified server-side
 *   - per-user rate limit (see RATE_LIMITS.search)
 *   - zod-validated query; no user input ever becomes a host, path or header
 *   - fixed upstream allowlist; the upstream URL is rebuilt from a template
 *   - 8s timeout, 2 MiB response cap, no redirect following
 *   - generic error bodies; details only in server logs
 */
import { searchQuerySchema, toFieldIssues, type SearchQuery } from '../security/schemas';
import { clientIp, getBearerToken, jsonResponse, problem, requestId } from './http';
import type { RateLimiter } from './rate-limit';

/** Hosts the Worker is allowed to fetch. Nothing else, ever. */
export const UPSTREAM_ALLOWLIST = {
  pubmed: { origin: 'https://eutils.ncbi.nlm.nih.gov', label: 'PubMed (NCBI E-utilities)' },
  europepmc: { origin: 'https://www.ebi.ac.uk', label: 'Europe PMC' },
} as const;

export type UpstreamSource = keyof typeof UPSTREAM_ALLOWLIST;

export const MAX_UPSTREAM_BYTES = 2 * 1024 * 1024;
export const UPSTREAM_TIMEOUT_MS = 8_000;

/**
 * PEDro has no public API and its terms do not allow automated harvesting, so the app
 * returns a deep link the user opens themselves instead of scraping it. Say this out
 * loud rather than pretending the source is proxied.
 */
export function buildPedroLink(query: string): string {
  const params = new URLSearchParams({ q: query });
  return `https://search.pedro.org.au/search-results?${params.toString()}`;
}

/** Rebuild the upstream URL from a template. User input only ever lands in `term`. */
export function buildUpstreamUrl(source: UpstreamSource, q: string, page: number, pageSize: number): URL {
  const allowed = UPSTREAM_ALLOWLIST[source];
  if (!allowed) throw new Error(`source not allowlisted: ${source}`);

  if (source === 'pubmed') {
    const url = new URL('/entrez/eutils/esearch.fcgi', allowed.origin);
    url.searchParams.set('db', 'pubmed');
    url.searchParams.set('term', q);
    url.searchParams.set('retmode', 'json');
    url.searchParams.set('retmax', String(pageSize));
    url.searchParams.set('retstart', String((page - 1) * pageSize));
    url.searchParams.set('tool', 'pt-clinical-hub');
    return url;
  }

  const url = new URL('/europepmc/webservices/rest/search', allowed.origin);
  url.searchParams.set('query', q);
  url.searchParams.set('format', 'json');
  url.searchParams.set('pageSize', String(pageSize));
  url.searchParams.set('page', String(page));
  url.searchParams.set('resultType', 'lite');
  return url;
}

export interface SearchDeps {
  verifyToken(token: string): Promise<{ userId: string; role?: string } | null>;
  userLimiter: RateLimiter;
  ipLimiter?: RateLimiter;
  fetchImpl?: typeof fetch;
  log?: (event: string, fields: Record<string, unknown>) => void;
}

function parseQuery(req: Request, body: unknown): Record<string, unknown> {
  const url = new URL(req.url);
  if (req.method === 'POST') return (body ?? {}) as Record<string, unknown>;
  const raw: Record<string, unknown> = {};
  for (const [key, value] of url.searchParams) {
    if (key === 'sources') raw.sources = value.split(',').map((s) => s.trim()).filter(Boolean);
    else raw[key] = value;
  }
  return raw;
}

async function readCapped(res: Response, maxBytes: number): Promise<string | null> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(joined);
}

export async function handleSearch(req: Request, deps: SearchDeps): Promise<Response> {
  const rid = requestId(req);
  const log = deps.log ?? (() => {});
  const fetchImpl = deps.fetchImpl ?? fetch;

  if (req.method !== 'GET' && req.method !== 'POST') {
    return problem(405, 'method_not_allowed', 'Method not allowed', {}, { Allow: 'GET, POST' });
  }

  if (deps.ipLimiter) {
    const ipDecision = await deps.ipLimiter.check(clientIp(req));
    if (!ipDecision.allowed) {
      return problem(429, 'rate_limited', 'Too many requests', { requestId: rid }, {
        'Retry-After': String(ipDecision.retryAfterSec),
      });
    }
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
    log('search.rate_limited', { rid, userId: user.userId, rule: decision.rule });
    return problem(429, 'rate_limited', 'Too many searches. Try again shortly.', { requestId: rid }, {
      'Retry-After': String(decision.retryAfterSec),
      'X-RateLimit-Limit': String(decision.limit),
      'X-RateLimit-Remaining': '0',
    });
  }

  let body: unknown = null;
  if (req.method === 'POST') {
    const contentType = req.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return problem(415, 'unsupported_media_type', 'Expected application/json');
    }
    const text = await req.text();
    if (text.length > 8_192) return problem(413, 'payload_too_large', 'Request too large');
    try {
      body = JSON.parse(text);
    } catch {
      return problem(400, 'invalid_json', 'Body must be valid JSON');
    }
  }

  const parsed = searchQuerySchema.safeParse(parseQuery(req, body));
  if (!parsed.success) {
    return problem(400, 'invalid_query', 'Check the search parameters', { fields: toFieldIssues(parsed.error) });
  }
  const query: SearchQuery = parsed.data;

  const proxied = query.sources.filter((s): s is UpstreamSource => s in UPSTREAM_ALLOWLIST);
  const results: Array<Record<string, unknown>> = [];
  const errors: Array<{ source: string; message: string }> = [];

  await Promise.all(
    proxied.map(async (source) => {
      const upstream = buildUpstreamUrl(source, query.q, query.page, query.pageSize);
      // Belt and braces: the URL was rebuilt from a template, but assert the host anyway.
      if (!upstream.origin.startsWith(UPSTREAM_ALLOWLIST[source].origin)) {
        errors.push({ source, message: 'upstream not allowlisted' });
        return;
      }
      try {
        const res = await fetchImpl(upstream.toString(), {
          method: 'GET',
          redirect: 'error',
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
          headers: {
            Accept: 'application/json',
            'User-Agent': 'PTClinicalHub/1.0 (personal study app)',
          },
        });
        if (!res.ok) {
          errors.push({ source, message: 'upstream error' });
          log('search.upstream_status', { rid, source, status: res.status });
          return;
        }
        const text = await readCapped(res, MAX_UPSTREAM_BYTES);
        if (text === null) {
          errors.push({ source, message: 'upstream response too large' });
          log('search.upstream_too_large', { rid, source });
          return;
        }
        results.push({ source, payload: JSON.parse(text) });
      } catch (err) {
        errors.push({ source, message: 'upstream unavailable' });
        log('search.upstream_failed', { rid, source, error: String((err as Error)?.name ?? 'error') });
      }
    }),
  );

  const externalLinks = query.sources.includes('pedro')
    ? [{ source: 'pedro', url: buildPedroLink(query.q), note: 'PEDro has no public API; opens in a new tab.' }]
    : [];

  log('search.ok', { rid, userId: user.userId, sources: query.sources.join(','), mode: query.mode });

  return jsonResponse({
    query: { q: query.q, mode: query.mode, page: query.page, pageSize: query.pageSize, lang: query.lang },
    results,
    externalLinks,
    errors: errors.length ? errors : undefined,
    requestId: rid,
  });
}
