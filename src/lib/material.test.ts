import { describe, expect, it } from 'vitest'
import { sectionIsBlank, sectionIsMaterial, sectionWords } from './study'

describe('what counts as material', () => {
  it('refuses a title-only page, whatever its length', () => {
    expect(sectionIsMaterial('Comparison between F-wave and H-reflex')).toBe(false)
    expect(sectionIsBlank('Comparison between F-wave and H-reflex')).toBe(true)
  })

  it('accepts a photographed handout page under the character floor', () => {
    const scanned = [
      'Physical Therapy - 5th year',
      'The H reflex and the F wave',
      '1. The H reflex is the electrical analogue of the stretch reflex.',
      '2. It appears at very low stimulation, before any M potential.',
      '3. The F wave is a late response from antidromic motor firing.',
      '4. H/M ratio compares the maximal H and M amplitudes.',
    ].join('\n')
    expect(scanned.length).toBeLessThan(400)
    expect(sectionWords(scanned)).toBeGreaterThanOrEqual(40)
    expect(sectionIsMaterial(scanned)).toBe(true)
    expect(sectionIsBlank(scanned)).toBe(false)
  })

  it('still accepts a long page by length alone', () => {
    const long = 'word '.repeat(120)
    expect(sectionIsMaterial(long)).toBe(true)
  })

  it('treats an empty or whitespace page as blank', () => {
    expect(sectionIsMaterial('   \n  ')).toBe(false)
    expect(sectionIsBlank('')).toBe(true)
  })
})
