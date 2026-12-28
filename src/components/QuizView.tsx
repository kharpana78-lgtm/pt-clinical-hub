import { useEffect, useMemo, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import quizData from '../data/quiz.json'
import type { Quiz } from '../types'
import type { Route } from '../lib/router'
import { displayOrder, scoreQuiz } from '../lib/quiz'
import { setKV } from '../lib/storage'
import { recordMistake } from '../lib/mistakes'
import { sanitizeText } from '../lib/sanitize'
import { Badge, Card, CheckIcon, PrimaryButton, SectionHeading, XIcon, cx } from './ui'

const quizzes = quizData.quizzes as Quiz[]

export function QuizView({ route }: { route: Route }) {
  const { t, L } = useLang()
  // A mistakes file links back to the quiz it came from, so the page opens on that
  // quiz instead of the first one.
  const [quizIndex, setQuizIndex] = useState(() => {
    const found = quizzes.findIndex((item) => item.id === route.quizId)
    return found >= 0 ? found : 0
  })
  const quiz = quizzes[quizIndex] ?? quizzes[0]
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [index, setIndex] = useState(0)
  const [finished, setFinished] = useState(false)

  // A link to another quiz has to switch the page, not just the URL: the back-link
  // in غلطاتك is followed from a page that may already be a quiz.
  useEffect(() => {
    if (!route.quizId) return
    const found = quizzes.findIndex((item) => item.id === route.quizId)
    if (found < 0) return
    setQuizIndex((current) => (current === found ? current : found))
    setAnswers({})
    setChecked({})
    setIndex(0)
    setFinished(false)
  }, [route.quizId])

  const score = useMemo(() => scoreQuiz(quiz.questions, answers), [answers, quiz.questions])
  // The bank puts the right answer first in most questions; the page does not.
  const question = useMemo(() => displayOrder(quiz.questions[index]), [quiz.questions, index])
  const selected = answers[question.id]
  const isChecked = checked[question.id] === true

  const check = () => {
    if (!selected) return
    setChecked((current) => ({ ...current, [question.id]: true }))
    // A wrong answer goes into غلطاتك the moment it is checked, with the line that
    // explains the difference: the option's own reason when it has one, otherwise
    // the question's explanation.
    const right = question.options.find((option) => option.id === question.correctId)
    const chosen = question.options.find((option) => option.id === selected)
    if (right && chosen && chosen.id !== right.id) {
      void recordMistake({
        source: 'quiz',
        stem: L(question.stem),
        chosen: L(chosen.text),
        correct: L(right.text),
        why: chosen.why ? L(chosen.why) : L(question.explanation),
        origin: L(quiz.title),
        quizId: quiz.id,
      })
    }
  }

  const next = () => {
    if (index + 1 >= quiz.questions.length) {
      setFinished(true)
      void setKV('quiz.last', {
        quizId: quiz.id,
        correct: score.correct,
        total: score.total,
        percent: score.percent,
        at: new Date().toISOString(),
      })
      return
    }
    setIndex((current) => current + 1)
  }

  const restart = () => {
    setAnswers({})
    setChecked({})
    setIndex(0)
    setFinished(false)
  }

  const pickQuiz = (next: number) => {
    if (next === quizIndex) return
    setQuizIndex(next)
    setAnswers({})
    setChecked({})
    setIndex(0)
    setFinished(false)
  }

  return (
    <div className="mx-auto w-full max-w-[820px] px-4 py-5 sm:px-6">
      <SectionHeading
        title={t('quiz')}
        subtitle={L(quiz.title)}
        actions={
          <Badge tone="accent">
            {t('question')} {Math.min(index + 1, quiz.questions.length)} {t('of')} {quiz.questions.length}
          </Badge>
        }
      />

      <div className="mt-3 flex flex-wrap gap-2">
        {quizzes.map((item, position) => (
          <button
            key={item.id}
            type="button"
            onClick={() => pickQuiz(position)}
            className={cx(
              'rounded-full border px-3 py-1 text-[12px] transition-colors',
              position === quizIndex
                ? 'border-accent bg-accentsoft text-accent'
                : 'border-line bg-surface text-inksoft hover:border-accent',
            )}
          >
            {L(item.title)}
            <span className="ms-1.5 text-[10.5px] text-muted">{item.questions.length}</span>
          </button>
        ))}
      </div>

      {finished ? (
        <Card className="mt-4 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('quizComplete')}</p>
          <p className="mt-1 text-[32px] font-semibold leading-tight text-ink">
            {score.correct}
            <span className="text-[18px] text-muted"> / {score.total}</span>
          </p>
          <p className="text-[13px] text-inksoft">
            {t('yourScore')}: {score.percent}%
          </p>
          <div className="mt-3 space-y-1.5">
            {score.details.map((detail, position) => (
              <div key={detail.questionId} className="flex items-center gap-2 text-[12px]">
                <span className={cx('grid h-4 w-4 place-items-center rounded-full', detail.isCorrect ? 'bg-oksoft text-ok' : 'bg-badsoft text-bad')}>
                  {detail.isCorrect ? <CheckIcon className="h-3 w-3" /> : <XIcon className="h-3 w-3" />}
                </span>
                <span className="text-inksoft">
                  {t('question')} {position + 1}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <PrimaryButton onClick={restart}>{t('restart')}</PrimaryButton>
          </div>
        </Card>
      ) : (
        <Card className="mt-4 p-4">
          <p className="text-[15px] font-semibold leading-7 text-ink">
            <LockedText text={sanitizeText(L(question.stem))} />
          </p>
          <div className="mt-3 space-y-2">
            {question.options.map((option, position) => {
              const isSelected = selected === option.id
              const isCorrect = option.id === question.correctId
              const showCorrect = isChecked && isCorrect
              const showWrong = isChecked && isSelected && !isCorrect
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={isChecked}
                  onClick={() => setAnswers((current) => ({ ...current, [question.id]: option.id }))}
                  className={cx(
                    'flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-start text-[13px] leading-6 transition-colors',
                    showCorrect
                      ? 'border-ok bg-oksoft text-ink'
                      : showWrong
                        ? 'border-bad bg-badsoft text-ink'
                        : isSelected
                          ? 'border-accent bg-accentsoft text-ink'
                          : 'border-line bg-bg text-ink hover:border-accent',
                  )}
                >
                  <span
                    className={cx(
                      'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold uppercase',
                      isSelected ? 'border-accent text-accent' : 'border-line text-muted',
                    )}
                  >
                    {String.fromCharCode(65 + position)}
                  </span>
                  <span>
                    <LockedText text={sanitizeText(L(option.text))} />
                    {isChecked && option.why ? (
                      <span className={cx('mt-1 block text-[11px] leading-5', isCorrect ? 'text-ok' : 'text-bad/90')}>
                        <LockedText text={sanitizeText(L(option.why))} />
                      </span>
                    ) : null}
                  </span>
                </button>
              )
            })}
          </div>

          {isChecked ? (
            <div
              className={cx(
                'mt-3 rounded-xl border p-3',
                selected === question.correctId ? 'border-ok/40 bg-oksoft' : 'border-bad/40 bg-badsoft',
              )}
            >
              <p className={cx('text-[12.5px] font-semibold', selected === question.correctId ? 'text-ok' : 'text-bad')}>
                {selected === question.correctId ? t('correct') : t('incorrect')}
              </p>
              <p className="mt-1 text-[12px] leading-6 text-inksoft">
                <span className="font-semibold text-ink">{t('explanation')}: </span>
                <LockedText text={sanitizeText(L(question.explanation))} />
              </p>
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted">
              {Object.keys(answers).length}/{quiz.questions.length}
            </span>
            {isChecked ? (
              <PrimaryButton onClick={next}>
                {index + 1 >= quiz.questions.length ? t('seeResults') : t('nextQuestion')}
              </PrimaryButton>
            ) : (
              <div className="flex items-center gap-2">
                {/* A disabled button with no reason reads as broken. This says the
                    one thing that is missing: an answer. */}
                {selected ? null : <span className="text-[11px] text-muted">{t('quizPickFirst')}</span>}
                <PrimaryButton onClick={check} disabled={!selected}>
                  {t('checkAnswer')}
                </PrimaryButton>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}
