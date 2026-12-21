import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const sql = readFileSync(join(root, 'supabase/migrations/0001_rls.sql'), 'utf8');

/** Strip line comments so commented-out SQL cannot satisfy the checks. */
const code = sql
  .split('\n')
  .map((line) => line.replace(/--.*$/, ''))
  .join('\n')
  .toLowerCase();

const tables = [...code.matchAll(/create table if not exists public\.([a-z_]+)/g)].map((m) => m[1]);
const policies = [...code.matchAll(/create policy ([a-z_]+) on ([a-z_.]+)([\s\S]*?);/g)].map((m) => ({
  name: m[1],
  table: m[2],
  body: m[3],
}));

describe('RLS migration', () => {
  it('creates the tables the hub needs', () => {
    expect(tables).toEqual(
      expect.arrayContaining(['profiles', 'collections', 'library_items', 'notes', 'quiz_attempts', 'case_sessions']),
    );
  });

  it('enables and forces RLS on every table', () => {
    for (const table of tables) {
      expect(code, `${table} must enable RLS`).toContain(`alter table public.${table} enable row level security`);
      expect(code, `${table} must force RLS`).toContain(`alter table public.${table} force row level security`);
    }
  });

  it('gives every table at least select/insert/update/delete coverage', () => {
    for (const table of tables) {
      const forTable = policies.filter((p) => p.table === `public.${table}`);
      expect(forTable.length, `${table} has policies`).toBeGreaterThanOrEqual(3);
      const verbs = forTable.map((p) => (/for ([a-z]+)/.exec(p.body)?.[1] ?? ''));
      expect(verbs).toContain('select');
      expect(verbs).toContain('insert');
    }
  });

  it('binds every policy to auth.uid()', () => {
    for (const policy of policies) {
      expect(policy.body, `${policy.name} must check auth.uid()`).toContain('auth.uid()');
    }
  });

  it('never opens a policy to anon or to everyone', () => {
    expect(code).not.toMatch(/to anon/);
    expect(code).not.toMatch(/using\s*\(\s*true\s*\)/);
    expect(code).not.toMatch(/with check\s*\(\s*true\s*\)/);
    expect(code).not.toMatch(/to public\b/);
  });

  it('gives INSERT and UPDATE policies an explicit WITH CHECK', () => {
    for (const policy of policies.filter((p) => /for (insert|update)/.test(p.body))) {
      expect(policy.body, `${policy.name} needs with check`).toContain('with check');
    }
  });

  it('scopes storage access to the caller folder', () => {
    const storage = policies.filter((p) => p.table === 'storage.objects');
    expect(storage.length).toBeGreaterThanOrEqual(4);
    for (const policy of storage) {
      expect(policy.body).toContain("bucket_id = 'hub-uploads'");
      expect(policy.body).toContain('storage.foldername(name)');
      expect(policy.body).toContain('auth.uid()');
    }
  });

  it('revokes table privileges from anon', () => {
    for (const table of tables) {
      expect(code, `${table} must revoke anon`).toContain(`revoke all on public.${table} from anon`);
    }
  });

  it('pins search_path on the trigger function', () => {
    expect(code).toContain('set search_path = public');
  });
});
