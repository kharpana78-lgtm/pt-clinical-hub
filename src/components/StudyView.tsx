import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import sampleStudy from '../data/sample-study.json'

import { NoTextLayerError, extractPdf, sectionise, type ExtractedLecture, type PdfSection } from '../lib/pdf'
import { ocrPdf } from '../lib/ocr'
import { ALL_STUDY_PARTS, explainLine, studySection, type SectionStudy, type StudyPart } from '../lib/study'
import { getKV, setKV, saveItem, uid } from '../lib/storage'
import { triggerDownload } from '../lib/download'
import { bestArabicVoice, buildSpeakPlan, pickArabicVoices } from '../lib/speech'
import { Card, DownloadIcon, EmptyState, PrimaryButton, SecondaryButton, SectionHeading, SparkIcon, UploadIcon, cx, inputClass } from './ui'

interface SavedLecture {
  id: string
  title: string
  createdAt: number
  sections: Array<{ id: string; title: string; text: string; pages: number[] }>
  studies: Record<string, SectionStudy>
}

const STORE_KEY = 'study.lectures'

const PART_LABELS: Array<{ id: StudyPart; key: string }> = [
  { id: 'summary', key: 'studySummary' },
  { id: 'points', key: 'studyKeyPoints' },
  { id: 'practical', key: 'studyPractical' },
  { id: 'questions', key: 'studyQuestions' },
  { id: 'exam', key: 'studyExam' },
  { id: 'tables', key: 'studyTables' },
  { id: 'cards', key: 'studyCards' },
  { id: 'map', key: 'studyMap' },
  { id: 'spoken', key: 'studySpoken' },
]

const sample = sampleStudy as unknown as SectionStudy & { _meta?: { note?: string } }

type Tab = 'summary' | 'points' | 'practical' | 'questions' | 'exam' | 'tables' | 'cards' | 'map' | 'spoken'

export function StudyView() {
  const { t, lang } = useLang()
  const [lecture, setLecture] = useState<SavedLecture | null>(null)
  const [pending, setPending] = useState<ExtractedLecture | null>(null)
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [studies, setStudies] = useState<Record<string, SectionStudy>>({})
  const [busy, setBusy] = useState<string>('')
  const [progress, setProgress] = useState<string>('')
  const [parts, setParts] = useState<StudyPart[]>(ALL_STUDY_PARTS)
  const [scanned, setScanned] = useState<{ file: File; pages: number } | null>(null)
  const [error, setError] = useState('')
  // The model that writes the pack is served from the backend. Until that is
  // live, a failed generation is a state to explain, not an error to shout.
  const [unavailable, setUnavailable] = useState(false)
  const [tab, setTab] = useState<Tab>('summary')
  const [openSection, setOpenSection] = useState<string>('')
  const [line, setLine] = useState('')
  const [explaining, setExplaining] = useState(false)
  const [explanation, setExplanation] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const anchorRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    void (async () => {
      const saved = await getKV<SavedLecture[]>(STORE_KEY, [])
      if (saved.length) {
        setLecture(saved[0])
        setStudies(saved[0].studies)
        setOpenSection(saved[0].sections[0]?.id ?? '')
      }
    })()
  }, [])

  const persist = useCallback(async (next: SavedLecture) => {
    const all = await getKV<SavedLecture[]>(STORE_KEY, [])
    const rest = all.filter((item) => item.id !== next.id)
    await setKV(STORE_KEY, [next, ...rest].slice(0, 20))
    setLecture(next)
  }, [])

  const runOcr = async () => {
    if (!scanned) return
    setError('')
    setBusy('extract')
    try {
      const pages = await ocrPdf(scanned.file, {
        onProgress: (progress) =>
          setProgress(
            progress.phase === 'init'
              ? t('studyScannedPreparing')
              : `${progress.page}/${progress.total}${progress.phase === 'read' ? ' · OCR' : ''}`,
          ),
      })
      const sections = sectionise(pages)
      if (!sections.length) throw new Error(t('studyScannedEmpty'))
      setPending({ pageCount: pages.length, pages, sections })
      setSelected(Object.fromEntries(sections.map((section) => [section.id, true])))
      setScanned(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('studyScannedEmpty'))
    } finally {
      setBusy('')
      setProgress('')
    }
  }

  const onFile = async (file: File) => {
    setError('')
    setBusy('extract')
    try {
      const extracted = await extractPdf(file, {
        onProgress: (page, total) => setProgress(`${page}/${total}`),
      })
      setPending(extracted)
      setSelected(Object.fromEntries(extracted.sections.map((s) => [s.id, true])))
    } catch (err) {
      if (err instanceof NoTextLayerError) {
        setScanned({ file, pages: err.pageCount })
        setError('')
      } else {
        setError(err instanceof Error ? err.message : t('studyExtractFailed'))
      }
    } finally {
      setBusy('')
    }
  }

  const startFromPending = async () => {
    if (!pending) return
    const created: SavedLecture = {
      id: uid('lecture'),
      title: pending.sections[0]?.title?.slice(0, 80) || t('studyUntitled'),
      createdAt: Date.now(),
      sections: pending.sections,
      studies: {},
    }
    await persist(created)
    setPending(null)
    setSelected(Object.fromEntries(created.sections.map((section) => [section.id, true])))
    setOpenSection(created.sections[0]?.id ?? '')
    setStudies({})
    await saveItem({
      folderId: '',
      title: created.title,
      source: t('studyLecture'),
      kind: 'lecture',
    })
  }

  const generate = async () => {
    if (!lecture) return
    setError('')
    setUnavailable(false)
    const chosen = lecture.sections.filter((s) => selected[s.id])
    const targets = chosen.length ? chosen : lecture.sections.filter((s) => s.id === openSection)
    if (!targets.length) {
      setError(t('studyNoSection'))
      return
    }
    const failed: string[] = []
    for (const [position, section] of targets.entries()) {
      setBusy(section.id)
      setProgress(`${position + 1}/${targets.length}`)
      // Without a deadline a request to a model that is not answering leaves the
      // reader on "Working..." for as long as the network keeps the socket open.
      // A minute is far longer than a real answer takes and short enough that the
      // honest state below arrives while they are still on the page.
      const deadline = new AbortController()
      let timer = setTimeout(() => deadline.abort(), 150000)
      // The abort alone is not enough: a retrying client can hold the promise
      // open past it. Racing the call against a deadline guarantees the reader
      // gets the honest state while they are still on the page.
      const stop = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), 150000)
      })
      try {
        const result = await Promise.race([studySection(section as PdfSection, lecture.title, {
          signal: deadline.signal,
          parts,
          onPart: (partial) => {
            setStudies((current) => ({ ...current, [section.id]: partial }))
            setOpenSection(section.id)
          },
          onProgress: (step) => {
            const parts = step.parts > 1 ? ` · ${step.part}/${step.parts}` : ''
            const retry = step.retrying ? ` · ${t('studyRetrying')}` : ''
            setProgress(`${position + 1}/${targets.length}${parts}${retry}`)
          },
        }), stop])
        clearTimeout(timer)
        setStudies((current) => {
          const next = { ...current, [section.id]: result.study }
          void persist({ ...lecture, studies: next })
          return next
        })
      } catch (err) {
        clearTimeout(timer)
        const raw = err instanceof Error ? err.message : 'failed'
        const timedOut = /abort|timeout|timed out/i.test(raw)
        const reason = timedOut ? t('studyTimeout') : raw
        failed.push(`${section.title}: ${reason}`)
      }
    }
    setBusy('')
    setProgress('')
    // Every section that failed leaves its extracted text in place. Nothing the
    // reader uploaded is lost, so the message says what is missing and why,
    // instead of a red failure over a page that is still usable.
    if (failed.length) setUnavailable(true)
  }

  const currentStudy = lecture ? studies[openSection] : undefined
  const currentSection = lecture?.sections.find((s) => s.id === openSection)

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voiceName, setVoiceName] = useState<string>(() => {
    try {
      return localStorage.getItem('hub.voice') ?? ''
    } catch {
      return ''
    }
  })

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const load = () => setVoices(pickArabicVoices(window.speechSynthesis.getVoices()))
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])

  /**
   * Reads the summary that already exists - never a second model call. The best
   * installed Arabic voice speaks the Arabic phrases and an English voice takes
   * the medical terms, with a short pause between paragraphs.
   */
  const speak = (text: string, title: string) => {
    if (!('speechSynthesis' in window) || !text) return
    const synth = window.speechSynthesis
    synth.cancel()
    const arabic = bestArabicVoice(synth.getVoices(), voiceName)
    const english = synth.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('en')) ?? null
    const plan = buildSpeakPlan(title, text, lang === 'ar' ? 'ملخص الجزء:' : 'Summary of')
    const queue: SpeechSynthesisUtterance[] = []
    const push = (value: string, phraseLang: 'ar' | 'en') => {
      const utterance = new SpeechSynthesisUtterance(value)
      const voice = phraseLang === 'ar' ? arabic : english
      if (voice) utterance.voice = voice
      utterance.lang = voice?.lang ?? (phraseLang === 'ar' ? 'ar-EG' : 'en-GB')
      utterance.rate = 0.95
      utterance.pitch = 1
      queue.push(utterance)
    }
    push(plan.intro, lang === 'ar' ? 'ar' : 'en')
    for (const phrase of plan.phrases) {
      if (phrase.text) push(phrase.text, phrase.lang)
      if (phrase.pauseAfterMs > 200) push('. . .', phrase.lang)
    }
    for (const utterance of queue) synth.speak(utterance)
  }

  const tabs: Array<{ id: Tab; label: string; count: number }> = useMemo(() => {
    const study = currentStudy
    return [
      { id: 'summary', label: t('studySummary'), count: study?.summary ? 1 : 0 },
      { id: 'points', label: t('studyKeyPoints'), count: study?.keyPoints.length ?? 0 },
      { id: 'practical', label: t('studyPractical'), count: study?.practical.length ?? 0 },
      { id: 'questions', label: t('studyQuestions'), count: study?.questions.length ?? 0 },
      { id: 'exam', label: t('studyExam'), count: study?.examPrediction.length ?? 0 },
      { id: 'tables', label: t('studyTables'), count: study?.tables.length ?? 0 },
      { id: 'cards', label: t('studyCards'), count: study?.flashcards.length ?? 0 },
      { id: 'map', label: t('studyMindMap'), count: study?.mindMap.length ?? 0 },
      { id: 'spoken', label: t('studySpoken'), count: study?.spokenSummary ? 1 : 0 },
    ]
  }, [currentStudy, t])

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-ink">{t('studyTitle')}</h1>
          <p className="mt-1 max-w-[60ch] text-[13px] text-muted">{t('studyIntro')}</p>
        </div>
      </div>

      <Card className="mt-4 flex flex-wrap items-center justify-between gap-2 p-3">
        <p className="text-[12px] text-muted">{t('studySampleNote')}</p>
        <SecondaryButton
          className="!min-h-0 !py-1.5 text-[12px]"
          onClick={() => {
            setLecture({
              id: 'sample',
              title: t('studySampleTitle'),
              createdAt: Date.now(),
              sections: [{ id: 's1', title: t('studySampleSection'), text: '', pages: [1] }],
              studies: { s1: sample },
            })
            setStudies({ s1: sample })
            setOpenSection('s1')
          }}
        >
          {t('studySampleOpen')}
        </SecondaryButton>
      </Card>

      <Card className="mt-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void onFile(file)
                e.target.value = ''
              }}
            />
            <PrimaryButton className="!min-h-0 !py-2 text-[13px]" onClick={() => fileRef.current?.click()} disabled={busy === 'extract'}>
              <UploadIcon className="h-4 w-4" /> {busy === 'extract' ? t('studyExtracting') : t('studyUpload')}
            </PrimaryButton>
            <span className="text-[12px] text-muted">{t('studyUploadHint')}</span>
          </div>
          {error ? <p className="mt-2 text-[12px] text-bad">{error}</p> : null}
          {scanned ? (
            <div className="mt-3 rounded-xl border border-line bg-panel p-3">
              <p className="text-[12.5px] text-ink">{t('studyScannedTitle')}</p>
              <p className="mt-1 text-[11.5px] text-muted">
                {scanned.pages} {t('studyPages')} · {t('studyScannedBody')}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <PrimaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={runOcr} disabled={busy === 'extract'}>
                  {busy === 'extract' ? `${t('studyScannedRunning')} ${progress}`.trim() : t('studyScannedStart')}
                </PrimaryButton>
                <SecondaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={() => setScanned(null)}>
                  {t('studyCancel')}
                </SecondaryButton>
              </div>
            </div>
          ) : null}
      </Card>

      {pending ? (
        <Card className="mt-4 p-4">
          <SectionHeading title={t('studySectionsFound')} />
          <p className="mt-1 text-[12px] text-muted">
            {pending.pageCount} {t('studyPages')} · {pending.sections.length} {t('studySections')}
          </p>
          <ul className="mt-3 max-h-[280px] space-y-1 overflow-auto">
            {pending.sections.map((section) => (
              <li key={section.id} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(selected[section.id])}
                  onChange={(e) => setSelected((current) => ({ ...current, [section.id]: e.target.checked }))}
                />
                <span className="truncate text-[13px] text-ink">{section.title}</span>
                <span className="ms-auto shrink-0 text-[11px] text-muted">{section.text.split(/\s+/).length} {t('studyWords')}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-2">
            <PrimaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={startFromPending}>
              {t('studyUseLecture')}
            </PrimaryButton>
            <SecondaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={() => setPending(null)}>
              {t('studyCancel')}
            </SecondaryButton>
          </div>
        </Card>
      ) : null}

      {lecture && !pending ? (
        <div className="mt-4 grid gap-4 md:grid-cols-[260px_1fr]">
          <Card className="h-fit p-3">
            <p className="truncate text-[13px] font-semibold text-ink" title={lecture.title}>{lecture.title}</p>
            <ul className="mt-2 space-y-1">
              {lecture.sections.map((section) => {
                const done = Boolean(studies[section.id])
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      onClick={() => setOpenSection(section.id)}
                      className={cx(
                        'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12.5px]',
                        openSection === section.id ? 'bg-accentsoft text-accent' : 'text-inksoft hover:bg-panel',
                      )}
                    >
                      <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', done ? 'bg-ok' : 'bg-line')} />
                      <span className="truncate">{section.title}</span>
                      {busy === section.id ? <span className="ms-auto text-[10px] text-accent">…</span> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="mt-3 border-t border-line pt-3">
              <p className="text-[11px] font-semibold text-muted">{t('studyPickOutputs')}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setParts(parts.length === ALL_STUDY_PARTS.length ? ['summary'] : ALL_STUDY_PARTS)}
                  className={cx(
                    'rounded-full border px-2 py-0.5 text-[11px]',
                    parts.length === ALL_STUDY_PARTS.length
                      ? 'border-accent bg-accentsoft text-accent'
                      : 'border-line text-inksoft hover:border-accent',
                  )}
                >
                  {t('studyEverything')}
                </button>
                {PART_LABELS.map((item) => {
                  const on = parts.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setParts((current) => {
                          const next = current.includes(item.id)
                            ? current.filter((id) => id !== item.id)
                            : [...current, item.id]
                          return next.length ? next : ['summary']
                        })
                      }
                      className={cx(
                        'rounded-full border px-2 py-0.5 text-[11px]',
                        on && parts.length !== ALL_STUDY_PARTS.length
                          ? 'border-accent bg-accentsoft text-accent'
                          : 'border-line text-inksoft hover:border-accent',
                      )}
                    >
                      {t(item.key as never)}
                    </button>
                  )
                })}
              </div>
              <PrimaryButton className="mt-2 !min-h-0 !py-1.5 text-[12px]" onClick={generate} disabled={Boolean(busy)}>
                <SparkIcon className="h-4 w-4" /> {busy ? `${t('studyWorking')} ${progress}`.trim() : t('studyGenerate')}
              </PrimaryButton>
            </div>
          </Card>

          <div>
            {busy ? (
              <Card className="p-4">
                <p className="text-[12.5px] font-medium text-ink">{t('studyWorking')} {progress}</p>
                <p className="mt-1 text-[11.5px] text-muted">{currentSection?.title}</p>
              </Card>
            ) : !currentStudy && unavailable ? (
              <Card className="p-4">
                <p className="text-[12.5px] font-medium text-ink">{t('studyUnavailableTitle')}</p>
                <p className="mt-1 text-[11.5px] leading-6 text-muted">{t('studyUnavailableBody')}</p>
              </Card>
            ) : !currentStudy ? (
              <EmptyState title={t('studyEmptyTitle')} body={t('studyEmptyBody')} />
            ) : (
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[12px] text-muted">{currentSection?.title}</p>
                    <p className="text-[11px] text-muted">{t('studySampleNoteShort')}</p>
                  </div>
                  <div className="flex gap-2">
                    <SecondaryButton
                      className="!min-h-0 !py-1 text-[11px]"
                      onClick={() => speak(currentStudy.spokenSummary, currentSection?.title ?? '')}
                    >
                      {t('studyListen')}
                    </SecondaryButton>
                    {voices.length > 1 ? (
                      <select
                        aria-label={t('studyVoice')}
                        className="h-7 rounded-lg border border-line bg-surface px-1.5 text-[11px] text-inksoft"
                        value={voiceName || voices[0]?.name || ''}
                        onChange={(event) => {
                          setVoiceName(event.target.value)
                          try {
                            localStorage.setItem('hub.voice', event.target.value)
                          } catch {
                            /* the choice just does not persist */
                          }
                        }}
                      >
                        {voices.map((voice) => (
                          <option key={voice.name} value={voice.name}>
                            {voice.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    <SecondaryButton
                      className="!min-h-0 !py-1 text-[11px]"
                      onClick={() => {
                        triggerDownload(anchorRef.current, `${currentSection?.title ?? 'study'}.json`, JSON.stringify(currentStudy, null, 2))
                      }}
                    >
                      <DownloadIcon className="h-3.5 w-3.5" /> {t('studyExport')}
                    </SecondaryButton>
                  </div>
                </div>

                <a ref={anchorRef} className="hidden" aria-hidden="true" />
                <div className="mt-3 rounded-xl border border-line bg-panel p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      className={cx(inputClass, 'h-8 min-w-[220px] flex-1 text-[12.5px]')}
                      placeholder={t('studyExplainPlaceholder')}
                      value={line}
                      onChange={(e) => setLine(e.target.value)}
                    />
                    <SecondaryButton
                      className="!min-h-0 !py-1 text-[11px]"
                      disabled={!line.trim() || explaining}
                      onClick={async () => {
                        setExplaining(true)
                        setExplanation('')
                        try {
                          setExplanation(await explainLine(line, currentSection?.text ?? ''))
                        } catch (err) {
                          setExplanation(err instanceof Error ? err.message : 'failed')
                        } finally {
                          setExplaining(false)
                        }
                      }}
                    >
                      {explaining ? t('studyWorking') : t('studyExplain')}
                    </SecondaryButton>
                  </div>
                  {explanation ? (
                    <p className="mt-2 border-t border-line pt-2 text-[13px] leading-relaxed text-ink">
                      <LockedText text={explanation} />
                    </p>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {tabs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={cx(
                        'rounded-full border px-2.5 py-1 text-[11.5px] font-medium',
                        tab === item.id ? 'border-accent bg-accentsoft text-accent' : 'border-line text-inksoft hover:border-accent',
                      )}
                    >
                      {item.label}
                      {item.count ? <span className="ms-1 text-muted">{item.count}</span> : null}
                    </button>
                  ))}
                </div>

                <div className="mt-4 space-y-3 text-[13.5px] leading-relaxed text-ink">
                  {tab === 'summary' ? <p><LockedText text={currentStudy.summary} /></p> : null}
                  {tab === 'points' ? (
                    <ul className="list-disc space-y-1.5 ps-5">
                      {currentStudy.keyPoints.map((point, i) => (
                        <li key={i}><LockedText text={point} /></li>
                      ))}
                    </ul>
                  ) : null}
                  {tab === 'practical' ? (
                    currentStudy.practical.length ? (
                      <ol className="list-decimal space-y-1.5 ps-5">
                        {currentStudy.practical.map((step, i) => (
                          <li key={i}><LockedText text={step} /></li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-muted">{t('studyNoPractical')}</p>
                    )
                  ) : null}
                  {tab === 'questions' ? (
                    <div className="space-y-4">
                      {currentStudy.questions.map((question, qi) => (
                        <div key={qi} className="rounded-xl border border-line p-3">
                          <p className="font-medium"><LockedText text={question.stem} /></p>
                          <ul className="mt-2 space-y-1">
                            {question.options.map((option, oi) => (
                              <li
                                key={oi}
                                className={cx(
                                  'rounded-lg px-2 py-1',
                                  oi === question.answer ? 'bg-oksoft text-ok' : 'text-inksoft',
                                )}
                              >
                                <LockedText text={`${String.fromCharCode(65 + oi)}. ${option}`} />
                              </li>
                            ))}
                          </ul>
                          <p className="mt-2 text-[12.5px] text-ok"><LockedText text={question.whyRight} /></p>
                          <ul className="mt-1 space-y-1 text-[12px] text-muted">
                            {question.whyWrong.map((why, wi) => (
                              <li key={wi}><LockedText text={why} /></li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {tab === 'exam' ? (
                    <ul className="list-disc space-y-1.5 ps-5">
                      {currentStudy.examPrediction.map((item, i) => (
                        <li key={i}><LockedText text={item} /></li>
                      ))}
                    </ul>
                  ) : null}
                  {tab === 'tables' ? (
                    <div className="space-y-4">
                      {currentStudy.tables.map((table, ti) => (
                        <div key={ti}>
                          <p className="mb-1 font-medium"><LockedText text={table.title} /></p>
                          <div className="overflow-auto">
                            <table className="w-full border-collapse text-[12.5px]">
                              <thead>
                                <tr>
                                  {table.columns.map((column, ci) => (
                                    <th key={ci} className="border border-line bg-panel px-2 py-1 text-start font-semibold">
                                      <LockedText text={column} />
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {table.rows.map((row, ri) => (
                                  <tr key={ri}>
                                    {row.map((cell, ci) => (
                                      <td key={ci} className="border border-line px-2 py-1 align-top">
                                        <LockedText text={cell} />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {tab === 'cards' ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {currentStudy.flashcards.map((card, ci) => (
                        <div key={ci} className="rounded-xl border border-line p-2.5">
                          <p className="font-medium"><LockedText text={card.front} /></p>
                          <p className="mt-1 text-[12.5px] text-muted"><LockedText text={card.back} /></p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {tab === 'map' ? (
                    <ul className="space-y-2">
                      {currentStudy.mindMap.map((node, ni) => (
                        <li key={ni} className="rounded-xl border border-line p-2.5">
                          <p className="font-medium"><LockedText text={node.label} /></p>
                          <ul className="mt-1 flex flex-wrap gap-1.5">
                            {node.children.map((child, ci) => (
                              <li key={ci} className="rounded-full bg-panel px-2 py-0.5 text-[11.5px] text-inksoft">
                                <LockedText text={child} />
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {tab === 'spoken' ? <p><LockedText text={currentStudy.spokenSummary} /></p> : null}
                </div>
              </Card>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
