import type { QuizQuestion } from '../types'
import { stablePermutation } from './permute'

export interface QuizScoreDetail {
  questionId: string
  optionId: string | null
  correctId: string
  isCorrect: boolean
}

export interface QuizScore {
  correct: number
  total: number
  percent: number
  details: QuizScoreDetail[]
}

/** Pure scoring: answers maps question id to the selected option id. */
export function scoreQuiz(questions: QuizQuestion[], answers: Record<string, string>): QuizScore {
  const details: QuizScoreDetail[] = questions.map((question) => {
    const optionId = answers[question.id] ?? null
    return {
      questionId: question.id,
      optionId,
      correctId: question.correctId,
      isCorrect: optionId === question.correctId,
    }
  })
  const correct = details.filter((detail) => detail.isCorrect).length
  const total = questions.length
  return {
    correct,
    total,
    percent: total === 0 ? 0 : Math.round((correct / total) * 100),
    details,
  }
}

/**
 * Options in an order the author did not choose.
 *
 * The built-in quiz bank has the correct option first in 56 of its 72 questions -
 * A 56, B 13, C 3, D none, and five of the seven quizzes are entirely A. The
 * answers are right; the position teaches a student to press the first option.
 * The display order is permuted here, keyed by the question id, so it is the same
 * on every visit and scoring is unaffected: answers are recorded by option id.
 */
export function displayOrder(question: QuizQuestion): QuizQuestion {
  if (!Array.isArray(question.options) || question.options.length < 2) return question
  const stem = typeof question.stem === 'string' ? question.stem : `${question.stem?.en ?? ''}${question.stem?.ar ?? ''}`
  const order = stablePermutation(question.options.length, `${question.id}${stem}`)
  return { ...question, options: order.map((index) => question.options[index]) }
}
