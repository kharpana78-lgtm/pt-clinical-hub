import { useEffect, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import casesData from '../data/cases.json'
import type { CaseStep, ClinicalCase, LocalizedText } from '../types'
import type { Route, View } from '../lib/router'
import type { StringKey } from '../i18n/strings'
import { sanitizeText } from '../lib/sanitize'
import { recordMistake } from '../lib/mistakes'
import { Badge, Card, CheckIcon, PrimaryButton, SecondaryButton, SectionHeading, XIcon, cx } from './ui'

const cases = casesData.cases as ClinicalCase[]

/** A step's own name when it has one: a case can hold two rehab steps and they are
 *  not the same step, so "خطة التأهيل" twice is a label doing no work. */
function stepName(step: CaseStep, t: (key: StringKey) => string, L: (value: LocalizedText) => string): string {
  return step.label ? L(step.label) : t(stepKeys[step.kind])
}

const stepKeys: Record<CaseStep['kind'], StringKey> = {
  history: 'caseStepHistory',
  tests: 'caseStepTests',
  imaging: 'caseStepImaging',
  differential: 'caseStepDifferential',
  rehab: 'caseStepRehab',
  assessment: 'caseStepAssessment',
  exam: 'caseStepExam',
  plan: 'caseStepPlan',
  redflag: 'caseStepRedflag',
}

interface Props {
  route: Route
  onNavigate: (next: { view: View } & Partial<Route>) => void
}

export function CaseView({ route, onNavigate }: Props) {
  const { t, L } = useLang()
  const active = cases.find((item) => item.id === route.caseId)
  // A mistakes file links back to the exact step, not just the case.
  const [stepIndex, setStepIndex] = useState(() =>
    route.caseStep > 0 ? Math.min(route.caseStep - 1, (cases.find((item) => item.id === route.caseId)?.steps.length ?? 1) - 1) : 0,
  )
  const [selected, setSelected] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const [correctCount, setCorrectCount] = useState(0)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    setStepIndex(route.caseStep > 0 ? Math.max(0, route.caseStep - 1) : 0)
    setSelected(null)
    setChecked(false)
    setCorrectCount(0)
    setFinished(false)
  }, [route.caseId])

  if (!active) {
    return (
      <div className="mx-auto w-full max-w-[900px] px-4 py-5 sm:px-6">
        <SectionHeading title={t('caseBank')} subtitle={t('caseIntro')} />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {cases.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between p-4">
              <div>
                <p className="text-[14.5px] font-semibold leading-6 text-ink">
                  <LockedText text={sanitizeText(L(item.title))} />
                </p>
                <p className="mt-1 text-[12px] leading-6 text-inksoft">
                  <LockedText text={sanitizeText(L(item.summary))} />
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.steps.map((step) => (
                    <Badge key={step.id} tone="neutral">
                      {stepName(step, t, L)}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="mt-3">
                <PrimaryButton onClick={() => onNavigate({ view: 'case', caseId: item.id })}>{t('openCase')}</PrimaryButton>
              </div>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  const step = active.steps[stepIndex]
  const chosen = step.options.find((option) => option.id === selected)
  const total = active.steps.length

  const check = () => {
    if (!selected) return
    setChecked(true)
    if (chosen?.correct) setCorrectCount((current) => current + 1)
    else if (chosen) {
      // A wrong step is a mistake like any other, and the evidence line under the
      // option is exactly the "why" the file needs.
      const right = step.options.find((option) => option.correct)
      void recordMistake({
        source: 'case',
        stem: `${L(step.prompt)}`,
        chosen: L(chosen.text),
        correct: right ? L(right.text) : '',
        why: L(chosen.evidence),
        origin: `${L(active.title)} · ${stepName(step, t, L)}`,
        caseId: active.id,
        caseStep: stepIndex + 1,
      })
    }
  }

  const next = () => {
    if (stepIndex + 1 >= total) {
      setFinished(true)
      return
    }
    setStepIndex((current) => current + 1)
    setSelected(null)
    setChecked(false)
  }

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 py-5 sm:px-6">
      <button type="button" onClick={() => onNavigate({ view: 'case', caseId: '' })} className="text-[11.5px] text-muted hover:text-accent">
        ← {t('caseBank')}
      </button>
      <SectionHeading
        title={<LockedText text={sanitizeText(L(active.title))} />}
        subtitle={<LockedText text={sanitizeText(L(active.summary))} />}
        actions={
          <Badge tone="accent">
            {t('step')} {Math.min(stepIndex + 1, total)} {t('of')} {total}
          </Badge>
        }
      />

      {finished ? (
        <Card className="mt-4 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('caseComplete')}</p>
          <p className="mt-1 text-[28px] font-semibold text-ink">
            {correctCount}
            <span className="text-[16px] text-muted"> / {total}</span>
          </p>
          <p className="text-[13px] text-inksoft">
            {t('correctSteps')}: {Math.round((correctCount / total) * 100)}%
          </p>
          {/* The case ends where it should teach, not on a bare score. A student who
              got a step wrong has already scrolled past the evidence that explains
              it, so the diagnosis, the correct path and the takeaways are printed
              here rather than left behind. */}
          {active.diagnosis ? (
            <div className="mt-4 rounded-xl border border-accent/40 bg-accentsoft p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('caseDiagnosis')}</p>
              <p className="mt-0.5 text-[14px] font-semibold leading-6 text-ink">
                <LockedText text={sanitizeText(L(active.diagnosis))} />
              </p>
            </div>
          ) : null}
          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('caseCorrectPath')}</p>
            <ol className="mt-1.5 list-decimal space-y-1 ps-5">
              {active.steps.map((item) => {
                const right = item.options.find((option) => option.correct)
                return (
                  <li key={item.id} className="text-[12.5px] leading-6 text-inksoft">
                    <span className="text-muted">{stepName(item, t, L)}: </span>
                    <LockedText text={sanitizeText(right ? L(right.text) : '')} />
                  </li>
                )
              })}
            </ol>
          </div>
          {active.takeaways?.length ? (
            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('caseTakeaways')}</p>
              <ul className="mt-1.5 space-y-1">
                {active.takeaways.map((item, index) => (
                  <li key={index} className="text-[12.5px] leading-6 text-inksoft">
                    <span className="text-muted">· </span>
                    <LockedText text={sanitizeText(L(item))} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <PrimaryButton
              onClick={() => {
                setStepIndex(0)
                setSelected(null)
                setChecked(false)
                setCorrectCount(0)
                setFinished(false)
              }}
            >
              {t('restartCase')}
            </PrimaryButton>
            <SecondaryButton onClick={() => onNavigate({ view: 'case', caseId: '' })}>{t('caseBank')}</SecondaryButton>
          </div>
        </Card>
      ) : (
        <Card className="mt-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{stepName(step, t, L)}</Badge>
            <span className="text-[11px] text-muted">
              {t('step')} {stepIndex + 1} / {total}
            </span>
            <div className="ms-auto flex items-center gap-1">
              {active.steps.map((item, index) => (
                <span
                  key={item.id}
                  className={cx(
                    'h-1.5 w-5 rounded-full',
                    index < stepIndex ? 'bg-accent' : index === stepIndex ? 'bg-accent/60' : 'bg-line',
                  )}
                />
              ))}
            </div>
          </div>

          <p className="mt-3 text-[15px] font-semibold leading-7 text-ink">
            <LockedText text={sanitizeText(L(step.prompt))} />
          </p>

          <div className="mt-3 space-y-2">
            {step.options.map((option) => {
              const isSelected = selected === option.id
              const showCorrect = checked && option.correct
              const showWrong = checked && isSelected && !option.correct
              return (
                <div key={option.id}>
                  <button
                    type="button"
                    disabled={checked}
                    onClick={() => setSelected(option.id)}
                    className={cx(
                      'flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-start text-[13px] leading-6 transition-colors',
                      showCorrect
                        ? 'border-ok bg-oksoft text-ink'
                        : showWrong
                          ? 'border-bad bg-badsoft text-ink'
                          : isSelected
                            ? 'border-accent bg-accentsoft text-ink'
                            : 'border-line bg-surface text-inksoft hover:border-accent',
                    )}
                  >
                    <span className="mt-0.5 shrink-0">
                      {checked ? (
                        option.correct ? (
                          <CheckIcon className="h-4 w-4 text-ok" />
                        ) : showWrong ? (
                          <XIcon className="h-4 w-4 text-bad" />
                        ) : (
                          <span className="block h-4 w-4" />
                        )
                      ) : (
                        <span
                          className={cx(
                            'mt-1 block h-3 w-3 rounded-full border',
                            isSelected ? 'border-accent bg-accent' : 'border-line',
                          )}
                        />
                      )}
                    </span>
                    <span>
                      <LockedText text={sanitizeText(L(option.text))} />
                    </span>
                  </button>
                  {checked ? (
                    <p className="mt-1 ps-7 text-[11.5px] leading-5 text-muted">
                      <span className="font-semibold text-inksoft">{t('evidence')}: </span>
                      <LockedText text={sanitizeText(L(option.evidence))} />
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>

          {checked ? (
            <p className={cx('mt-3 text-[12.5px] font-semibold', chosen?.correct ? 'text-ok' : 'text-bad')}>
              {chosen?.correct ? t('correct') : t('incorrect')}
            </p>
          ) : null}

          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted">
              {correctCount}/{total}
            </span>
            {checked ? (
              <PrimaryButton onClick={next}>{stepIndex + 1 >= total ? t('seeResults') : t('continue')}</PrimaryButton>
            ) : (
              <PrimaryButton onClick={check} disabled={!selected}>
                {t('checkAnswer')}
              </PrimaryButton>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}
