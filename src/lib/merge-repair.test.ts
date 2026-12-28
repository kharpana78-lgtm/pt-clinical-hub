import { describe, expect, it } from 'vitest'
import { mergeRepair } from './study'

function study(overrides: Record<string, unknown> = {}) {
  return {
    summary: 's'.repeat(200),
    keyPoints: Array.from({ length: 15 }, (_, i) => `point ${i} `.repeat(4)),
    practical: ['one item'],
    questions: [],
    examPrediction: [],
    tables: [],
    flashcards: [],
    mindMap: [],
    spokenSummary: '',
    ...overrides,
  } as never
}

describe('mergeRepair', () => {
  it('replaces the part it asked for and leaves the others alone', () => {
    const prior = study()
    const fresh = study({ practical: ['a new item'], keyPoints: ['only one new point'] })
    const next = mergeRepair(prior, fresh, ['practical'])
    expect(next.practical).toEqual(['a new item'])
    // Not unioned: the repair asked for العملي, not for the points.
    expect(next.keyPoints).toHaveLength(15)
  })

  it('replaces a part it was asked for, even when the new answer is shorter', () => {
    const prior = study()
    const fresh = study({ keyPoints: Array.from({ length: 6 }, (_, i) => `fresh ${i} `.repeat(4)) })
    const next = mergeRepair(prior, fresh, ['points'])
    expect(next.keyPoints).toHaveLength(6)
    expect(next.practical).toEqual(['one item'])
  })

  it('never deletes a part because the fresh answer for it came back empty', () => {
    const prior = study()
    const fresh = study({ practical: [] })
    const next = mergeRepair(prior, fresh, ['practical'])
    expect(next.practical).toEqual(['one item'])
  })
})
