import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import regionsData from '../data/regions.json'
import quizzesData from '../data/quiz.json'
import contentMeta from '../data/meta.json'
import keyFactsData from '../data/keyfacts.json'
import type { ContentBlock, Lang, RegionRecord, RegionTab } from '../types'
import { REGION_TABS } from '../lib/router'
import type { Route, View } from '../lib/router'
import type { StringKey } from '../i18n/strings'
import { regionSearchUrl, regionSources } from '../lib/sources'
import { buildStudyGuide, studyGuideToMarkdown } from '../lib/study-guide'
import { usePanel } from '../lib/panel'
import { sanitizeText } from '../lib/sanitize'
import { triggerDownload } from '../lib/download'
import { CitationChip } from './CitationChip'
import { RegionGlyph } from './LeftRail'
import {
  Badge,
  Card,
  CloseIcon,
  DownloadIcon,
  EmptyState,
  InfoIcon,
  LockIcon,
  SecondaryButton,
  cx,
} from './ui'

const regions = regionsData as RegionRecord[]

const tabKeys: Record<RegionTab, StringKey> = {
  anatomy: 'tabAnatomy',
  physio: 'tabPhysio',
  tests: 'tabTests',
  imaging: 'tabImaging',
  pathology: 'tabPathology',
  rehab: 'tabRehab',
}

interface Props {
  route: Route
  onNavigate: (next: { view: View } & Partial<Route>) => void
}

export function RegionView({ route, onNavigate }: Props) {
  const { t, lang, L } = useLang()
  const { setPageSources, openSources } = usePanel()
  const [flagsOpen, setFlagsOpen] = useState(true)
  const [depth, setDepth] = useState<'quick' | 'deep'>('deep')
  const [titleGone, setTitleGone] = useState(false)
  const titleRef = useRef<HTMLDivElement | null>(null)
  // The bar carries the depth toggle, so it should appear exactly when the real
  // toggle has left the screen - not when the title has.
  const depthRef = useRef<HTMLDivElement | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const downloadRef = useRef<HTMLAnchorElement | null>(null)

  const region = regions.find((item) => item.id === route.region) ?? regions[0]
  const allBlocks = region.tabs[route.tab] ?? []
  // Quick mode is a real switch, not a label: it shows the two lead sections of the
  // tab and shortens each one, so a five-minute pass is possible before an exam.
  const blocks = depth === 'quick' ? allBlocks.slice(0, 2) : allBlocks
  const hasAnyContent = Object.values(region.tabs).some((value) => (value?.length ?? 0) > 0)

  useEffect(() => {
    const node = depthRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) setTitleGone(!entry.isIntersecting)
      },
      { rootMargin: '-56px 0px 0px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const sources = useMemo(() => regionSources(region, lang), [region, lang])

  useEffect(() => {
    setPageSources(sources)
  }, [sources, setPageSources])

  const guide = useMemo(() => buildStudyGuide(region, lang), [region, lang])
  const guideMarkdown = useMemo(() => studyGuideToMarkdown(region, lang), [region, lang])

  const copyGuide = async () => {
    try {
      await navigator.clipboard.writeText(guideMarkdown)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const downloadGuide = () => {
    triggerDownload(downloadRef.current, `${region.id}-study-guide-${lang}.md`, guideMarkdown, 'text/markdown;charset=utf-8')
  }

  return (
    <div className="mx-auto w-full max-w-[1080px] px-4 py-5 sm:px-6">
      <a ref={downloadRef} className="hidden" aria-hidden="true" tabIndex={-1} />
      {titleGone ? (
        <div className="sticky top-0 z-20 -mx-4 mb-2 flex h-14 items-center gap-3 border-b border-line bg-surface px-4 shadow-[0_1px_0_rgba(0,0,0,0.04)] sm:-mx-6 sm:px-6">
          <span className="text-[16px] font-semibold text-ink">{L(region.name)}</span>
          <div className="ms-auto flex items-center gap-1 rounded-lg border border-line p-0.5 text-[12px]">
            {(['quick', 'deep'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDepth(mode)}
                // bg-ink is near-white in the dark theme, so text-white on it was a
                // white label on a white pill - the brightest thing on the page and
                // unreadable. The selected pill now uses the accent pair the rest of
                // the site uses for a selected control.
                className={
                  depth === mode
                    ? 'rounded-md bg-accentsoft px-2 py-1 font-semibold text-accent'
                    : 'rounded-md px-2 py-1 text-muted hover:text-ink'
                }
              >
                {t(mode === 'quick' ? 'depthQuick' : 'depthDeep')}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ ...route, view: 'anatomy3d' })}
            className="rounded-lg border border-line px-2 py-1 text-[12px] text-inksoft"
          >
            3D
          </button>
        </div>
      ) : null}
      <div ref={titleRef} className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* The region's mark used to sit in a button's box with no label, no role
              and no action: it looked like a control and did nothing when pressed,
              which is worse than either being one or being plainly decoration. It
              is a real search now, named for a screen reader and for a long press. */}
          <button
            type="button"
            onClick={() => onNavigate({ view: 'search', q: L(region.name), chip: 'all' })}
            aria-label={`${t('searchRegion')}: ${L(region.name)}`}
            title={`${t('searchRegion')}: ${L(region.name)}`}
            className="grid h-11 w-11 place-items-center rounded-2xl border border-line bg-surface text-accent transition hover:border-accent/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RegionGlyph region={region.id} className="h-6 w-6" />
          </button>
          <div>
            <p className="mb-1 text-[13px] text-muted">
              {t('appName')} / {t('tabAnatomy')} / <span className="text-inksoft">{L(region.name)}</span>
            </p>
            <h1 className="text-[32px] font-semibold leading-tight tracking-tight text-ink sm:text-[44px]">
              <LockedText text={sanitizeText(L(region.name))} />
            </h1>
            <p className="text-[12.5px] text-muted">
              {region.placeholder ? `${t('placeholderBadge')} · ` : ''}
              {t('sections')}: {blocks.length} · {sources.length} {t('sources').toLowerCase()}
              {' · '}
              {/* The evidence search sits beside the reference count and is labelled
                  as a search. It is not numbered with the references, because a
                  query is not a paper. */}
              <a
                href={regionSearchUrl(region)}
                target="_blank"
                rel="noreferrer"
                title={t('searchPubMedNote')}
                className="text-accent underline decoration-dotted"
              >
                {t('searchPubMed')}
              </a>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {region.placeholder ? (
            <Badge tone="warn">
              <InfoIcon className="h-3.5 w-3.5" />
              {t('placeholderBadge')}
            </Badge>
          ) : null}
        </div>
      </div>

      {region.placeholder ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl2 border border-warn/40 bg-warnsoft px-3.5 py-2.5">
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-warn">{t('placeholderBannerTitle')}</p>
            <p className="mt-0.5 text-[11.5px] leading-5 text-warn">{t('placeholderBannerBody')}</p>
          </div>
        </div>
      ) : null}

      <div ref={depthRef} className="mt-4 flex flex-col gap-2 sm:flex-row">
        {(['quick', 'deep'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setDepth(mode)}
            className={
              'h-[72px] flex-1 rounded-xl2 border px-4 text-start transition-colors ' +
              // The same mistake as the toggle above, one layer down: bg-ink is
              // near-white in the dark theme, so the selected card was a white
              // panel with white text - the "skeleton that never resolved" he saw
              // on every region page.
              (depth === mode
                ? 'border-accent bg-accentsoft'
                : 'border-line bg-bg hover:border-ink/40')
            }
          >
            <span className={'block text-[16px] font-medium ' + (depth === mode ? 'text-accent' : 'text-ink')}>
              {t(mode === 'quick' ? 'depthQuick' : 'depthDeep')}
            </span>
            <span className={'block text-[13px] ' + (depth === mode ? 'text-inksoft' : 'text-muted')}>
              {t(mode === 'quick' ? 'depthQuickNote' : 'depthDeepNote')}
            </span>
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onNavigate({ ...route, view: 'anatomy3d' })}
        className="mt-2 flex h-14 w-full items-center justify-between rounded-xl2 bg-[#0a0b0d] px-4 text-white"
      >
        <span className="text-[14px]">
          3D · {L(region.name)}
        </span>
        <span className="text-[13px] text-white/70">{t('openStage')}</span>
      </button>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[12.5px]">
        <button type="button" onClick={() => setGuideOpen(true)} className="text-accent underline-offset-4 hover:underline">
          {t('studyGuide')}
        </button>
        <span className="text-line">·</span>
        <button type="button" onClick={() => openSources()} className="text-accent underline-offset-4 hover:underline">
          {t('viewSources')}
        </button>
        {region.sourced ? <span className="text-muted">· {t('sourcedReference')}</span> : null}
      </div>

      <KeyFacts region={region} lang={lang} route={route} onNavigate={onNavigate} />

      {region.redFlags.length ? (
        <div className="mt-3 rounded-xl2 border border-bad/40 bg-badsoft">
          <button
            type="button"
            onClick={() => setFlagsOpen((current) => !current)}
            className="flex w-full items-center gap-2 px-3.5 py-2.5 text-start"
            aria-expanded={flagsOpen}
          >
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-bad text-[13px] font-bold text-surface">!</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-semibold text-bad">{t('redFlagsTitle')}</span>
              <span className="block text-[10.5px] text-bad/80">{t('redFlagsNote')}</span>
            </span>
            <span className="shrink-0 text-[11px] font-semibold text-bad">
              {flagsOpen ? t('redFlagsHide') : t('redFlagsShow')}
            </span>
          </button>
          {flagsOpen ? (
            <ul className="grid gap-1 border-t border-bad/25 px-3.5 py-2.5 sm:grid-cols-2">
              {region.redFlags.map((flag, index) => (
                <li key={index} className="flex gap-1.5 text-[11.5px] leading-5 text-bad">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-bad" />
                  <span>
                    <LockedText text={sanitizeText(L(flag))} />
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* The strip scrolls, and at 820 the last tab sat half under the edge with
          nothing to say there was more. A fade on the end says it. */}
      <div className="relative mt-4">
        <div className="pointer-events-none absolute inset-y-0 end-0 z-10 w-8 bg-gradient-to-s from-surface to-transparent" />
        <div className="flex gap-1.5 overflow-x-auto border-b border-line no-scrollbar">
        {REGION_TABS.map((tab) => {
          const active = route.tab === tab
          const count = region.tabs[tab]?.length ?? 0
          return (
            <button
              key={tab}
              type="button"
              onClick={() => onNavigate({ view: 'region', tab })}
              className={cx(
                'flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-medium transition-colors',
                active ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink',
              )}
            >
              {t(tabKeys[tab])}
              {count > 0 ? <span className="rounded-full bg-bg px-1.5 text-[10px] text-muted">{count}</span> : null}
            </button>
          )
        })}
        </div>
      </div>

      {route.tab === 'tests' && region.testTable?.length ? (
        <div className="mt-4 overflow-hidden rounded-xl2 border border-line bg-surface card-shadow">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
            <h3 className="text-[14px] font-semibold text-ink">{t('testTableTitle')}</h3>
            <div className="flex items-center gap-2">
              <span className="text-[10.5px] text-muted">{t('testTableCaption')}</span>
            </div>
          </div>
          <div className="overflow-x-auto scroll-area">
            <table className="w-full min-w-[430px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-panel text-start text-[10.5px] uppercase tracking-wide text-muted">
                  <th className="px-2.5 py-2 text-start font-semibold">{t('colTest')}</th>
                  <th className="px-2 py-2 text-end font-semibold">{t('colSensitivity')}</th>
                  <th className="px-2 py-2 text-end font-semibold">{t('colSpecificity')}</th>
                  <th className="px-2 py-2 text-end font-semibold">{t('colLRPos')}</th>
                  <th className="px-2 py-2 text-end font-semibold">{t('colLRNeg')}</th>
                  <th className="px-2.5 py-2 text-start font-semibold">{t('colNote')}</th>
                </tr>
              </thead>
              <tbody>
                {region.testTable.map((row) => (
                  <tr key={row.test} className="border-t border-line">
                    <td className="whitespace-nowrap px-2.5 py-2 font-medium text-ink">
                      <bdi dir="ltr">{row.test}</bdi>
                    </td>
                    <td className="px-2 py-2 text-end tabular-nums text-inksoft">
                      <bdi dir="ltr">{row.sensitivity}</bdi>
                    </td>
                    <td className="px-2 py-2 text-end tabular-nums text-inksoft">
                      <bdi dir="ltr">{row.specificity}</bdi>
                    </td>
                    <td className="px-2 py-2 text-end tabular-nums text-inksoft">
                      <bdi dir="ltr">{row.lrPos}</bdi>
                    </td>
                    <td className="px-2 py-2 text-end tabular-nums text-inksoft">
                      <bdi dir="ltr">{row.lrNeg}</bdi>
                    </td>
                    <td className="px-2.5 py-2 text-inksoft">
                      <LockedText text={sanitizeText(L(row.note))} />
                      {row.sourceId ? <CitationChip sources={sources} sourceId={row.sourceId} /> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-3.5 py-2 text-[10.5px] leading-4 text-muted">{t('testTableNote')}</p>
        </div>
      ) : null}

      <div className="mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_188px] lg:gap-5">
        <div className="min-w-0">
        {!hasAnyContent ? (
          <EmptyState
            title={t('emptyRegionTitle')}
            body={t('emptyRegionBody')}
            icon={<RegionGlyph region={region.id} className="h-8 w-8" />}
          />
        ) : blocks.length === 0 ? (
          <EmptyState title={t('emptyTabTitle')} body={t('emptyRegionBody')} />
        ) : (
          <div className="grid gap-3.5 xl:grid-cols-2">
            {blocks.map((block, index) => (
              <Card key={`${block.heading.en}-${index}`} id={`block-${index}`} className="fade-up scroll-mt-28 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[15px] font-semibold leading-6 text-ink">
                    <LockedText text={sanitizeText(L(block.heading))} />
                    {block.sourceId ? <CitationChip sources={sources} sourceId={block.sourceId} /> : null}
                  </h3>
                </div>
                <p className="mt-2 text-[13px] leading-7 text-inksoft">
                  <LockedText text={sanitizeText(L(block.body))} />
                </p>
                {block.sources?.length ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                    {block.sources.map((source) => (
                      <a
                        key={source.url}
                        href={source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full border border-line px-2 py-0.5 text-accent underline decoration-dotted"
                        title={`${source.title} · ${source.licence}`}
                      >
                        <bdi dir="ltr">
                          {sanitizeText(source.journal || source.title)}
                          {source.year ? ` ${sanitizeText(source.year)}` : ''} · {sanitizeText(source.licence)}
                        </bdi>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-muted">{t('ourOwnSummary')}</p>
                )}
                {block.tags?.length ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {block.tags.map((tag) => (
                      <span key={tag} className="rounded-full border border-line bg-bg px-2 py-0.5 text-[11px] font-medium text-muted">
                        <bdi dir="ltr">{sanitizeText(tag)}</bdi>
                      </span>
                    ))}
                  </div>
                ) : null}
              </Card>
            ))}
          </div>
        )}
        </div>
        {blocks.length > 1 ? <SectionRail blocks={blocks} lang={lang} /> : null}
      </div>

      {guideOpen ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 p-3 sm:p-6"
          onClick={() => setGuideOpen(false)}
          role="presentation"
        >
          <div
            className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={t('studyGuide')}
          >
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h2 className="text-[15px] font-semibold text-ink">{t('studyGuide')}</h2>
                <p className="text-[11px] text-muted">{t('studyGuideHint')}</p>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label={t('closePanel')}
                className="tap grid place-items-center rounded-full text-muted hover:text-ink"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto scroll-area px-4 py-3">
              {guide.length === 0 ? (
                <p className="text-[12.5px] text-muted">{t('emptyRegionBody')}</p>
              ) : (
                <div className="space-y-3">
                  {guide.map((section) => (
                    <div key={section.title}>
                      <h3 className="text-[12.5px] font-semibold text-accent">{section.title}</h3>
                      <ul className="mt-1 space-y-1">
                        {section.points.map((point, index) => (
                          <li key={index} className="text-[12px] leading-6 text-inksoft">
                            <LockedText text={sanitizeText(point)} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-2.5">
              <SecondaryButton onClick={() => void copyGuide()}>
                {copied ? t('copied') : t('copy')}
              </SecondaryButton>
              <SecondaryButton onClick={downloadGuide}>
                <DownloadIcon className="h-3.5 w-3.5" />
                {t('download')}
              </SecondaryButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** The first thing on the page: what this region is, in one table. */
function KeyFacts({ region, lang, route, onNavigate }: { region: RegionRecord; lang: Lang; route: Route; onNavigate: (route: Route) => void }) {
  const { t } = useLang()
  const facts = useMemo(() => {
    // Written by hand in src/data/keyfacts.json: a table row is read in five
    // seconds and must not inherit the register of a paragraph.
    const written = (keyFactsData as Record<string, Record<string, { en: string; ar: string }>>)[region.id]
    const value = (key: string) => written?.[key]?.[lang] ?? ''
    const quiz = quizzesData.quizzes.find((item) => item.id === `${region.id}-basics`)
    const rows: Array<{ label: string; value: string }> = [
      { label: t('keyFactsStructures'), value: value('structures') },
      { label: t('keyFactsTests'), value: value('tests') },
      { label: t('keyFactsRehab'), value: value('rehab') },
    ]
    return { rows: rows.filter((row) => row.value), quiz }
  }, [region, lang, t])

  return (
    <Card className="mt-3 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-[12.5px] font-semibold text-ink">{t('keyFactsTitle')}</p>
        {facts.quiz ? (
          <button
            type="button"
            onClick={() => onNavigate({ ...route, view: 'quiz' })}
            className="rounded-full border border-accent bg-accentsoft px-2.5 py-1 text-[11.5px] font-medium text-accent"
          >
            {t('keyFactsQuiz')} · {facts.quiz.questions.length}
          </button>
        ) : null}
      </div>
      <dl className="mt-2 divide-y divide-line">
        {facts.rows.map((row) => (
          <div key={row.label} className="flex gap-3 py-1.5">
            <dt className="w-[104px] shrink-0 text-[11px] text-muted">{row.label}</dt>
            <dd className="min-w-0 flex-1 text-[11.5px] leading-5 text-inksoft">
              <LockedText text={sanitizeText(row.value)} />
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

/** A sticky list of this tab's sections, so a long page stays navigable. */
function SectionRail({ blocks, lang }: { blocks: ContentBlock[]; lang: Lang }) {
  const { t } = useLang()
  const [active, setActive] = useState(0)

  useEffect(() => {
    const nodes = blocks
      .map((_, index) => document.getElementById(`block-${index}`))
      .filter((node): node is HTMLElement => Boolean(node))
    if (!nodes.length || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (!visible) return
        const index = Number(visible.target.id.replace('block-', ''))
        if (Number.isFinite(index)) setActive(index)
      },
      { rootMargin: '-96px 0px -60% 0px', threshold: 0 },
    )
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [blocks])

  const jump = (index: number) => {
    document.getElementById(`block-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <nav className="hidden lg:block" aria-label="sections">
      <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto pe-1">
        <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('railTitle')}</p>
        <ol className="space-y-0.5 border-s border-line ps-2.5">
          {blocks.map((block, index) => (
            <li key={`${block.heading.en}-${index}`}>
              <button
                type="button"
                onClick={() => jump(index)}
                className={
                  'block w-full rounded px-1.5 py-1 text-start text-[11px] leading-4 transition-colors ' +
                  (active === index ? 'bg-accentsoft font-semibold text-accent' : 'text-muted hover:text-ink')
                }
              >
                <span className="line-clamp-2">{sanitizeText(block.heading[lang])}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  )
}
