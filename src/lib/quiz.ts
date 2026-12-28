import type { QuizQuestion } from '../types'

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
  let seed = 2166136261
  for (const ch of `${question.id}${stem}`) {
    seed ^= ch.codePointAt(0) ?? 0
    seed = Math.imul(seed, 16777619)
  }
  const order = question.options.map((_, index) => index)
  for (let i = order.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822507) + 1) >>> 0
    const j = seed % (i + 1)
    const swap = order[i]
    order[i] = order[j]
    order[j] = swap
  }
  return { ...question, options: order.map((index) => question.options[index]) }
}
