import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import { sanitizeText } from '../lib/sanitize'
import { loadReview, reviewToMarkdown, type ReviewDocument } from '../lib/review'
import { triggerDownload } from '../lib/download'
import { Card, PrimaryButton, SecondaryButton, SectionHeading } from './ui'

/**
 * مراجعة المادة كلها في ملف واحد.
 *
 * One printable document built from the packs he already generated: his lectures in
 * their own order, each section's summary, its key points and what is expected in
 * the exam. A section with no pack is counted and named, never printed as an empty
 * heading - a review file with a hole in it is worse than a shorter one.
 */
export function ReviewView() {
  const { t, lang } = useLang()
  const ar = lang === 'ar'
  const [doc, setDoc] = useState<ReviewDocument | null>(null)
  const [ready, setReady] = useState(false)
  const anchor = useRef<HTMLAnchorElement | null>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const built = await loadReview()
        if (alive) setDoc(built)
      } catch {
        if (alive) setDoc(null)
      } finally {
        if (alive) setReady(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  const printed = useMemo(
    () => (doc ? doc.lectures.flatMap((lecture) => lecture.sections.filter((section) => !section.missing)) : []),
    [doc],
  )

  if (!ready) return <div className="p-6 text-[13px] text-muted">{ar ? 'بيحمّل...' : 'Loading...'}</div>

  if (!doc || (!doc.total && !doc.lecturesWithoutParts.length)) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4">
        <SectionHeading title={t('reviewTitle')} subtitle={t('reviewIntro')} />
        <Card className="mt-3 p-4">
          <p className="text-[13px] font-semibold text-ink">{t('reviewEmptyTitle')}</p>
          <p className="mt-1 text-[12px] leading-6 text-inksoft">{t('reviewEmptyBody')}</p>
          <div className="mt-3">
            <a href="#/study" className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-inksoft hover:border-accent hover:text-accent">
              {t('studyNav')}
            </a>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl p-4">
      <a ref={anchor} className="hidden" aria-hidden />
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2 print:hidden">
        <SectionHeading title={t('reviewTitle')} subtitle={t('reviewIntro')} />
        <div className="flex flex-wrap gap-2">
          {printed.length ? (
            <>
              <PrimaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => window.print()}>
                {ar ? 'طباعة / PDF' : 'Print / PDF'}
              </PrimaryButton>
              <SecondaryButton
                className="!min-h-0 !py-1 text-[11px]"
                onClick={() =>
                  triggerDownload(anchor.current, `review-${Date.now()}.md`, reviewToMarkdown(doc, ar ? 'ar' : 'en'), 'text/markdown')
                }
              >
                {ar ? 'نزّل ملف نصي' : 'Download text file'}
              </SecondaryButton>
            </>
          ) : null}
        </div>
      </div>

      <Card className="mb-3 p-3 print:hidden">
        <p className="text-[12px] leading-6 text-inksoft">
          {doc.included} {t('reviewSectionsIn')}
          {doc.missing ? ` · ${doc.missing} ${t('reviewSectionsMissing')}` : ''}
        </p>
        {doc.missing ? (
          <p className="mt-1 text-[11.5px] leading-5 text-muted">{t('reviewMissingNote')}</p>
        ) : null}
      </Card>

      {printed.length ? (
        <article className="cram-sheet rounded-xl border border-line bg-surface p-5 text-ink">
          <header className="border-b border-line pb-2">
            <p className="text-[10.5px] uppercase tracking-wide text-muted">{t('reviewTitle')}</p>
            <h1 className="mt-0.5 text-[17px] font-semibold leading-6">{t('reviewFileHeading')}</h1>
          </header>

          {/* The contents is what makes one file usable: which lecture, which part,
              and how much it carries. */}
          <section className="mt-3">
            <h2 className="text-[12px] font-semibold text-accent">{ar ? 'المحتويات' : 'Contents'}</h2>
            <ol className="mt-1 space-y-0.5 text-[11.5px] leading-5">
              {doc.lecturesWithoutParts.map((title) => (
                <li key={title} className="text-warn">
                  <span className="font-semibold">{title}</span>
                  {` — ${t('reviewNoParts')}`}
                </li>
              ))}
              {doc.lectures.map((lecture) => {
                const present = lecture.sections.filter((section) => !section.missing)
                const absent = lecture.sections.filter((section) => section.missing)
                return (
                  <li key={lecture.lectureId}>
                    <span className="font-semibold text-ink">{lecture.lectureTitle}</span>
                    <ul className="ps-4">
                      {present.map((section) => (
                        <li key={section.sectionId} className="text-inksoft">
                          {section.sectionTitle}
                          {` · ${section.counts.points} ${t('reviewPoints')} · ${section.counts.exam} ${t('reviewExpected')}`}
                        </li>
                      ))}
                      {/* A lecture whose parts never parsed repeats one heading on every
                          page, so naming each one printed the same line twelve times.
                          One count says the same thing and stays readable. */}
                      {absent.length === 1 ? (
                        <li className="text-warn">
                          {absent[0].sectionTitle} — {t('reviewSectionNotGenerated')}
                        </li>
                      ) : absent.length > 1 ? (
                        <li className="text-warn">
                          {absent.length} {t('reviewSectionsMissing')}
                        </li>
                      ) : null}
                    </ul>
                  </li>
                )
              })}
            </ol>
          </section>

          {doc.lectures.map((lecture) => {
            const sections = lecture.sections.filter((section) => !section.missing)
            if (!sections.length) return null
            return (
              <section key={lecture.lectureId} className="mt-4">
                <h2 className="border-b border-line pb-1 text-[13.5px] font-semibold text-ink">
                  <LockedText text={sanitizeText(lecture.lectureTitle)} />
                </h2>
                {sections.map((section) => (
                  <div key={section.sectionId} className="mt-3 break-inside-avoid">
                    <h3 className="text-[12px] font-semibold text-accent">
                      <LockedText text={sanitizeText(section.sectionTitle)} />
                    </h3>
                    {section.summary ? (
                      <p className="mt-1 text-[12px] leading-6 text-inksoft">
                        <LockedText text={sanitizeText(section.summary)} />
                      </p>
                    ) : null}
                    {section.keyPoints.length ? (
                      <ul className="mt-1.5 list-disc space-y-0.5 ps-5 text-[11.5px] leading-5 text-inksoft">
                        {section.keyPoints.map((point, index) => (
                          <li key={index}>
                            <LockedText text={sanitizeText(point)} />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {section.practical.length ? (
                      <>
                        <p className="mt-2 text-[11px] font-semibold text-muted">{t('studyPractical')}</p>
                        <ol className="mt-0.5 list-decimal space-y-0.5 ps-5 text-[11.5px] leading-5 text-inksoft">
                          {section.practical.map((step, index) => (
                            <li key={index}>
                              <LockedText text={sanitizeText(step)} />
                            </li>
                          ))}
                        </ol>
                      </>
                    ) : null}
                    {section.tables.map((table, index) => (
                      <div key={index} className="mt-2 overflow-x-auto">
                        {table.title ? (
                          <p className="mb-1 text-[11px] font-semibold text-muted">
                            <LockedText text={sanitizeText(table.title)} />
                          </p>
                        ) : null}
                        <table className="w-full border-collapse text-[11px] leading-5">
                          <thead>
                            <tr>
                              {table.columns.map((column, columnIndex) => (
                                <th key={columnIndex} className="border border-line bg-panel px-1.5 py-1 text-start font-semibold text-ink">
                                  <LockedText text={sanitizeText(column)} />
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {table.rows.map((row, rowIndex) => (
                              <tr key={rowIndex}>
                                {row.map((cell, cellIndex) => (
                                  <td key={cellIndex} className="border border-line px-1.5 py-1 align-top text-inksoft">
                                    <LockedText text={sanitizeText(cell)} />
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                    {section.examPrediction.length ? (
                      <>
                        <p className="mt-2 text-[11px] font-semibold text-muted">{t('reviewExpected')}</p>
                        <ul className="mt-0.5 list-disc space-y-0.5 ps-5 text-[11.5px] leading-5 text-inksoft">
                          {section.examPrediction.map((item, index) => (
                            <li key={index}>
                              <LockedText text={sanitizeText(item)} />
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                  </div>
                ))}
              </section>
            )
          })}
        </article>
      ) : (
        <Card className="p-4">
          <p className="text-[13px] font-semibold text-ink">{t('reviewNothingGenerated')}</p>
          <p className="mt-1 text-[12px] leading-6 text-inksoft">{t('reviewNothingBody')}</p>
          <div className="mt-3">
            <a href="#/study" className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-inksoft hover:border-accent hover:text-accent">
              {t('studyNav')}
            </a>
          </div>
        </Card>
      )}
    </div>
  )
}
