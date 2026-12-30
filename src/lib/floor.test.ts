import { describe, expect, it } from 'vitest'
import { packIsThin } from './lectures'
import { partsPresent, type SectionStudy } from './study'

// A 252-word section: 1,426 characters without spaces.
const chars = 1426
const asked = ['points', 'practical', 'cards']

const thin: SectionStudy = {
  summary: '',
  keyPoints: Array.from({ length: 7 }, (_, index) => `نقطة رقم ${index} عن supraspinatus في الكتف`),
  practical: ['خطوة واحدة فقط عن وضعية المريض'],
  questions: [],
  examPrediction: [],
  tables: [],
  flashcards: Array.from({ length: 5 }, (_, index) => ({ front: `سؤال ${index}`, back: `جواب ${index}` })),
  mindMap: [],
  spokenSummary: '',
}

const full: SectionStudy = {
  ...thin,
  keyPoints: Array.from({ length: 12 }, (_, index) => `نقطة رقم ${index} عن supraspinatus في الكتف`),
  practical: Array.from({ length: 3 }, (_, index) => `خطوة رقم ${index} عن وضعية المريض ويد الطالب`),
  flashcards: Array.from({ length: 7 }, (_, index) => ({ front: `سؤال ${index}`, back: `جواب ${index}` })),
}

describe('the floor a new pack is held to', () => {
  it('refuses the 7 point, 1 practical, 5 card answer the tester was given', () => {
    expect(packIsThin(thin, asked, chars)).toBe(true)
  })

  it('accepts the same parts at the counts a normal section carries', () => {
    expect(packIsThin(full, asked, chars)).toBe(false)
  })

  it('reads a pack saved before the floor exactly as it was read', () => {
    // No strict flag: the old floors, so the thin one still counts as present.
    expect(partsPresent(thin, 'x'.repeat(chars), asked, false)).toEqual(['points', 'practical', 'cards'])
  })

  it('reads a new pack by the strict floor', () => {
    expect(partsPresent(thin, 'x'.repeat(chars), asked, true)).toEqual([])
    expect(partsPresent(full, 'x'.repeat(chars), asked, true)).toEqual(['points', 'practical', 'cards'])
  })
})
