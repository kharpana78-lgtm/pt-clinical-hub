import { describe, expect, it } from 'vitest'
import { scoreQuiz } from './quiz'
import type { QuizQuestion } from '../types'

const question = (id: string, correctId: string): QuizQuestion => ({
  id,
  stem: { en: 'stem', ar: 'سؤال' },
  options: [
    { id: 'a', text: { en: 'a', ar: 'أ' } },
    { id: 'b', text: { en: 'b', ar: 'ب' } },
  ],
  correctId,
  explanation: { en: 'because', ar: 'لأن' },
})

describe('quiz scoring', () => {
  const questions = [question('q1', 'a'), question('q2', 'b'), question('q3', 'a')]

  it('scores all correct answers', () => {
    const score = scoreQuiz(questions, { q1: 'a', q2: 'b', q3: 'a' })
    expect(score.correct).toBe(3)
    expect(score.total).toBe(3)
    expect(score.percent).toBe(100)
  })

  it('scores partial answers and records details', () => {
    const score = scoreQuiz(questions, { q1: 'a', q2: 'a' })
    expect(score.correct).toBe(1)
    expect(score.percent).toBe(33)
    expect(score.details[1]).toMatchObject({ questionId: 'q2', optionId: 'a', correctId: 'b', isCorrect: false })
    expect(score.details[2]).toMatchObject({ questionId: 'q3', optionId: null, isCorrect: false })
  })

  it('returns zero for an empty quiz instead of dividing by zero', () => {
    expect(scoreQuiz([], {}).percent).toBe(0)
  })
})
