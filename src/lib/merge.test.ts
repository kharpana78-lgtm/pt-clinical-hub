import { describe, expect, it } from 'vitest'
import { mergeRecords, recordId, type SyncRecord } from './merge'

const rec = (id: string, updatedAt: number, extra: Partial<SyncRecord> = {}): SyncRecord => ({
  id,
  kind: 'notes',
  updatedAt,
  payload: { id },
  ...extra,
})

describe('mergeRecords', () => {
  it('sends local-only records to the cloud and takes cloud-only records', () => {
    const result = mergeRecords([rec('notes:a', 10)], [rec('notes:b', 20)])
    expect(result.toRemote.map((r) => r.id)).toEqual(['notes:a'])
    expect(result.toLocal.map((r) => r.id)).toEqual(['notes:b'])
    expect(result.conflicts).toEqual([])
  })

  it('keeps the newer local copy when both sides changed', () => {
    const result = mergeRecords([rec('notes:a', 30)], [rec('notes:a', 20)])
    expect(result.toRemote).toHaveLength(1)
    expect(result.toLocal).toHaveLength(0)
    expect(result.conflicts).toEqual(['notes:a'])
  })

  it('takes the cloud copy when it is newer', () => {
    const result = mergeRecords([rec('notes:a', 5)], [rec('notes:a', 9)])
    expect(result.toLocal).toHaveLength(1)
    expect(result.toRemote).toHaveLength(0)
  })

  it('moves nothing when timestamps match', () => {
    const result = mergeRecords([rec('notes:a', 7)], [rec('notes:a', 7)])
    expect(result.toLocal).toHaveLength(0)
    expect(result.toRemote).toHaveLength(0)
    expect(result.conflicts).toEqual([])
  })

  it('propagates deletions as tombstones', () => {
    const result = mergeRecords([rec('notes:a', 40, { deleted: true })], [rec('notes:a', 10)])
    expect(result.toRemote[0].deleted).toBe(true)
  })

  it('namespaces ids by store', () => {
    expect(recordId('kv', 'x')).toBe('kv:x')
    expect(recordId('saved', 'x')).toBe('saved:x')
  })
})
