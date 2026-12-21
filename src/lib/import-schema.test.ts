import { describe, expect, it } from 'vitest'
import { IMPORT_LIMITS, validateImportBundle } from './import-schema'

const valid = {
  app: 'pt-clinical-hub',
  version: 1,
  exportedAt: new Date().toISOString(),
  folders: [{ id: 'f1', name: 'Shoulder', createdAt: 1 }],
  saved: [{ id: 's1', folderId: 'f1', title: 'Record', source: 'PubMed', kind: 'article', createdAt: 2 }],
  notes: [{ id: 'n1', title: 'Note', body: 'Body', updatedAt: 3 }],
  kv: [{ key: 'seeded', value: true, updatedAt: 4 }],
}

describe('import validation', () => {
  it('accepts a valid bundle and caps the counts', () => {
    const result = validateImportBundle(valid)
    expect(result.folders).toHaveLength(1)
    expect(result.notes[0].body).toBe('Body')
  })

  it('parses a JSON string', () => {
    expect(validateImportBundle(JSON.stringify(valid)).saved).toHaveLength(1)
  })

  it('rejects other applications and versions', () => {
    expect(() => validateImportBundle({ ...valid, app: 'other' })).toThrow(/not a hub export/)
    expect(() => validateImportBundle({ ...valid, version: 2 })).toThrow(/unsupported export version/)
  })

  it('rejects oversized files before parsing', () => {
    const huge = 'x'.repeat(IMPORT_LIMITS.rawBytes + 1)
    expect(() => validateImportBundle(huge)).toThrow(/too large/)
  })

  it('rejects too many records and oversized fields', () => {
    const folders = Array.from({ length: IMPORT_LIMITS.folders + 1 }, (_, index) => ({
      id: `f${index}`,
      name: 'x',
      createdAt: 1,
    }))
    expect(() => validateImportBundle({ ...valid, folders })).toThrow(/more than/)
    expect(() =>
      validateImportBundle({ ...valid, notes: [{ id: 'n', title: 't', body: 'y'.repeat(IMPORT_LIMITS.bodyLength + 1), updatedAt: 1 }] }),
    ).toThrow(/exceeds/)
  })

  it('rejects malformed records', () => {
    expect(() => validateImportBundle({ ...valid, folders: [{ id: 5 }] })).toThrow(/must be a string/)
    expect(() => validateImportBundle('{not json')).toThrow(/not valid JSON/)
  })
})
