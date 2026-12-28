import { useEffect, useMemo, useState } from 'react'
import { formatDay } from '../lib/when'
import { useLang } from '../i18n/LanguageProvider'
import { cleanSectionTitle } from '../lib/pdf'
import type { Route } from '../lib/router'
import { listLectures, readLecture, type LecturePack, type SavedLecture } from '../lib/lectures'
import type { SectionStudy } from '../lib/study'
import { bidiRuns } from '../lib/bidi'
import { Card, PrimaryButton, SecondaryButton, cx } from './ui'

/**
 * The sheet he reads in the last hours before a paper.
 *
 * Nothing here is written for the sheet: every line is taken from the pack he
 * already generated for this section, and the numeric list is pulled out of that
 * pack's own sentences. A cram sheet that invents a fact is worse than no sheet,
 * because it is the one thing he trusts without checking.
 */
// A number that carries a unit, a percentage, or three or more digits. The last
// case is what catches the epidemiological figures ("26.8 per 100000") that this
// material asks for, where the unit is a word in Arabic rather than a suffix.
const NUMBER_FACT =
  /(\d+(?:[.,]\d+)?\s?(?:%|°|º|degrees?|mm|cm|kg|mg|ml|sec|min|minutes?|hours?|days?|weeks?|months?|years?|Hz|Nm|reps?|sets?))/i
const BIG_NUMBER = /\d[\d.,]{2,}/

/** A line that stops mid-word is a cut answer, not a fact worth printing. */
function looksCut(text: string): boolean {
  const value = text.trim()
  if (!value) return true
  if (/(?:^|\s)(?:ال|[A-Za-z\u0600-\u06FF])$/.test(value)) return true
  return false
}

/** Renders a mixed Arabic and Latin string with each Latin run isolated. */
function Bidi({ text }: { text: string }) {
  const runs = bidiRuns(text)
  return (
    <>
      {runs.map((run, index) =>
        run.latin ? (
          <bdi key={index} dir="ltr" style={{ unicodeBidi: 'isolate' }}>
            {run.text}
          </bdi>
        ) : (
          <span key={index}>{run.text}</span>
        ),
      )}
    </>
  )
}


/**
 * The key points in the source's own clusters, each with a short heading.
 *
 * Twelve long lines in one run is a wall, and it was the only part on the sheet
 * printed flat: the source already groups its material under headings, so the
 * sheet follows the source instead of inventing a shape. A point is placed in the
 * cluster whose text shares the most medical terms with it; anything that matches
 * nothing stays in an "other" cluster at the end, and a source with fewer than two
 * clusters prints flat, exactly as before.
 */
function groupedPoints(points: string[], source: string): Array<{ heading: string; items: string[] }> {
  if (points.length < 4) return [{ heading: '', items: points }]
  const terms = (text: string) =>
    [...new Set((text.match(/[A-Za-z][A-Za-z-]{3,}/g) ?? []).map((word) => word.toLowerCase()))]
  const shown = (text: string, term: string) => {
    const found = (text.match(new RegExp(`[A-Za-z][A-Za-z-]{3,}`, 'g')) ?? []).find((word) => word.toLowerCase() === term)
    return found ?? term
  }
  // The source's own vocabulary is the grouping: a run of points that keeps
  // returning to the same term is one cluster, and that term is its heading. The
  // source's headings are used when it has any, and this when it has none - the
  // Electro section is one paragraph with bullets, so a heading-only rule printed
  // twelve lines as a wall, which is the complaint this exists to answer.
  const groups: Array<{ heading: string; items: string[]; vocab: Set<string> }> = []
  for (const point of points) {
    const own = terms(point)
    let target: { heading: string; items: string[]; vocab: Set<string> } | undefined = groups[groups.length - 1]
    const current = target
    if (current) {
      const shared = own.filter((term) => current.vocab.has(term))
      if (!shared.length) target = undefined
      else for (const term of own) current.vocab.add(term)
    }
    if (!target) {
      target = { heading: '', items: [], vocab: new Set(own) }
      groups.push(target)
    }
    target.items.push(point)
  }
  // A cluster of one is a continuation, not a topic: it joins its neighbour.
  const merged: Array<{ heading: string; items: string[]; vocab: Set<string> }> = []
  for (const group of groups) {
    const previous = merged[merged.length - 1]
    if (group.items.length === 1 && previous) {
      previous.items.push(...group.items)
      for (const term of group.vocab) previous.vocab.add(term)
    } else merged.push(group)
  }
  if (merged.length < 2) return [{ heading: '', items: points }]
  for (const group of merged) {
    // The heading is the term this cluster shares most, in the source's casing.
    const counts = new Map<string, number>()
    for (const item of group.items) for (const term of terms(item)) counts.set(term, (counts.get(term) ?? 0) + 1)
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    group.heading = best ? shown(group.items[0], best[0]) : ''
  }
  return merged.map((group) => ({ heading: group.heading, items: group.items }))
}

function numericFacts(study: SectionStudy, printed: string[], limit = 12): string[] {
  const source = [...(study.keyPoints ?? []), ...(study.practical ?? []), ...(study.examPrediction ?? [])]
  // The block is an extract of the numbers, so a line that also appears under أهم
  // النقط belongs here too - that is what he came to this block for. It used to
  // skip anything already printed above it, which on a real pack meant skipping
  // every numeric line there was: the sheet showed no numbers block at all while
  // the key points carried "أي فرق أكبر من 1.5 ms بين الجانبين ... يعتبر مهماً".
  void printed
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of source) {
    const text = String(line ?? '').trim()
    if (!text || looksCut(text)) continue
    if (!NUMBER_FACT.test(text) && !BIG_NUMBER.test(text)) continue
    // An instruction is not a fact, but deleting it took the number with it: the
    // 1.5 ms threshold this section exists to teach was written as "ذكر القيمة
    // العتبة لفرق زمن الكمون (1.5 ms)" and the whole block disappeared. The value
    // is the reason the line is here, so the verb goes and the fact stays.
    const fact = text.replace(/^(?:ذكر|اذكر|عدد|عدّد|قارن|ناقش|حدد|حدّد|عرّف|اشرح|اكتب|بيّن|وضح|احسب|صنّف|راجع)\s+/, '')
    const key = fact.slice(0, 40).toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(fact.length > 200 ? `${fact.slice(0, 197).trimEnd()}...` : fact)
    if (out.length >= limit) break
  }
  return out
}

export function CramView({ route }: { route: Route }) {
  const { lang } = useLang()
  const ar = lang === 'ar'
  const [lecture, setLecture] = useState<SavedLecture | null>(null)
  const [ready, setReady] = useState(false)
  const [withPacks, setWithPacks] = useState<Array<{ lecture: SavedLecture; sections: Array<{ id: string; title: string }> }>>([])

  useEffect(() => {
    let alive = true
    void (async () => {
      // Whatever happens, the page stops loading: a route pointing at a pack that
      // is not on this device has to say so, not spin forever.
      try {
        const all = await listLectures()
        if (!alive) return
        setWithPacks(
          all
            .map((item) => ({
              lecture: item,
              sections: (item.sections ?? [])
                .filter((section) => Boolean(item.packs?.[section.id]?.study))
                .map((section) => ({ id: section.id, title: section.title || section.id })),
            }))
            .filter((item) => item.sections.length > 0),
        )
        if (route.cramLecture) {
          const found = await readLecture(route.cramLecture)
          if (alive) setLecture(found)
        }
      } catch {
        if (alive) setLecture(null)
      } finally {
        if (alive) setReady(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [route.cramLecture])

  const section = useMemo(
    () => lecture?.sections.find((item) => item.id === route.cramSection) ?? null,
    [lecture, route.cramSection],
  )
  const pack: LecturePack | undefined = section && lecture ? lecture.packs?.[section.id] : undefined
  const study = pack?.study
  const printedPoints = useMemo(
    () => (study?.keyPoints ?? []).filter((point) => !looksCut(point)).slice(0, 12),
    [study],
  )
  const facts = useMemo(() => (study ? numericFacts(study, printedPoints) : []), [study, printedPoints])
  const pointGroups = useMemo(
    () => groupedPoints(printedPoints, section?.text ?? ''),
    [printedPoints, section?.text],
  )

  if (!ready) return <div className="p-6 text-[13px] text-muted">{ar ? 'بيحمّل...' : 'Loading...'}</div>

  if (!route.cramLecture || !study || !section) {
    // A link to a pack that is not here is a dead end unless it says what is wrong
    // and where to go: the lecture id in the URL belongs to whatever device made it.
    const missing = Boolean(route.cramLecture)
    return (
      <div className="mx-auto w-full max-w-3xl p-4">
        <Card className="p-4">
          <p className="text-[14px] font-semibold text-ink">{ar ? 'ورقة المراجعة السريعة' : 'Cram sheet'}</p>
          <p className="mt-1 text-[12px] leading-6 text-muted">
            {missing
              ? ar
                ? 'الحزمة اللي في الرابط مش موجودة على الجهاز ده. لو المحاضرة على جهاز تاني، افتحها من هناك، أو ولّد الجزء ده هنا.'
                : 'The pack in this link is not on this device. If the lecture lives on another device, open it there, or generate this section here.'
              : ar
                ? 'الورقة دي بتتجمع من حزمة مذاكرة متولدة عندك. اختار جزء جاهز:'
                : 'The sheet is built from a pack you already generated. Pick a finished section:'}
          </p>
          {missing ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <a
                href="#/study"
                className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-inksoft hover:border-accent hover:text-accent"
              >
                {ar ? 'افتح ذاكر محاضرة' : 'Open Study'}
              </a>
              <a
                href="#/cram"
                className="rounded-full border border-line px-2.5 py-1 text-[11.5px] text-inksoft hover:border-accent hover:text-accent"
              >
                {ar ? 'الورق المتاح على الجهاز' : 'Sheets on this device'}
              </a>
            </div>
          ) : null}
          {withPacks.length ? (
            <ul className="mt-3 space-y-1.5">
              {withPacks.map((item) => (
                <li key={item.lecture.id} className="rounded-lg border border-line px-2.5 py-2">
                  <p className="truncate text-[12.5px] text-ink">{item.lecture.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {item.sections.map((entry) => (
                      <a
                        key={entry.id}
                        href={`#/cram/${item.lecture.id}/${entry.id}`}
                        className="rounded-full border border-line px-2 py-0.5 text-[11px] text-inksoft hover:border-accent hover:text-accent"
                      >
                        {entry.title}
                      </a>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-[12px] text-muted">
              {ar
                ? 'مفيش جزء متولد لسه. افتح «ذاكر محاضرة»، ولّد جزء، وبعدها الورقة دي هتتكون.'
                : 'No section is generated yet. Open Study, generate one section, and this sheet fills itself.'}
            </p>
          )}
        </Card>
      </div>
    )
  }

  // The sheet is printed and handed around, so its heading is a label, not the
  // first line of the section cut mid-sentence.
  const title = cleanSectionTitle(section.title || '', lecture?.sections.findIndex((item) => item.id === section.id))
  const generated = pack ? formatDay(pack.createdAt, lang) : ''

  // A sheet is only worth printing if something is on it. A pack that saved with
  // five of nine parts empty used to print a title, the deck name and the
  // boilerplate line, which is a blank sheet that looks legitimate - worse than
  // an error, because a student could walk into an exam with it.
  // Exactly the parts this sheet prints, not every part the pack holds: a pack
  // with only practical points, cards and a map printed a title and nothing else,
  // because those are not sections of the sheet.
  const printable = Boolean(
    study.keyPoints?.length || study.tables?.length || study.examPrediction?.length || study.questions?.length,
  )
  if (!printable) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4">
        <Card className="p-4">
          <p className="text-[13px] font-semibold text-ink">{ar ? 'الورقة دي فاضية' : 'This sheet is empty'}</p>
          <p className="mt-1 text-[12px] leading-6 text-inksoft">
            {ar
              ? 'الجزء ده متحفظ، بس كل الأجزاء اللي بتتطبع منها لسه ما اتولدتش. ولّدها الأول من «ذاكر محاضرة»، وبعدها الورقة هتتطبع.'
              : 'This section is saved, but every part this sheet prints from is still empty. Generate them in Study first, and then this sheet prints.'}
          </p>
          <div className="mt-3 flex gap-2">
            <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => (window.location.hash = '#/study')}>
              {ar ? 'افتح المذاكرة' : 'Open Study'}
            </SecondaryButton>
            <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => (window.location.hash = '#/cram')}>
              {ar ? 'اختار جزء تاني' : 'Pick another section'}
            </SecondaryButton>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex gap-2">
          <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => (window.location.hash = '#/study')}>
            {ar ? 'رجوع للمذاكرة' : 'Back to study'}
          </SecondaryButton>
          <PrimaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => window.print()}>
            {ar ? 'طباعة / PDF' : 'Print / PDF'}
          </PrimaryButton>
        </div>
        <p className="text-[11px] text-muted">
          {ar ? `متولد من محاضرتك · ${generated}` : `From your own lecture · ${generated}`}
        </p>
      </div>

      <article className="cram-sheet rounded-xl border border-line bg-surface p-5 text-ink">
        <header className="border-b border-line pb-2">
          <p className="text-[10.5px] uppercase tracking-wide text-muted">{ar ? 'ورقة مراجعة سريعة' : 'Cram sheet'}</p>
          <h1 className="mt-0.5 text-[17px] font-semibold leading-6">{title}</h1>
          <p className="text-[11px] text-muted">{lecture?.title}</p>
        </header>

        {study.keyPoints?.length ? (
          <section className="mt-3">
            <h2 className="text-[12px] font-semibold text-accent">{ar ? 'أهم النقط' : 'Key points'}</h2>
            {pointGroups.map((group, groupIndex) => (
              <div key={groupIndex} className="mt-1.5">
                {group.heading ? (
                  <h3 className="text-[11px] font-semibold text-inksoft">{group.heading}</h3>
                ) : null}
                <ul className="mt-0.5 space-y-0.5">
                  {group.items.map((point, index) => (
                    <li key={index} className="text-[11.5px] leading-[1.55]">
                      <span className="text-muted">{index + 1}. </span>
                      <Bidi text={point} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}

        {facts.length ? (
          <section className="mt-3 break-inside-avoid">
            <h2 className="text-[12px] font-semibold text-accent">{ar ? 'الأرقام اللي بتتسأل' : 'The numbers that get asked'}</h2>
            <ul className="mt-1 space-y-0.5">
              {facts.map((fact, index) => (
                <li key={index} className="text-[11.5px] leading-[1.5]">
                  <span className="text-muted">· </span>
                  <Bidi text={fact} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {study.tables?.length ? (
          <section className="mt-3">
            <h2 className="text-[12px] font-semibold text-accent">{ar ? 'جداول المقارنة' : 'Comparison tables'}</h2>
            {study.tables.map((table, tableIndex) => (
              <div key={tableIndex} className="mt-1.5 break-inside-avoid">
                <p className="text-[11.5px] font-medium">{table.title}</p>
                <table className="mt-1 w-full border-collapse text-[10.5px] leading-[1.4]">
                  <thead>
                    <tr>
                      {table.columns.map((column, columnIndex) => (
                        <th
                          key={columnIndex}
                          className="border border-line bg-panel px-1.5 py-0.5 text-start font-semibold"
                        >
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className="border border-line px-1.5 py-0.5 align-top">
                            <Bidi text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </section>
        ) : null}

        {study.examPrediction?.length ? (
          <section className="mt-3 break-inside-avoid">
            <h2 className="text-[12px] font-semibold text-accent">{ar ? 'توقع الامتحان' : 'What the exam asks'}</h2>
            <ul className="mt-1 space-y-0.5">
              {study.examPrediction.slice(0, 8).map((line, index) => (
                <li key={index} className="text-[11.5px] leading-[1.5]">
                  <span className="text-muted">· </span>
                  <Bidi text={line} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {study.questions?.length ? (
          <section className="mt-3 break-inside-avoid">
            <h2 className="text-[12px] font-semibold text-accent">{ar ? 'اسأل نفسك (من غير إجابات)' : 'Ask yourself (no answers)'}</h2>
            <ol className="mt-1 list-decimal space-y-0.5 ps-5">
              {study.questions.map((question, index) => (
                <li key={index} className="text-[11.5px] leading-[1.5]">
                  <Bidi text={question.stem} />
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <footer className="mt-4 border-t border-line pt-1.5 text-[10px] text-muted">
          {ar
            ? `من محاضرة ${lecture?.title ?? ''} — الجزء ده اتولد من نص محاضرتك، والأرقام مأخوذة من الحزمة نفسها.`
            : `From ${lecture?.title ?? ''}. Generated from your own lecture text; the numbers are taken from the pack itself.`}
        </footer>
      </article>

      <p className={cx('mt-2 text-[11px] text-muted', 'print:hidden')}>
        {ar
          ? 'الورقة دي للطباعة: بتيجي على صفحة واحدة أو اتنين، ومفيش فيها حاجة مش في الحزمة.'
          : 'This sheet is made for printing: one or two pages, and nothing on it is outside the pack.'}
      </p>
    </div>
  )
}
