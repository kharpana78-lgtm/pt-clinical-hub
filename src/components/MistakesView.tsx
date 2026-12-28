import { useEffect, useMemo, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import { sanitizeText } from '../lib/sanitize'
import { clearMistakes, groupMistakes, listMistakes, setLearned, visibleMistakes, type Mistake } from '../lib/mistakes'
import { formatDay } from '../lib/when'

/** Where an entry sends him back to: its sheet, its quiz, or its case step. */
function backLink(row: Mistake): string {
  if (row.lectureId && row.sectionId) return `#/cram/${row.lectureId}/${row.sectionId}`
  if (row.quizId) return `#/quiz/${row.quizId}`
  if (row.caseId) return `#/case/${row.caseId}${row.caseStep ? `/${row.caseStep}` : ''}`
  return ''
}
import { Card, PrimaryButton, SecondaryButton, SectionHeading, cx } from './ui'

/**
 * غلطاتك: a file of his own mistakes, and nothing else.
 *
 * It is built to be short. Three mistakes print as three, with no introduction to
 * read past and no padding to make the page look fuller than his revision is. The
 * page is printed and carried, like the cram sheet, so the layout is the sheet's.
 */
export function MistakesView() {
  const { t, lang } = useLang()
  const ar = lang === 'ar'
  const [rows, setRows] = useState<Mistake[]>([])
  const [ready, setReady] = useState(false)
  // A file that grows past a screen needs a shape: the learned ones step out of the
  // way, and each source folds, so he reaches the live entries without scrolling.
  const [showLearned, setShowLearned] = useState(false)
  const [folded, setFolded] = useState<Record<string, boolean>>({})

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const found = await listMistakes()
        if (alive) setRows(found)
      } catch {
        if (alive) setRows([])
      } finally {
        if (alive) setReady(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  const shown = useMemo(() => visibleMistakes(rows, { showLearned }), [rows, showLearned])
  const groups = useMemo(() => groupMistakes(shown), [shown])
  const live = rows.filter((row) => !row.learnedAt).length
  const learned = rows.length - live
  const long = rows.length > 10

  const mark = async (id: string, learnedNow: boolean) => {
    await setLearned(id, learnedNow)
    setRows(await listMistakes())
  }

  if (!ready) return <div className="p-6 text-[13px] text-muted">{ar ? 'بيحمّل...' : 'Loading...'}</div>

  return (
    <div className="mx-auto w-full max-w-4xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <SectionHeading
          title={t('mistakesTitle')}
          subtitle={t('mistakesIntro')}
        />
        <div className="flex gap-2">
          {rows.length ? (
            <>
              <PrimaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => window.print()}>
                {ar ? 'طباعة / PDF' : 'Print / PDF'}
              </PrimaryButton>
              {long && learned ? (
                <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => setShowLearned((current) => !current)}>
                  {showLearned ? t('mistakesHideLearned') : `${t('mistakesShowLearned')} (${learned})`}
                </SecondaryButton>
              ) : null}
              <SecondaryButton
                className="!min-h-0 !py-1 text-[11px]"
                onClick={async () => {
                  await clearMistakes()
                  setRows([])
                }}
              >
                {ar ? 'امسح الكل' : 'Clear all'}
              </SecondaryButton>
            </>
          ) : null}
        </div>
      </div>

      {!rows.length ? (
        <Card className="p-4">
          <p className="text-[13px] font-semibold text-ink">{t('mistakesEmptyTitle')}</p>
          <p className="mt-1 text-[12px] leading-6 text-inksoft">{t('mistakesEmptyBody')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="#/quiz" className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-inksoft hover:border-accent hover:text-accent">
              {t('quiz')}
            </a>
            <a href="#/study" className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-inksoft hover:border-accent hover:text-accent">
              {t('studyNav')}
            </a>
          </div>
        </Card>
      ) : (
        <article className="cram-sheet rounded-xl border border-line bg-surface p-5 text-ink">
          <header className="border-b border-line pb-2">
            <p className="text-[10.5px] uppercase tracking-wide text-muted">{t('mistakesTitle')}</p>
            <h1 className="mt-0.5 text-[17px] font-semibold leading-6">{t('mistakesFileHeading')}</h1>
            <p className="text-[11px] text-muted">
              {long
                ? `${live} ${live === 1 ? t('mistakesOne') : t('mistakesMany')}${learned ? ` · ${learned} ${t('mistakesLearnedCount')}` : ''}`
                : `${rows.length} ${rows.length === 1 ? t('mistakesOne') : t('mistakesMany')}`}{' '}
              · {formatDay(rows[0].at, lang)}
            </p>
          </header>

          {groups.map((group) => (
            <section key={group.title || 'other'} className="mt-3 break-inside-avoid">
              {group.title ? (
                long ? (
                  <button
                    type="button"
                    onClick={() => setFolded((current) => ({ ...current, [group.title]: !current[group.title] }))}
                    className="flex w-full items-center justify-between gap-2 text-start"
                  >
                    <h2 className="text-[12px] font-semibold text-accent">{group.title}</h2>
                    <span className="text-[11px] text-muted">
                      {group.items.length} · {folded[group.title] ? '＋' : '－'}
                    </span>
                  </button>
                ) : (
                  <h2 className="text-[12px] font-semibold text-accent">{group.title}</h2>
                )
              ) : null}
              <ol className={cx('mt-1 space-y-2', long && folded[group.title] ? 'hidden print:block' : '')}>
                {group.items.map((row, index) => (
                  <li key={row.id} className="rounded-lg border border-line p-2">
                    <p className="text-[12.5px] font-medium leading-6 text-ink">
                      <span className="text-muted">{index + 1}. </span>
                      <LockedText text={sanitizeText(row.stem)} />
                    </p>
                    <p className="mt-1 text-[11.5px] leading-5 text-bad">
                      <span className="font-semibold">{t('mistakesYourAnswer')}: </span>
                      <LockedText text={sanitizeText(row.chosen)} />
                    </p>
                    <p className="text-[11.5px] leading-5 text-ok">
                      <span className="font-semibold">{t('mistakesRightAnswer')}: </span>
                      <LockedText text={sanitizeText(row.correct)} />
                    </p>
                    {row.why || row.whyRight ? (
                      <p className="mt-1 text-[11.5px] leading-5 text-inksoft">
                        <span className="font-semibold text-ink">{t('mistakesWhy')}: </span>
                        <LockedText
                          text={sanitizeText(
                            // A generated pack's own line about the wrong option often
                            // only restates its number ("3.5 ms is above the threshold"),
                            // which does not tell him why he was wrong. The line that
                            // names the distinction is the one about the right answer,
                            // so the two print together.
                            row.why && row.whyRight && row.whyRight !== row.why
                              ? `${row.why} · ${row.whyRight}`
                              : row.why || row.whyRight || '',
                          )}
                        />
                      </p>
                    ) : null}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      {/* Every entry can take him back: the pack's section sheet,
                          the quiz it came from, or the case at that very step. An
                          entry with nowhere to go was half a revision note. */}
                      {backLink(row) ? (
                        <a href={backLink(row) as string} className="text-[11px] text-accent underline decoration-dotted">
                          {t('mistakesGoBack')}
                        </a>
                      ) : <span />}
                      <button
                        type="button"
                        onClick={() => void mark(row.id, !row.learnedAt)}
                        className={cx('text-[11px] print:hidden', row.learnedAt ? 'text-ok' : 'text-muted hover:text-accent')}
                      >
                        {row.learnedAt ? t('mistakesUnlearn') : t('mistakesLearned')}
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </article>
      )}
    </div>
  )
}
