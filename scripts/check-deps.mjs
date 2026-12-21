#!/usr/bin/env node
/**
 * Dependency policy: the practical defence against typosquatting and dependency confusion.
 *
 * Rules:
 *   1. A lockfile is committed (npm ci is reproducible; npm install is not).
 *   2. Every version is exact or a caret on a real semver. No "*", "latest", ">=",
 *      git URLs, http tarballs, or file: paths.
 *   3. Every dependency name is on .deps-allowlist.json. A typo'd or newly injected
 *      package cannot install without someone editing that file on purpose.
 *   4. The project itself declares no lifecycle scripts (preinstall/install/postinstall),
 *      so `npm ci --ignore-scripts` never hides a needed step.
 *
 * Usage: node scripts/check-deps.mjs [--dir .] [--write-allowlist]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const root = flag('--dir', '.');
const writeAllowlist = argv.includes('--write-allowlist');

const pkgPath = join(root, 'package.json');
if (!existsSync(pkgPath)) {
  console.error(`check-deps: no package.json in ${root}`);
  process.exit(2);
}
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const lockfiles = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb'];
const hasLock = lockfiles.some((f) => existsSync(join(root, f)));

const problems = [];
const deps = {
  ...(pkg.dependencies ?? {}),
  ...(pkg.devDependencies ?? {}),
  ...(pkg.optionalDependencies ?? {}),
};

if (!hasLock) problems.push('no lockfile committed (expected package-lock.json, pnpm-lock.yaml, yarn.lock or bun.lockb)');

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const CARET = /^\^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
for (const [name, range] of Object.entries(deps)) {
  const value = String(range);
  if (!EXACT.test(value) && !CARET.test(value)) {
    problems.push(`${name}@${value}: not an exact or caret semver range`);
  }
  if (/^(git|git\+ssh|git\+https|https?|file|link|workspace):/.test(value) || value.includes('/')) {
    problems.push(`${name}@${value}: non-registry source`);
  }
}

for (const script of ['preinstall', 'install', 'postinstall']) {
  if (pkg.scripts?.[script]) problems.push(`lifecycle script "${script}" declared in package.json`);
}

const allowPath = join(root, '.deps-allowlist.json');
const current = Object.keys(deps).sort();

if (writeAllowlist) {
  writeFileSync(allowPath, `${JSON.stringify({ allowed: current }, null, 2)}\n`, 'utf8');
  console.log(`wrote ${allowPath} with ${current.length} packages`);
  process.exit(0);
}

if (!existsSync(allowPath)) {
  problems.push('.deps-allowlist.json missing: run node scripts/check-deps.mjs --write-allowlist once, then review it');
} else {
  const allow = new Set(JSON.parse(readFileSync(allowPath, 'utf8')).allowed ?? []);
  for (const name of current) {
    if (!allow.has(name)) problems.push(`${name}: not on the dependency allowlist (review it, then add it deliberately)`);
  }
  for (const name of allow) {
    if (!current.includes(name)) console.log(`note: ${name} is allowlisted but not installed`);
  }
}

if (problems.length) {
  for (const p of problems) console.error(`FAIL  ${p}`);
  console.error(`${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`OK: ${current.length} dependencies, lockfile present, allowlist matches`);
