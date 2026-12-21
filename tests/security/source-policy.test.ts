import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const sourceFiles = [
  ...walk(join(root, 'src')),
  ...walk(join(root, 'functions')),
  ...walk(join(root, 'security')),
  ...walk(join(root, 'scripts')),
];

const SANITIZER = join(root, 'src/security/sanitize.ts');
const TEST_FILE = /tests?\//;

function hits(pattern: RegExp, allowed: string[] = []) {
  const found: string[] = [];
  for (const file of sourceFiles) {
    if (TEST_FILE.test(file)) continue;
    if (allowed.some((a) => file.endsWith(a))) continue;
    const text = readFileSync(file, 'utf8');
    text.split('\n').forEach((line, index) => {
      if (line.trimStart().startsWith('*') || line.trimStart().startsWith('//')) return;
      if (pattern.test(line)) found.push(`${relative(root, file)}:${index + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  return found;
}

describe('source policy (what the code is allowed to contain)', () => {
  it('never spawns a process or touches a shell (CWE-78, CWE-77)', () => {
    expect(hits(/child_process|execSync|execFile|spawnSync|\bspawn\(/)).toEqual([]);
  });

  it('never evaluates code at runtime (CWE-94, CWE-95)', () => {
    expect(hits(/\beval\s*\(|new Function\s*\(/)).toEqual([]);
  });

  it('never writes HTML through innerHTML outside the sanitizer (CWE-79)', () => {
    const found = hits(/\.innerHTML\s*=|outerHTML\s*=|document\.write/, ['src/security/sanitize.ts']);
    expect(found).toEqual([]);
  });

  it('has no dangerouslySetInnerHTML at all: use the sanitizer + a single wrapper (CWE-79)', () => {
    expect(hits(/dangerouslySetInnerHTML/)).toEqual([]);
  });

  it('never builds SQL by string concatenation (CWE-89)', () => {
    expect(hits(/\.query\(\s*[`'"].*(select|insert|update|delete)\s/i)).toEqual([]);
  });

  it('uses https for every outbound URL', () => {
    const found = hits(/['"`]http:\/\//, ['scripts/gen-headers.mjs']);
    expect(found).toEqual([]);
  });

  it('does not disable TLS verification or follow redirects on upstream calls', () => {
    expect(hits(/rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED/)).toEqual([]);
    const search = readFileSync(join(root, 'src/server/search-proxy.ts'), 'utf8');
    expect(search).toContain("redirect: 'error'");
  });

  it('never uses Math.random for anything security-relevant', () => {
    expect(hits(/Math\.random\(\)/)).toEqual([]);
  });

  it('confines DOM access to the sanitizer module', () => {
    const files = sourceFiles.filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('/server/'));
    for (const file of files) {
      if (file === SANITIZER) continue;
      const text = readFileSync(file, 'utf8');
      expect(text, relative(root, file)).not.toMatch(/document\.(createElement|body|write)/);
    }
  });
});
