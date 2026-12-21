#!/usr/bin/env node
/**
 * Fails the build if a service-role key (or anything that looks like one) can
 * reach the browser.
 *
 * Run with: npm run check:secrets
 *
 * What it checks, in the paths that actually ship or run in CI:
 *   - the literal string "service_role" (a column, a var name, a pasted key)
 *   - any JWT whose payload says "role": "service_role"
 *   - .env files that define a service key
 * Documentation is excluded on purpose: docs/security.md has to be able to
 * name the thing it warns about.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
// Files that ship to the browser: a service key here is a breach. Server-only
// code (src/server, src/backend) and test fixtures are not in this list.
const SHIPPED = ['src/components', 'src/lib', 'src/i18n', 'src/data', 'src/integrations', 'src/App.tsx', 'src/main.tsx', 'public', 'index.html', '.github'];
// Files that run in CI or on the server: a service_role *JWT* is a leak here,
// but the role name itself legitimately appears in SQL and tests.
const RUNNABLE = ['scripts', 'supabase/schema.sql', 'supabase/tests'];
// `tests` is skipped: the security suite ships synthetic, unsigned JWTs as
// fixtures to prove this scanner catches them. Shipping code and CI scripts are
// still scanned strictly.
const SKIP_DIRS = new Set(['node_modules', '.git', '.test-build', 'dist', 'coverage', 'tests']);
const TEXT_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|html|css|sql|yml|yaml|sh|env|example)$/;
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

const problems = [];
let scanned = 0;

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function checkFile(path, { literal = false } = {}) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return;
  }
  scanned += 1;
  const rel = relative(ROOT, path);

  text.split('\n').forEach((line, index) => {
    const where = `${rel}:${index + 1}`;
    if (literal && /service_role/i.test(line)) {
      problems.push(`${where} mentions service_role`);
    }
    for (const token of line.match(JWT) ?? []) {
      const payload = decodeJwtPayload(token);
      if (payload?.role === 'service_role') {
        problems.push(`${where} contains a service_role JWT`);
      }
    }
  });
}

function walk(target, options) {
  const full = join(ROOT, target);
  let info;
  try {
    info = statSync(full);
  } catch {
    return;
  }
  if (info.isFile()) {
    if (TEXT_EXT.test(full) || full.endsWith('.env') || full.includes('.env.')) {
      checkFile(full, options);
    }
    return;
  }
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(join(target, entry.name), options);
    } else if (TEXT_EXT.test(entry.name) || entry.name.startsWith('.env')) {
      checkFile(join(full, entry.name), options);
    }
  }
}

for (const target of SHIPPED) walk(target, { literal: true });
for (const target of RUNNABLE) walk(target, { literal: false });

// A committed .env is a leak even when the key is not a service key.
for (const name of ['.env', '.env.local', '.env.production']) {
  try {
    statSync(join(ROOT, name));
    problems.push(`${name} exists in the repo (it belongs in .gitignore)`);
  } catch {
    // good: not committed
  }
}

if (problems.length > 0) {
  console.error(`check-secrets: ${problems.length} problem(s) in ${scanned} files`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`check-secrets: ${scanned} files scanned, no service-role key and no committed .env`);
