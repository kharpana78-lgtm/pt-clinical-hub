import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import { sanitizeText } from '../lib/sanitize'
import { extractPdf, NoTextLayerError } from '../lib/pdf'
import { hashFile, ocrPdf } from '../lib/ocr'
import { randomHex } from '../lib/random'
import { compactExams, deleteExam, groupResults, listExams, matchExam, repairExamQuotes, saveExam, splitQuestions, type SavedExam } from '../lib/exams'
import { formatDay, formatWhen } from '../lib/when'
import { Card, PrimaryButton, SecondaryButton, SectionHeading, cx } from './ui'

/**
 * امتحانات قديمة: his past papers, read against his own lectures.
 *
 * The page answers one question - which parts of the lecture does the examiner
 * keep returning to - so the paper is grouped by lecture part with a count, and
 * every question carries the line of his lecture it turns on. A question that
 * matches nothing says so; a wrong match would be worse than none.
 */
export function ExamsView() {
  const { t, lang } = useLang()
  const ar = lang === 'ar'
  const input = useRef<HTMLInputElement | null>(null)
  const [exams, setExams] = useState<SavedExam[]>([])
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [open, setOpen] = useState<string>('')

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        // The store is folded before anything is drawn: duplicates used to be
        // hidden only while reading, so the device kept every copy and the next
        // upload added one more. This is the write-side cleanup.
        await compactExams()
        // A paper saved before the quote was cut at a sentence still holds the old
        // broken line; the repair runs once, locally, before anything is drawn.
        await repairExamQuotes()
        const found = await listExams()
        if (alive) {
          setExams(found)
          setOpen(found[0]?.id ?? '')
        }
      } catch {
        if (alive) setExams([])
      } finally {
        if (alive) setReady(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  const active = exams.find((exam) => exam.id === open) ?? exams[0] ?? null
  const groups = useMemo(() => (active ? groupResults(active.results) : []), [active])
  const matched = active ? active.results.filter((result) => result.match).length : 0

  const read = async (files: FileList | null) => {
    if (!files || !files.length) return
    setError('')
    for (const file of Array.from(files)) {
      try {
        setBusy(`${file.name}`)
        let pages: Array<{ page: number; text: string }> = []
        let scanned = false
        try {
          const extracted = await extractPdf(file, { onProgress: (page, total) => setBusy(`${file.name} · ${page}/${total}`) })
          pages = extracted.pages
        } catch (problem) {
          if (!(problem instanceof NoTextLayerError)) throw problem
          // A scanned paper is the normal case for a past exam, so it is read as
          // images instead of being refused.
          scanned = true
          pages = await ocrPdf(file, {
            onProgress: (progress) => setBusy(`${file.name} · ${progress.page}/${progress.total}`),
          })
        }
        const text = pages.map((page) => page.text).join('\n')
        const questions = splitQuestions(text)
        if (!questions.length) {
          setError(`${file.name}: ${t('examsNoQuestions')}`)
          continue
        }
        const results = await matchExam(questions)
        const exam: SavedExam = {
          id: `exam-${randomHex(6)}`,
          name: file.name.replace(/\.pdf$/i, ''),
          at: Date.now(),
          pages: pages.length,
          scanned,
          questions,
          results,
        }
        await saveExam(exam)
        setOpen(exam.id)
        setExams(await listExams())
      } catch (problem) {
        setError(`${file.name}: ${problem instanceof Error ? problem.message : String(problem)}`)
      } finally {
        setBusy('')
      }
    }
    if (input.current) input.current.value = ''
  }

  if (!ready) return <div className="p-6 text-[13px] text-muted">{ar ? 'بيحمّل...' : 'Loading...'}</div>

  return (
    <div className="mx-auto w-full max-w-4xl p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2 print:hidden">
        <SectionHeading title={t('examsTitle')} subtitle={t('examsIntro')} />
        <div className="flex gap-2">
          <input
            ref={input}
            type="file"
            accept="application/pdf"
            multiple
            className="hidden"
            onChange={(event) => void read(event.target.files)}
          />
          <PrimaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => input.current?.click()} disabled={Boolean(busy)}>
            {busy ? `${t('examsReading')} ${busy}` : t('examsUpload')}
          </PrimaryButton>
          {active ? (
            <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => window.print()}>
              {ar ? 'طباعة / PDF' : 'Print / PDF'}
            </SecondaryButton>
          ) : null}
        </div>
      </div>

      {error ? (
        <Card className="mb-3 border-warn p-3">
          <p className="text-[12px] leading-6 text-ink">{error}</p>
        </Card>
      ) : null}

      {!exams.length ? (
        <Card className="p-4">
          <p className="text-[13px] font-semibold text-ink">{t('examsEmptyTitle')}</p>
          <p className="mt-1 text-[12px] leading-6 text-inksoft">{t('examsEmptyBody')}</p>
        </Card>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5 print:hidden">
            {/* Each paper carries its own date and its own delete. The chips used to
                be name and count only, so twelve copies of one paper were twelve
                identical chips with a single delete at the far end. */}
            {exams.map((exam) => (
              <span
                key={exam.id}
                className={cx(
                  'flex items-center rounded-full border',
                  active?.id === exam.id ? 'border-accent bg-accentsoft text-accent' : 'border-line text-inksoft',
                )}
              >
                <button
                  type="button"
                  onClick={() => setOpen(exam.id)}
                  dir="auto"
                  className="max-w-[15rem] truncate px-2.5 py-1 text-[11.5px] hover:text-accent"
                >
                  {exam.name} · {exam.questions.length} · {formatDay(exam.at, lang)}
                </button>
                <button
                  type="button"
                  aria-label={ar ? 'امسح الامتحان' : 'Delete exam'}
                  onClick={async () => {
                    await deleteExam(exam.id)
                    const rest = await listExams()
                    setExams(rest)
                    setOpen((current) => (current === exam.id ? rest[0]?.id ?? '' : current))
                  }}
                  className="px-1.5 py-1 text-[12px] leading-none text-muted hover:text-bad"
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          {active ? (
            <article className="cram-sheet rounded-xl border border-line bg-surface p-5 text-ink">
              <header className="border-b border-line pb-2">
                <p className="text-[10.5px] uppercase tracking-wide text-muted">{t('examsTitle')}</p>
                <h1 dir="auto" className="mt-0.5 text-[17px] font-semibold leading-6">
                  {active.name}
                </h1>
                <p className="text-[11px] text-muted">
                  {active.questions.length} {t('examsQuestions')} · {matched} {t('examsMatched')} ·{' '}
                  {active.questions.length - matched} {t('examsUnmatched')}
                  {active.scanned ? ` · ${t('examsScanned')}` : ''} · {formatWhen(active.at, lang)}
                </p>
              </header>

              {groups.map((group) => (
                <section key={`${group.lectureTitle}|${group.sectionTitle}`} className="mt-3 break-inside-avoid">
                  <h2 className="flex flex-wrap items-baseline justify-between gap-2 text-[12px] font-semibold text-accent">
                    <span dir="auto">
                      {group.matched ? `${group.lectureTitle} · ${group.sectionTitle}` : t('examsNoMatchHeading')}
                    </span>
                    <span className="text-[11px] text-muted">
                      {group.items.length} {group.items.length === 1 ? t('examsQuestionOne') : t('examsQuestions')}
                    </span>
                  </h2>
                  <ol className="mt-1 space-y-2">
                    {group.items.map((result) => (
                      <li key={`${result.question.n}-${result.question.text.slice(0, 24)}`} className="rounded-lg border border-line p-2">
                        {/* A past paper is English inside an Arabic page. The number
                            and the stem share ONE direction, decided by the stem: split
                            across two spans the number was reordered to the end of the
                            line and rendered as "…presents1.", and before that the
                            question mark jumped to the front. dir="auto" on the whole
                            paragraph keeps the number at the start for an English
                            question and at the start for an Arabic one. */}
                        <p dir="auto" className="text-[12.5px] leading-6 text-ink">
                          <span className="text-muted">{result.question.n}. </span>
                          <LockedText text={sanitizeText(result.question.text)} />
                        </p>
                        {result.match ? (
                          <>
                            {/* The label is Arabic and the quote is the lecture's own
                                English. Inline, the quote's words wrapped around the
                                label and read as one broken sentence; as a block with
                                its own direction the quote starts on its own line and
                                reads left to right. */}
                            <div className="mt-1 text-[11.5px] leading-5 text-inksoft">
                              <span className="font-semibold text-ink">{t('examsWhy')}:</span>
                              <p dir="auto" className="text-start">
                                <LockedText text={sanitizeText(result.match.why)} />
                              </p>
                            </div>
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted">
                              {/* One rare term carrying a match is honest evidence, but it
                                  is weaker than two terms agreeing, and the page says which
                                  it is instead of showing them the same. */}
                              <span
                                className={
                                  result.match.confidence === 'strong'
                                    ? 'rounded-full border border-ok/40 px-1.5 text-ok'
                                    : 'rounded-full border border-warn/50 px-1.5 text-warn'
                                }
                              >
                                {result.match.confidence === 'strong' ? t('examsStrong') : t('examsWeak')}
                              </span>
                              <span dir="ltr">{result.match.shared.join(' · ')}</span>
                            </p>
                          </>
                        ) : (
                          <p className="mt-1 text-[11.5px] leading-5 text-warn">{t('examsNoMatchBody')}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </article>
          ) : null}
        </>
      )}
    </div>
  )
}
