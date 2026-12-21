#!/usr/bin/env node
/**
 * Source-level secret scan.
 *
 * The dist scan proves nothing secret reaches the bundle. This one catches the mistake
 * earlier: a literal key typed into a source file, which is exactly what happens in an
 * adapter module (an LLM adapter, a PubMed adapter, a local model adapter) written in a
 * hurry.
 *
 * Scans every source file under the module roots it discovers (src/<module>/, functions/,
 * security/, scripts/, plus root config files), so new folders such as src/router,
 * src/rag and src/local are covered the moment they exist, with no config change.
 *
 * Usage: node scripts/check-source-secrets.mjs [--root .] [--quiet]
 * Exit: 0 clean, 1 findings, 2 bad root.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const root = flag('--root', '.');
const quiet = argv.includes('--quiet');

if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`check-source-secrets: no directory at "${root}"`);
  process.exit(2);
}

const SCAN_ROOTS = ['src', 'functions', 'security', 'scripts'];
const ROOT_FILES = ['vite.config.ts', 'vite.config.js', 'next.config.js', 'wrangler.toml'];
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.svelte-kit', 'tests', 'test', 'docs', 'public']);
const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|toml|yaml|yml)$/;

const PLACEHOLDER = /^(?:<.*>|\$\{.*\}|your[-_ ]|example|placeholder|changeme|replace[-_ ]?me|xxx+|todo|dummy|test[-_ ]?key|fake)/i;

const RULES = [
  { id: 'jwt-literal', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, why: 'JWT-shaped literal in source' },
  { id: 'supabase-secret', re: /\bsb_secret_[A-Za-z0-9_-]{16,}/g, why: 'Supabase secret key' },
  { id: 'openai-key', re: /\bsk-[A-Za-z0-9_-]{20,}/g, why: 'OpenAI-style key' },
  { id: 'anthropic-key', re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g, why: 'Anthropic key' },
  { id: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g, why: 'Google API key' },
  { id: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{20,}/g, why: 'GitHub token' },
  { id: 'aws-key', re: /\bAKIA[0-9A-Z]{16}\b/g, why: 'AWS access key' },
  { id: 'private-key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, why: 'private key block' },
  { id: 'postgres-url', re: /postgres(ql)?:\/\/[^:\s"'`]+:[^@\s"'`]+@/g, why: 'database URL with password' },
  { id: 'service-role-literal', re: /service_role["']?\s*[:=]\s*["'][A-Za-z0-9._-]{20,}["']/g, why: 'service_role key assigned in source' },
];

// A key-ish variable assigned a long string literal, or an env var with a literal fallback.
const ASSIGNMENT_RULES = [
  {
    id: 'literal-key-assignment',
    re: /(?:api[_-]?key|apikey|secret|access[_-]?token|auth[_-]?token|password|service[_-]?role[_-]?key|private[_-]?key)\s*[:=]\s*['"`]([^'"`\n]{12,})['"`]/gi,
    why: 'literal secret assigned to a key-like variable',
  },
  {
    id: 'env-literal-fallback',
    re: /(?:process\.env|import\.meta\.env)\.[A-Z0-9_]+\s*(?:\|\||\?\?)\s*['"`]([^'"`\n]{12,})['"`]/g,
    why: 'hardcoded fallback for an environment secret',
  },
];

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && SOURCE_EXT.test(entry.name)) out.push(full);
  }
  return out;
}

const files = [];
const moduleDirs = [];
for (const scanRoot of SCAN_ROOTS) {
  const abs = join(root, scanRoot);
  if (!existsSync(abs)) continue;
  files.push(...walk(abs));
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    if (entry.isDirectory() && !SKIP_DIRS.has(entry.name)) moduleDirs.push(`${scanRoot}/${entry.name}`);
  }
}
for (const name of ROOT_FILES) {
  const abs = join(root, name);
  if (existsSync(abs) && statSync(abs).isFile()) files.push(abs);
}

const findings = [];

function isPlaceholder(value) {
  const text = String(value).trim();
  return text.length < 12 || PLACEHOLDER.test(text) || /^(.)\1+$/.test(text);
}

for (const file of files) {
  const rel = relative(root, file);
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('#')) return;

    for (const rule of RULES) {
      for (const match of line.matchAll(rule.re)) {
        findings.push({ file: rel, line: index + 1, rule: rule.id, why: rule.why, sample: mask(match[0]) });
      }
    }
    for (const rule of ASSIGNMENT_RULES) {
      for (const match of line.matchAll(rule.re)) {
        const value = match[1] ?? '';
        if (isPlaceholder(value)) continue;
        if (/process\.env|import\.meta\.env/.test(value)) continue;
        findings.push({ file: rel, line: index + 1, rule: rule.id, why: rule.why, sample: mask(value) });
      }
    }
  });
}

function mask(value) {
  const text = String(value);
  return text.length <= 10 ? text : `${text.slice(0, 6)}...(${text.length} chars)`;
}

if (!quiet) {
  console.log(`scanned ${files.length} source files`);
  console.log(`module folders covered: ${moduleDirs.length ? moduleDirs.sort().join(', ') : '(none)'}`);
  for (const f of findings) console.error(`FAIL  ${f.file}:${f.line} ${f.rule} - ${f.why} [${f.sample}]`);
  console.log(findings.length === 0 ? 'OK: no literal keys in source' : `${findings.length} finding(s)`);
}

process.exit(findings.length === 0 ? 0 : 1);
