import { describe, expect, it } from 'vitest'
import { packIsWhole } from './study'

const text = 'The patient lies supine. Apply grade III mobilisation to the glenohumeral joint and repeat ten times.'

function study(overrides: Record<string, unknown> = {}) {
  return {
    summary: 'x'.repeat(200),
    keyPoints: ['a'.repeat(30), 'b'.repeat(30), 'c'.repeat(30)],
    practical: [] as string[],
    questions: [],
    examPrediction: [],
    tables: [],
    flashcards: [],
    mindMap: [],
    spokenSummary: '',
    ...overrides,
  } as never
}

describe('packIsWhole', () => {
  it('refuses a pack whose asked part came back empty', () => {
    // The exact shape the tester hit twice: everything else answered, العملي empty.
    const pack = study({ practical: [] })
    expect(packIsWhole(pack, text, ['summary', 'points', 'practical'])).toBe(false)
  })

  it('accepts the same pack once the practical holds something', () => {
    const pack = study({ practical: ['Grade III mobilisation, ten repetitions'] })
    expect(packIsWhole(pack, text, ['summary', 'points', 'practical'])).toBe(true)
  })

  it('does not ask for a part it was not told to produce', () => {
    const pack = study()
    expect(packIsWhole(pack, text, ['summary', 'points'])).toBe(true)
  })

  it('treats a missing pack as not whole', () => {
    expect(packIsWhole(null, text, ['summary'])).toBe(false)
  })
})
