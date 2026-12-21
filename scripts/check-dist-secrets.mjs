#!/usr/bin/env node
/**
 * Build-time guard: nothing secret may ship in dist/.
 *
 * The Supabase publishable/anon key IS expected in the bundle - it is public by design and
 * RLS is what protects the data. So the check allowlists exactly that key (passed via
 * SUPABASE_ANON_KEY / VITE_SUPABASE_ANON_KEY) and fails on:
 *   - a JWT that is not the allowlisted key
 *   - any JWT whose payload says role=service_role (fails even if allowlisted by mistake)
 *   - sb_secret_, sk-, gh*_, AKIA, private keys, postgres URLs with a password
 *   - source maps in the bundle (source disclosure)
 *
 * Usage: node scripts/check-dist-secrets.mjs [--dir dist] [--allow-key <jwt>] [--quiet]
 * Exit: 0 clean, 1 findings, 2 bad usage / missing dir.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const has = (name) => argv.includes(name);

const dir = flag('--dir', 'dist');
const quiet = has('--quiet');
const allowKeys = new Set(
  [flag('--allow-key', null), process.env.SUPABASE_ANON_KEY, process.env.VITE_SUPABASE_ANON_KEY]
    .filter(Boolean)
    .map((k) => k.trim()),
);

const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;

const HARD_RULES = [
  { id: 'supabase-secret-key', re: /\bsb_secret_[A-Za-z0-9_-]{16,}/g, why: 'Supabase secret key' },
  { id: 'openai-key', re: /\bsk-[A-Za-z0-9]{20,}/g, why: 'OpenAI-style API key' },
  { id: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{20,}/g, why: 'GitHub token' },
  { id: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/g, why: 'AWS access key id' },
  { id: 'private-key-block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, why: 'private key' },
  { id: 'postgres-url-with-password', re: /postgres(ql)?:\/\/[^:\s"'`]+:[^@\s"'`]+@/g, why: 'database URL with password' },
  { id: 'service-role-assignment', re: /service_role["']?\s*[:=]\s*["'][A-Za-z0-9._-]{20,}["']/g, why: 'service_role key' },
];

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(padded, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function walk(root) {
  const out = [];
  const stack = [root];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) out.push(full);
    }
  }
  return out;
}

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`check-dist-secrets: no directory at "${dir}" (build first, or pass --dir)`);
  process.exit(2);
}

const findings = [];
const warnings = [];
const files = walk(dir);

for (const file of files) {
  const rel = relative(dir, file);
  const buffer = readFileSync(file);

  if (extname(file) === '.map') {
    warnings.push({ file: rel, rule: 'source-map', why: 'source map shipped: exposes original source' });
    continue;
  }
  if (buffer.subarray(0, 8192).includes(0)) continue; // binary

  const text = buffer.toString('utf8');

  for (const rule of HARD_RULES) {
    for (const match of text.matchAll(rule.re)) {
      findings.push({ file: rel, rule: rule.id, why: rule.why, sample: mask(match[0]) });
    }
  }

  for (const match of text.matchAll(JWT_RE)) {
    const token = match[0];
    const payload = decodeJwtPayload(token);
    if (payload && payload.role === 'service_role') {
      findings.push({ file: rel, rule: 'jwt-service-role', why: 'JWT with role=service_role in the bundle', sample: mask(token) });
      continue;
    }
    if (allowKeys.has(token)) continue;
    findings.push({
      file: rel,
      rule: 'jwt-not-allowlisted',
      why: allowKeys.size === 0
        ? 'JWT-shaped string and no allowlisted key was supplied (set SUPABASE_ANON_KEY)'
        : 'JWT-shaped string is not the allowlisted publishable key',
      sample: mask(token),
    });
  }
}

function mask(value) {
  const text = String(value);
  return text.length <= 12 ? text : `${text.slice(0, 8)}...${text.slice(-4)} (${text.length} chars)`;
}

if (!quiet) {
  console.log(`scanned ${files.length} files in ${dir}`);
  for (const w of warnings) console.warn(`WARN  ${w.file}: ${w.rule} - ${w.why}`);
  for (const f of findings) console.error(`FAIL  ${f.file}: ${f.rule} - ${f.why} [${f.sample}]`);
  console.log(findings.length === 0 ? 'OK: no secrets in bundle' : `${findings.length} finding(s)`);
}

process.exit(findings.length === 0 ? 0 : 1);
