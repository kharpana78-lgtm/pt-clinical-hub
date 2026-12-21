#!/usr/bin/env node
/**
 * Fails the build if a bundled artifact looks like it contains a secret.
 *
 * Only a Supabase anon (publishable) key may ship. That key is itself a JWT,
 * so JWTs are decoded and allowed only when their payload role is "anon" or
 * "authenticated"; anything claiming service_role fails the build.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, extname } from 'node:path'

const ROOTS = ['dist', 'dist-single']
const TEXT_EXTENSIONS = new Set(['.html', '.js', '.css', '.mjs', '.json', '.map', '.svg', '.txt'])
const MAX_BYTES = 40 * 1024 * 1024

const PATTERNS = [
  { name: 'Supabase service_role claim', regex: /service_role/gi },
  { name: 'Supabase secret key', regex: /sb_secret_[A-Za-z0-9_-]{10,}/g },
  { name: 'Private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'AWS access key id', regex: /AKIA[0-9A-Z]{16}/g },
  { name: 'Generic bearer secret', regex: /(?:api[_-]?secret|client[_-]?secret)\s*[:=]\s*["'][A-Za-z0-9/+_-]{24,}["']/gi },
]

const JWT = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const stats = statSync(full)
    if (stats.isDirectory()) walk(full, files)
    else if (stats.size <= MAX_BYTES && TEXT_EXTENSIONS.has(extname(full))) files.push(full)
  }
  return files
}

function jwtRole(token) {
  const payload = token.split('.')[1]
  try {
    const json = Buffer.from(payload, 'base64url').toString('utf8')
    const parsed = JSON.parse(json)
    return typeof parsed.role === 'string' ? parsed.role : 'unknown'
  } catch {
    return 'unreadable'
  }
}

const findings = []
let scanned = 0

for (const root of ROOTS) {
  if (!existsSync(root)) continue
  for (const file of walk(root)) {
    const text = readFileSync(file, 'utf8')
    scanned += 1
    for (const pattern of PATTERNS) {
      const matches = text.match(pattern.regex)
      if (matches) findings.push(`${file}: ${pattern.name} (${matches.length} match)`)
    }
    for (const token of text.match(JWT) ?? []) {
      const role = jwtRole(token)
      if (role !== 'anon' && role !== 'authenticated') {
        findings.push(`${file}: JWT with role "${role}"`)
      }
    }
  }
}

if (scanned === 0) {
  console.error('check-bundle-secrets: no build output found. Run the build first.')
  process.exit(1)
}

if (findings.length) {
  console.error('check-bundle-secrets: possible secret in bundle')
  for (const finding of [...new Set(findings)]) console.error(`  - ${finding}`)
  process.exit(1)
}

console.log(`check-bundle-secrets: scanned ${scanned} files, no secrets found`)
