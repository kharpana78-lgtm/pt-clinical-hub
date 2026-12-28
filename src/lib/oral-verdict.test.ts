import { describe, expect, it } from 'vitest'
import { verdictFor } from './oral'

describe('verdictFor', () => {
  it('keeps the grader sentence only when the answer is whole', () => {
    expect(verdictFor(10, [], 'ممتاز، جاوبت على النقطتين بالظبط.')).toBe('ممتاز، جاوبت على النقطتين بالظبط.')
    expect(verdictFor(9, [], '')).toBe('إجابة كاملة، جاوبت على كل النقط.')
  })

  it('never says complete below a full score', () => {
    const complete = 'إجابتك صح ومكتملة بالنسبة للنقط المطلوبة'
    for (let score = 0; score <= 8; score += 1) {
      const verdict = verdictFor(score, ['متى يظهر الـ M potential'], complete)
      expect(verdict).not.toContain('مكتملة')
      expect(verdict).not.toContain('كاملة')
      expect(verdict).toBe('ناقص متى يظهر الـ M potential.')
    }
  })

  it('drops a complete claim even when the grader listed nothing missing', () => {
    expect(verdictFor(5, [], 'إجابتك صح ومكتملة')).toBe('الإجابة ناقصة. راجع النقط اللي تحت.')
  })

  it('names at most two missing points', () => {
    expect(verdictFor(4, ['أ', 'ب', 'ج'])).toBe('ناقص أ، وب.')
  })
})
