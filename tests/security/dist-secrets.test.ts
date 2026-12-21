import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = join(root, 'scripts/check-dist-secrets.mjs');

const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt = (payload: Record<string, unknown>) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.${'s'.repeat(43)}`;

const ANON = jwt({ iss: 'https://x.supabase.co/auth/v1', role: 'anon', ref: 'x', exp: 2000000000 });
const SERVICE = jwt({ iss: 'https://x.supabase.co/auth/v1', role: 'service_role', ref: 'x', exp: 2000000000 });

function fixture(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'distscan-'));
  mkdirSync(join(dir, 'assets'), { recursive: true });
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content, 'utf8');
  return dir;
}

function scan(dir: string, allowKey?: string) {
  const result = spawnSync('node', [script, '--dir', dir], {
    encoding: 'utf8',
    env: { ...process.env, SUPABASE_ANON_KEY: allowKey ?? '' },
  });
  return { status: result.status ?? 1, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

describe('dist secret scanner', () => {
  it('passes a bundle that only contains the allowlisted publishable key', () => {
    const dir = fixture({
      'assets/index.js': `const url="https://x.supabase.co";const key="${ANON}";`,
      'index.html': '<div id="root"></div>',
    });
    const result = scan(dir, ANON);
    expect(result.status).toBe(0);
    expect(result.out).toContain('no secrets in bundle');
  });

  it('fails when the publishable key is shipped but not allowlisted', () => {
    const dir = fixture({ 'assets/index.js': `const key="${ANON}";` });
    const result = scan(dir);
    expect(result.status).toBe(1);
    expect(result.out).toContain('jwt-not-allowlisted');
  });

  it('fails on a service_role JWT even if it were allowlisted', () => {
    const dir = fixture({ 'assets/index.js': `const key="${SERVICE}";` });
    const result = scan(dir, SERVICE);
    expect(result.status).toBe(1);
    expect(result.out).toContain('jwt-service-role');
  });

  it('fails on a Supabase secret key, API keys and database URLs', () => {
    const dir = fixture({
      'assets/a.js': 'const k="sb_secret_abcdefghijklmnopqrst";',
      'assets/b.js': 'const k="sk-abcdefghijklmnopqrstuvwx";',
      'assets/c.js': 'const u="postgresql://postgres:hunter2@db.x.supabase.co:5432/postgres";',
      'assets/d.js': 'const g="ghp_' + 'a'.repeat(36) + '";',
    });
    const result = scan(dir, ANON);
    expect(result.status).toBe(1);
    for (const rule of ['supabase-secret-key', 'openai-key', 'postgres-url-with-password', 'github-token']) {
      expect(result.out, rule).toContain(rule);
    }
  });

  it('warns about shipped source maps', () => {
    const dir = fixture({ 'assets/index.js': 'console.log(1)', 'assets/index.js.map': '{"version":3}' });
    const result = scan(dir, ANON);
    expect(result.status).toBe(0);
    expect(result.out).toContain('source-map');
  });

  it('fails loudly when there is no build output', () => {
    const result = scan(join(tmpdir(), 'definitely-missing-dist-dir'));
    expect(result.status).toBe(2);
    expect(result.out).toContain('no directory');
  });

  it('checks the real app bundle when one has been built', () => {
    const candidates = [
      '/downloads/hub/dist',
      join(root, 'dist'),
    ];
    const built = candidates.find((dir) => existsSync(dir));
    if (!built) {
      // Nothing to scan yet: the scanner itself is proven above.
      expect(true).toBe(true);
      return;
    }
    const result = scan(built, process.env.SUPABASE_ANON_KEY ?? '');
    expect(result.status, result.out).toBe(0);
  });
});
