/**
 * Structured logging with redaction.
 *
 * Never log: access tokens, refresh tokens, the anon/service keys, cookies, full email
 * addresses, or note bodies. Log the user id (a UUID), the event, the route, the outcome
 * and a request id so a client error can be correlated with a server line.
 */
const REDACTIONS: Array<[RegExp, string]> = [
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[jwt]'],
  [/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]'],
  [/\bsb_secret_[A-Za-z0-9_-]+/g, '[supabase-secret]'],
  [/\bsb_publishable_[A-Za-z0-9_-]+/g, '[supabase-publishable]'],
  [/\bsk-[A-Za-z0-9]{16,}/g, '[api-key]'],
  [/\bgh[pousr]_[A-Za-z0-9]{16,}/g, '[github-token]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[aws-key]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]'],
];

export function redact(input: string): string {
  let out = String(input ?? '');
  for (const [pattern, replacement] of REDACTIONS) out = out.replace(pattern, replacement);
  // Control characters would let a value forge log lines.
  return out.replace(/[\u0000-\u001F\u007F]/g, ' ').slice(0, 1_000);
}

export interface LogEntry {
  event: string;
  level: 'info' | 'warn' | 'error';
  ts: string;
  [key: string]: unknown;
}

export function makeLogger(sink: (line: string) => void = (line) => console.log(line)) {
  return (event: string, fields: Record<string, unknown> = {}, level: LogEntry['level'] = 'info') => {
    const entry: LogEntry = { event, level, ts: new Date().toISOString() };
    for (const [key, value] of Object.entries(fields)) {
      entry[key] = typeof value === 'string' ? redact(value) : value;
    }
    sink(JSON.stringify(entry));
  };
}
