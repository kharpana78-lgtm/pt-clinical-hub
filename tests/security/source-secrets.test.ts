import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = join(root, 'scripts/check-source-secrets.mjs');

function tree(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'srcscan-'));
  for (const [path, content] of Object.entries(files)) {
    const full = join(dir, path);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return dir;
}

function scan(dir: string) {
  const result = spawnSync('node', [script, '--root', dir], { encoding: 'utf8' });
  return { status: result.status ?? 1, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

describe('source secret scan', () => {
  it('passes a tree that reads keys from the environment', () => {
    const dir = tree({
      'src/rag/embed.ts': 'export const key = process.env.OPENAI_API_KEY;\nexport const url = process.env.SUPABASE_URL!;',
      'src/local/adapter.ts': 'const apiKey = import.meta.env.VITE_PUBLIC_FLAG;',
    });
    const result = scan(dir);
    expect(result.status, result.out).toBe(0);
  });

  it('fails on a literal key in an adapter module', () => {
    const dir = tree({ 'src/rag/openai-adapter.ts': "const apiKey = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz';" });
    const result = scan(dir);
    expect(result.status).toBe(1);
    expect(result.out).toContain('literal-key-assignment');
  });

  it('fails on a hardcoded fallback for an environment secret', () => {
    const dir = tree({
      'src/router/llm.ts': "const key = process.env.OPENAI_API_KEY || 'sk-abcdefghijklmnopqrstuvwxyz';",
    });
    const result = scan(dir);
    expect(result.status).toBe(1);
    expect(result.out).toContain('env-literal-fallback');
  });

  it('covers the router, rag and local module folders', () => {
    const dir = tree({
      'src/router/route.ts': "export const k = 'sb_secret_abcdefghijklmnopqrstuvwx';",
      'src/rag/store.ts': "export const t = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c2lnbmF0dXJlLXNpZ25hdHVyZQ';",
      'src/local/model.ts': "export const u = 'postgresql://postgres:hunter2@db.x.supabase.co:5432/postgres';",
    });
    const result = scan(dir);
    expect(result.status).toBe(1);
    for (const folder of ['src/router', 'src/rag', 'src/local']) {
      expect(result.out, folder).toContain(folder);
    }
    expect(result.out).toContain('module folders covered');
  });

  it('ignores placeholders and comments', () => {
    const dir = tree({
      'src/router/adapter.ts': [
        "// const apiKey = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz';",
        "const apiKey = 'your-api-key-here';",
        "const secret = '<INSERT_SECRET>';",
      ].join('\n'),
    });
    const result = scan(dir);
    expect(result.status, result.out).toBe(0);
  });

  it('passes on this repository as committed', () => {
    const result = scan(root);
    expect(result.status, result.out).toBe(0);
  });

  it('scans the hub tree when it exists', () => {
    const hub = '/downloads/hub';
    if (!existsSync(hub)) {
      expect(true).toBe(true);
      return;
    }
    const result = scan(hub);
    expect(result.status, result.out).toBe(0);
  });
});
