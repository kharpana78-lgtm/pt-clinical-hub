import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import { sanitizeText } from '../lib/sanitize'
import {
  createRecogniser,
  gradeAnswer,
  loadOral,
  recognitionAvailable,
  speak,
  speechAvailable,
  stopSpeaking,
  type OralSection,
  type OralVerdict,
  type Recogniser,
} from '../lib/oral'
import { Card, PrimaryButton, SecondaryButton, SectionHeading } from './ui'

/**
 * الشفوي بالصوت.
 *
 * The examiner asks out loud, he answers out loud, and the verdict names what his
 * answer did not contain - taken from his own pack, not from a model's opinion of
 * the subject. Nothing here is generated up front: a question appears only when
 * the pack can judge an answer to it.
 */
export function OralView() {
  const { t, lang } = useLang()
  const ar = lang === 'ar'
  const [sections, setSections] = useState<OralSection[] | null>(null)
  const [picked, setPicked] = useState<{ lectureId: string; sectionId: string } | null>(null)
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [verdict, setVerdict] = useState<OralVerdict | null>(null)
  const [failure, setFailure] = useState('')
  const [spoken, setSpoken] = useState(0)
  const [heard, setHeard] = useState('')
  const recogniser = useRef<Recogniser | null>(null)
  /** Did any word arrive at all this attempt? */
  const heardAny = useRef(false)
  const silence = useRef<number | null>(null)
  const canSpeak = useMemo(() => speechAvailable(), [])
  const canListen = useMemo(() => recognitionAvailable(), [])

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const built = await loadOral()
        if (alive) setSections(built)
      } catch {
        if (alive) setSections([])
      }
    })()
    return () => {
      alive = false
      stopSpeaking()
      recogniser.current?.abort()
    }
  }, [])

  const current = useMemo(() => {
    if (!sections || !picked) return null
    const section = sections.find((item) => item.sectionId === picked.sectionId && item.lectureId === picked.lectureId)
    if (!section) return null
    return { section, question: section.questions[index] ?? null }
  }, [sections, picked, index])

  // The question is read aloud as soon as it appears, and again whenever it
  // changes. Silence here would make "بالصوت" a claim the page does not keep.
  useEffect(() => {
    if (!current?.question) return
    if (speak(current.question.prompt)) setSpoken((count) => count + 1)
    return () => stopSpeaking()
  }, [current?.question?.id])

  const askAgain = () => {
    if (current?.question) speak(current.question.prompt)
  }

  // A microphone that opens but hears nothing looks exactly like one that is
  // listening. Six seconds of silence is enough to know it is not picking anything
  // up, and the page says so and points at the box instead of sitting on "بسمعك".
  const SILENCE_MS = 6000
  const clearSilence = () => {
    if (silence.current !== null) {
      window.clearTimeout(silence.current)
      silence.current = null
    }
  }

  const startListening = () => {
    if (!current?.question) return
    stopSpeaking()
    setFailure('')
    setHeard('')
    heardAny.current = false
    clearSilence()
    const created = createRecogniser({
      onText: (text, final) => {
        if (text.trim()) heardAny.current = true
        setHeard(text)
        if (text.trim()) setAnswer((prior) => (final ? `${prior} ${text}`.trim() : prior))
      },
      onError: (code) => {
        setListening(false)
        setFailure(
          ar
            ? `الميكروفون وقف (${code}). جرّب تاني أو اكتب إجابتك تحت.`
            : `The microphone stopped (${code}). Try again or type your answer below.`,
        )
      },
      onEnd: () => {
        setListening(false)
        clearSilence()
      },
    })
    if (!created) {
      setFailure(ar ? 'المتصفح ده مش بيدعم تحويل الصوت لنص. اكتب إجابتك.' : 'This browser cannot turn speech into text. Type your answer.')
      return
    }
    recogniser.current = created
    try {
      created.start()
      setListening(true)
      silence.current = window.setTimeout(() => {
        if (heardAny.current) return
        recogniser.current?.stop()
        setListening(false)
        setFailure(
          ar
            ? 'الميكروفون مش سامع حاجة. اتأكد إنه شغّال ومسموح للموقع، أو اكتب إجابتك في الخانة تحت.'
            : 'The microphone is not picking anything up. Check it is on and allowed for this site, or type your answer below.',
        )
      }, SILENCE_MS)
    } catch {
      setListening(false)
      setFailure(ar ? 'الميكروفون مش راضي يفتح. اكتب إجابتك.' : 'The microphone would not start. Type your answer.')
    }
  }

  const stopListening = () => {
    clearSilence()
    recogniser.current?.stop()
    setListening(false)
    // Whatever was heard and not yet committed is still his answer.
    if (heard.trim()) setAnswer((prior) => (`${prior} ${heard}`.trim() || heard.trim()))
  }

  const submit = async () => {
    if (!current?.question) return
    stopSpeaking()
    recogniser.current?.abort()
    setListening(false)
    setBusy(true)
    setFailure('')
    setVerdict(null)
    try {
      const result = await gradeAnswer(current.question, answer)
      setVerdict(result)
    } catch (error) {
      setFailure(error instanceof Error ? error.message : ar ? 'التقييم فشل. جرّب تاني.' : 'Grading failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const next = () => {
    setVerdict(null)
    setAnswer('')
    setHeard('')
    setFailure('')
    setIndex((value) => value + 1)
  }

  if (!sections) {
    return <div className="p-6 text-[13px] text-muted">{ar ? 'بيحمّل...' : 'Loading...'}</div>
  }

  if (!sections.length) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4">
        <SectionHeading title={t('oralTitle')} subtitle={t('oralIntro')} />
        <Card className="mt-3 p-4">
          <p className="text-[13px] font-semibold text-ink">{t('oralNoPackTitle')}</p>
          <p className="mt-1 text-[12px] leading-6 text-inksoft">{t('oralNoPackBody')}</p>
          <div className="mt-3">
            <a href="#/study" className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-inksoft hover:border-accent hover:text-accent">
              {t('studyNav')}
            </a>
          </div>
        </Card>
      </div>
    )
  }

  if (!current) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4">
        <SectionHeading title={t('oralTitle')} subtitle={t('oralIntro')} />
        <Card className="mt-3 p-3">
          <p className="text-[11px] font-semibold text-muted">{t('oralPick')}</p>
          <ul className="mt-2 space-y-1">
            {sections.map((section) => (
              <li key={`${section.lectureId}-${section.sectionId}`}>
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-lg border border-line px-2 py-1.5 text-start hover:border-accent"
                  onClick={() => {
                    setPicked({ lectureId: section.lectureId, sectionId: section.sectionId })
                    setIndex(0)
                    setVerdict(null)
                    setAnswer('')
                    setHeard('')
                    setFailure('')
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] text-ink">{section.sectionTitle}</span>
                    <span className="block truncate text-[10.5px] text-muted">{section.lectureTitle}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">
                    {section.questions.length} {t('oralQuestionsCount')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        {!canSpeak ? <p className="mt-2 text-[11px] text-warn">{t('oralNoVoice')}</p> : null}
      </div>
    )
  }

  const question = current.question
  const finished = !question

  return (
    <div className="mx-auto w-full max-w-3xl p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <SectionHeading title={t('oralTitle')} subtitle={`${current.section.lectureTitle} · ${current.section.sectionTitle}`} />
        <div className="flex flex-wrap gap-2">
          <SecondaryButton
            className="!min-h-0 !py-1 text-[11px]"
            onClick={() => {
              stopSpeaking()
              recogniser.current?.abort()
              setPicked(null)
              setVerdict(null)
              setAnswer('')
              setHeard('')
            }}
          >
            {t('oralChangeSection')}
          </SecondaryButton>
        </div>
      </div>

      {finished ? (
        <Card className="p-4">
          <p className="text-[13px] font-semibold text-ink">{t('oralDoneTitle')}</p>
          <p className="mt-1 text-[12px] leading-6 text-inksoft">
            {current.section.questions.length} {t('oralDoneBody')}
          </p>
          <div className="mt-3 flex gap-2">
            <PrimaryButton
              className="!min-h-0 !py-1 text-[11px]"
              onClick={() => {
                setIndex(0)
                setVerdict(null)
                setAnswer('')
                setHeard('')
              }}
            >
              {t('oralRestart')}
            </PrimaryButton>
          </div>
        </Card>
      ) : (
        <>
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-muted">
                {t('oralQuestion')} {index + 1} / {current.section.questions.length}
              </p>
              <div className="flex gap-2">
                <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={askAgain}>
                  {t('oralHearAgain')}
                </SecondaryButton>
              </div>
            </div>
            <p className="mt-2 text-[14px] font-semibold leading-7 text-ink">
              <LockedText text={sanitizeText(question.prompt)} />
            </p>
            {spoken > 0 && canSpeak ? <p className="mt-1 text-[10.5px] text-muted">{t('oralSpoken')}</p> : null}
          </Card>

          <Card className="mt-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              {canListen ? (
                <PrimaryButton
                  className="!min-h-0 !py-1.5 text-[12px]"
                  onClick={listening ? stopListening : startListening}
                  disabled={busy}
                >
                  {listening ? t('oralStop') : t('oralSpeak')}
                </PrimaryButton>
              ) : null}
              <span className="text-[11px] text-muted">
                {listening ? t('oralListening') : canListen ? t('oralOrType') : t('oralTypeOnly')}
              </span>
            </div>
            <textarea
              className="mt-2 w-full rounded-lg border border-line bg-surface p-2 text-[12.5px] leading-6 text-ink outline-none focus:border-accent"
              rows={5}
              dir="rtl"
              placeholder={ar ? 'اكتب إجابتك هنا لو الميكروفون مش متاح' : 'Type your answer here if the microphone is unavailable'}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <PrimaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={() => void submit()} disabled={busy}>
                {busy ? t('oralGrading') : t('oralGrade')}
              </PrimaryButton>
              <span className="text-[11px] text-muted">
                {answer.trim().split(/\s+/).filter(Boolean).length} {t('oralWords')}
              </span>
            </div>
            {failure ? <p className="mt-2 text-[11.5px] leading-5 text-bad">{failure}</p> : null}
          </Card>

          {verdict ? (
            <Card className="mt-3 p-4">
              <div className="flex items-center gap-2">
                <span
                  className={
                    verdict.score >= 7
                      ? 'rounded-full bg-oksoft px-2 py-0.5 text-[12px] font-semibold text-ok'
                      : verdict.score >= 4
                        ? 'rounded-full bg-warnsoft px-2 py-0.5 text-[12px] font-semibold text-warn'
                        : 'rounded-full bg-badsoft px-2 py-0.5 text-[12px] font-semibold text-bad'
                  }
                >
                  {verdict.score}/10
                </span>
                <p className="text-[12px] leading-6 text-inksoft">
                  <LockedText text={sanitizeText(verdict.verdict)} />
                </p>
              </div>
              {verdict.covered.length ? (
                <>
                  <p className="mt-3 text-[11px] font-semibold text-muted">{t('oralCovered')}</p>
                  <ul className="mt-1 list-disc space-y-0.5 ps-5 text-[11.5px] leading-5 text-inksoft">
                    {verdict.covered.map((item, position) => (
                      <li key={position}>
                        <LockedText text={sanitizeText(item)} />
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {verdict.missed.length ? (
                <>
                  <p className="mt-3 text-[11px] font-semibold text-muted">{t('oralMissed')}</p>
                  <ul className="mt-1 list-disc space-y-0.5 ps-5 text-[11.5px] leading-5 text-bad">
                    {verdict.missed.map((item, position) => (
                      <li key={position}>
                        <LockedText text={sanitizeText(item)} />
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <div className="mt-3">
                <PrimaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={next}>
                  {t('oralNext')}
                </PrimaryButton>
              </div>
            </Card>
          ) : null}
        </>
      )}
    </div>
  )
}
