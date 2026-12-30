import { describe, expect, it } from 'vitest'
import { runOverTime, RUN_WALL_MS } from './runclock'
import { deliveredInEverySlice } from './study'
import { packProgress, type SavedLecture } from './lectures'
import sample from '../data/sample-study.json'

/**
 * The four defects of 30 December, each as a test that would have failed before the
 * fix. They are here together because they were one day's damage, and because three
 * of them were invisible in the source and only showed up in what the page said.
 */

describe('the run clock that refused every press', () => {
  it('treats a clock that never started as a run with its whole wall ahead', () => {
    // This is the bug exactly: `Date.now() - 0 > 4 minutes` is true in 2026, so the
    // guard refused every press before it sent anything.
    expect(runOverTime(0, Date.now())).toBe(false)
  })

  it('treats a missing or future start as not over', () => {
    expect(runOverTime(Number.NaN, Date.now())).toBe(false)
    expect(runOverTime(Date.now() + 5_000, Date.now())).toBe(false)
  })

  it('still stops a run that really has used its wall', () => {
    const now = 1_000_000_000
    expect(runOverTime(now - RUN_WALL_MS - 1, now)).toBe(true)
    expect(runOverTime(now - 1_000, now)).toBe(false)
  })
})

describe('a part answered by only some slices of a section', () => {
  it('does not count a part the first slice answered when the second did not', () => {
    const byChunk = new Map<number, Set<string>>([
      [0, new Set(['summary', 'points', 'cards'])],
      [1, new Set(['summary', 'points'])],
    ])
    // The union would say cards is delivered; the section's flashcards were built
    // from the first half only, so they are not the section's flashcards.
    expect(deliveredInEverySlice(byChunk, [0, 1], 'cards')).toBe(false)
    expect(deliveredInEverySlice(byChunk, [0, 1], 'summary')).toBe(true)
  })

  it('is trivially true when the section was one slice', () => {
    expect(deliveredInEverySlice(new Map([[0, new Set(['cards'])]]), [0], 'cards')).toBe(true)
  })
})

describe('the lecture row that read 0/1 over a saved pack', () => {
  const lecture = (parts: string[], asked: string[]): SavedLecture =>
    ({
      id: 'l',
      title: 't',
      sections: [{ id: 's1', title: 'one', text: 'x'.repeat(4000), pages: [1] }],
      packs: {
        s1: {
          study: {
            summary: 'x'.repeat(200),
            keyPoints: ['نقطة ' + 'ا'.repeat(30), 'نقطة ' + 'ب'.repeat(30), 'نقطة ' + 'ج'.repeat(30)],
            practical: ['خطوة واحدة هنا', 'خطوة ثانية هنا'],
            questions: [
              { stem: 'q', options: ['a', 'b', 'c', 'd'], answer: 0, whyRight: 'r', whyWrong: ['w', 'w', 'w'] },
              { stem: 'q2', options: ['a', 'b', 'c', 'd'], answer: 1, whyRight: 'r', whyWrong: ['w', 'w', 'w'] },
            ],
            examPrediction: ['متوقع', 'متوقع'],
            tables: [{ title: 't', columns: ['a', 'b'], rows: [['1', '2']] }],
            flashcards: [],
            mindMap: [],
            spokenSummary: '',
          },
          parts,
          asked,
          promptVersion: 'test',
          createdAt: 1,
          requests: 19,
        },
      },
      attempts: {},
    }) as unknown as SavedLecture

  it('counts the parts the pack holds, not the sections it was split into', () => {
    const asked = ['summary', 'points', 'practical', 'questions', 'exam', 'tables', 'cards', 'map', 'spoken']
    const held = ['summary', 'points', 'practical', 'questions', 'exam', 'tables']
    const progress = packProgress(lecture(held, asked))
    // The row reads "6/9" instead of "0/1": a saved pack with three empty parts is
    // work still to do, not a lecture that was never generated.
    expect(progress.held).toBe(6)
    expect(progress.asked).toBe(9)
    expect(progress.partial).toBe(1)
  })
})

describe('the record that named a paid route for free answers', () => {
  it('has no paid model name anywhere in the sample pack', () => {
    // The only "arena-router" in the whole build was this sample's _meta.model, and
    // the model line under a real pack printed it as if money had been spent.
    const meta = (sample as unknown as { _meta?: Record<string, unknown> })._meta ?? {}
    expect(meta.model).toBeUndefined()
    expect(JSON.stringify(sample)).not.toContain('arena-router')
  })
})
