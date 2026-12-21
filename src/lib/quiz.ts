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
