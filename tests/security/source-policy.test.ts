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

// Runtime code: everything that ships or runs on a request.
const runtimeFiles = [
  ...walk(join(root, 'src')),
  ...walk(join(root, 'functions')),
  ...walk(join(root, 'security')),
];
// Build tooling runs on a developer's machine before anything ships. It is scanned
// by the same rules, except that a build script is allowed to ask git a question -
// which is the one place a process is started on purpose.
const buildFiles = [...walk(join(root, 'scripts'))];
const sourceFiles = [...runtimeFiles, ...buildFiles];

const SANITIZER = join(root, 'src/security/sanitize.ts');
const CANVAS = join(root, 'src/lib/canvas.ts');
const TEST_FILE = /tests?\//;

function hits(pattern: RegExp, allowed: string[] = [], files: string[] = sourceFiles) {
  const found: string[] = [];
  for (const file of files) {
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
  it('never spawns a process or touches a shell in runtime code (CWE-78, CWE-77)', () => {
    expect(hits(/child_process|execSync|execFile|spawnSync|\bspawn\(/, [], runtimeFiles)).toEqual([]);
  });

  it('the only process a build script starts is the fixed git query that dates the content', () => {
    const spawnPattern = /child_process|execSync|execFile|spawnSync|\bspawn\(/;
    const offenders = hits(spawnPattern, [], buildFiles);
    // One file, one import, and the command it runs is built from literals only.
    expect(offenders.map((line) => line.split(':')[0])).toEqual([
      'scripts/content/build_meta.mjs',
      'scripts/content/build_meta.mjs',
    ]);
    const build = readFileSync(join(root, 'scripts/content/build_meta.mjs'), 'utf8');
    expect(build).toContain("import { execSync } from 'node:child_process'");
    expect(build).not.toMatch(/process\.(argv|env)/);
    // A command may only interpolate the fixed list of data files declared in the
    // same file; the write of the result is a local object, not a command.
    const commands = build.match(/run\(`[^`]+`\)/g) ?? [];
    expect(commands.length).toBeGreaterThan(0);
    for (const command of commands) {
      for (const slot of command.match(/\$\{[^}]+\}/g) ?? []) {
        expect(slot).toBe('${files.join(\' \')}');
      }
    }
    // Every command handed to execSync is a literal git call defined in this file.
    for (const command of commands) expect(command).toMatch(/^run\(`git /);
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

  it('confines DOM access to the sanitizer module and the canvas the OCR reader draws on', () => {
    const files = sourceFiles.filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('/server/'));
    for (const file of files) {
      if (file === SANITIZER || file === CANVAS) continue;
      const text = readFileSync(file, 'utf8');
      expect(text, relative(root, file)).not.toMatch(/document\.(createElement|body|write)/);
    }
  });

  it('the canvas module makes a canvas and nothing else', () => {
    // The single exception is a drawing surface for a scanned page. It creates no
    // markup, so it is asserted here rather than trusted.
    const text = readFileSync(CANVAS, 'utf8');
    expect(text.match(/document\.\w+/g)).toEqual(['document.createElement']);
    expect(text).toContain("createElement('canvas')");
    expect(text).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });
});
