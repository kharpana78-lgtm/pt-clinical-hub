import { describe, expect, it } from 'vitest'
import { regionLabel, searchStructures, structureById } from './anatomy'

describe('searchStructures', () => {
  it('finds a bone by its English name and prefers the bone over a ligament named after it', () => {
    const results = searchStructures('femur')
    expect(results[0]?.en).toBe('Femur')
    expect(results.every((row) => row.en.toLowerCase().includes('femur'))).toBe(true)
  })

  it('matches a partial word', () => {
    const results = searchStructures('supraspin')
    expect(results.some((row) => row.en === 'Supraspinatus muscle')).toBe(true)
  })

  it('matches the Latin name', () => {
    const results = searchStructures('os femoris')
    expect(results[0]?.en).toBe('Femur')
  })

  it('matches an Arabic name without diacritics and with the alef forms folded', () => {
    const results = searchStructures('عظم الفخذ')
    expect(results[0]?.en).toBe('Femur')
    expect(searchStructures('الرباط الصليبي الامامي')[0]?.en).toBe('Anterior cruciate ligament')
  })

  it('returns nothing for a name that is not in the model, or for a single letter', () => {
    expect(searchStructures('xyzz plexus')).toEqual([])
    expect(searchStructures('f')).toEqual([])
  })

  it('carries the layer and the region page for every hit', () => {
    const [row] = searchStructures('anterior cruciate')
    expect(row?.layer).toBe('ligaments')
    expect(row?.site).toBe('knee')
    expect(structureById(row!.id)?.en).toBe(row!.en)
  })

  it('labels a region in both languages', () => {
    expect(regionLabel('knee', 'en')).toBe('Knee')
    expect(regionLabel('knee', 'ar')).toBe('الركبة')
  })
})

describe('section cache key', () => {
  it('ignores the file name, page numbers and repeated running headers', async () => {
    const { normaliseSectionText } = await import('./study')
    const a = 'Rotator cuff\nPage 3\nThe cuff centres the head.\n12\n'
    const b = 'ROTATOR CUFF   \nPage 3\nThe cuff centres the head.\n\n'
    expect(normaliseSectionText(a)).toBe(normaliseSectionText(b))
  })
})
