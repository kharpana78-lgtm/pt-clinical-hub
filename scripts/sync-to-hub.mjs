#!/usr/bin/env node
/**
 * Copies the security artefacts into the hub repository layout.
 *
 * The harness in this folder is where the tests run (it owns package.json, vitest and
 * node_modules). This script mirrors the artefacts into /downloads/hub at the paths the
 * project expects, keeping the same relative structure so imports resolve in both trees.
 *
 * Usage:
 *   node scripts/sync-to-hub.mjs [--target /downloads/hub]
 *   node scripts/sync-to-hub.mjs --check      # verify the hub copy matches, do not write
 */
import { readdirSync, readFileSync, mkdirSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const target = flag('--target', '/downloads/hub');
const checkOnly = argv.includes('--check');
const source = new URL('..', import.meta.url).pathname.replace(/\/$/, '');

const INCLUDE = [
  'docs/security',
  'public/_headers',
  'public/csp-meta.html',
  '.github/workflows/security.yml',
  '.gitleaks.toml',
  '.npmrc',
  '.deps-allowlist.json',
  'security',
  'src/security',
  'src/server',
  'functions',
  'supabase',
  'scripts/gen-headers.mjs',
  'scripts/check-dist-secrets.mjs',
  'scripts/check-deps.mjs',
  'scripts/check-source-secrets.mjs',
  'scripts/sync-to-hub.mjs',
  'tests/security',
];

function collect(path, out = []) {
  const abs = join(source, path);
  if (!existsSync(abs)) return out;
  if (statSync(abs).isFile()) {
    out.push(path);
    return out;
  }
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    collect(`${path}/${entry.name}`, out);
  }
  return out;
}

const files = INCLUDE.flatMap((entry) => collect(entry));
const missing = [];
const drifted = [];

for (const rel of files) {
  const from = join(source, rel);
  const to = join(target, rel);
  const content = readFileSync(from);
  if (checkOnly) {
    if (!existsSync(to)) missing.push(rel);
    else if (!readFileSync(to).equals(content)) drifted.push(rel);
    continue;
  }
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, content);
}

if (checkOnly) {
  for (const rel of missing) console.error(`MISSING ${rel}`);
  for (const rel of drifted) console.error(`DRIFT   ${rel}`);
  console.log(`${files.length} files checked, ${missing.length} missing, ${drifted.length} drifted`);
  process.exit(missing.length + drifted.length === 0 ? 0 : 1);
}

console.log(`copied ${files.length} files to ${relative(process.cwd(), target) || target}`);
for (const rel of files.filter((f) => !f.startsWith('tests/') && !f.startsWith('src/'))) console.log(`  ${rel}`);
