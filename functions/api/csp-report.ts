// POST /api/csp-report -> collect CSP violations. Bounded, redacted, never echoed back.
import { clientIp, problem, requestId } from '../../src/server/http';
import { MemoryRateLimitStore, RATE_LIMITS, createRateLimiter } from '../../src/server/rate-limit';
import { makeLogger, redact } from '../../src/server/log';

const store = new MemoryRateLimitStore();
const limiter = createRateLimiter({ rules: RATE_LIMITS.cspReport, store, keyPrefix: 'csp' });
const log = makeLogger();

const MAX_REPORT_BYTES = 8 * 1024;

export const onRequest = async (context: any) => {
  const request: Request = context.request;
  const rid = requestId(request);
  if (request.method !== 'POST') {
    return problem(405, 'method_not_allowed', 'Method not allowed', {}, { Allow: 'POST' });
  }
  const decision = await limiter.check(clientIp(request));
  if (!decision.allowed) {
    return new Response(null, { status: 429, headers: { 'Retry-After': String(decision.retryAfterSec) } });
  }
  const text = await request.text();
  if (text.length > MAX_REPORT_BYTES) return problem(413, 'payload_too_large', 'Report too large');

  // Reports are attacker-influenced: log only the directive, the blocked URI and a request id.
  try {
    const body = JSON.parse(text);
    const report = body?.['csp-report'] ?? body?.[0]?.body ?? {};
    log('csp.violation', {
      rid,
      directive: redact(String(report['violated-directive'] ?? report.effectiveDirective ?? 'unknown')).slice(0, 120),
      blocked: redact(String(report['blocked-uri'] ?? report.blockedURL ?? 'unknown')).slice(0, 200),
    });
  } catch {
    log('csp.unparseable', { rid });
  }
  return new Response(null, { status: 204 });
};
