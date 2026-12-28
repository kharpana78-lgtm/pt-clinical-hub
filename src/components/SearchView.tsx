import { useEffect, useMemo, useState } from 'react'
import { formatWhen } from '../lib/when'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import type { SearchResult, SourceItem, SummaryMode } from '../types'
import type { Chip, Route, View } from '../lib/router'
import { CHIPS } from '../lib/router'
import { searchLiterature, type SearchResponse } from '../lib/search-client'
import { summarize } from '../lib/summarize'
import { useOnline } from '../lib/online'
import { usePanel } from '../lib/panel'
import { safeUrl, sanitizeText } from '../lib/sanitize'
import booksData from '../data/books.json'
import structuresData from '../data/structures.json'
import { requestIsolate } from './Anatomy3D'
import modelsData from '../data/models.json'
import casesData from '../data/cases.json'
import {
  cacheSearch,
  createFolder,
  listFolders,
  listSaved,
  readCachedSearch,
  readLastCachedSearch,
  saveItem,
  type CachedSearch,
  type Folder,
  type SavedItem,
} from '../lib/storage'
import type { StringKey } from '../i18n/strings'
import { CitationChip } from './CitationChip'
import {
  Badge,
  BookIcon,
  Card,
  CaseIcon,
  ChipButton,
  CubeIcon,
  EmptyState,
  FolderIcon,
  PrimaryButton,
  SecondaryButton,
  SectionHeading,
  cx,
} from './ui'

interface BookRecord {
  id: string
  title: { en: string; ar: string }
  authors: string
  year: string
  region: string
  summary: { en: string; ar: string }
}
interface ModelRecord {
  id: string
  title: { en: string; ar: string }
  region: string
  note: { en: string; ar: string }
}
interface CaseRecord {
  id: string
  title: { en: string; ar: string }
  summary: { en: string; ar: string }
}

const books = booksData as BookRecord[]
const models = modelsData as ModelRecord[]
const cases = casesData.cases as CaseRecord[]

const chipKeys: Record<Chip, StringKey> = {
  all: 'chipAll',
  research: 'chipResearch',
  books: 'chipBooks',
  '3d': 'chip3d',
  cases: 'chipCases',
  library: 'chipLibrary',
}

const summaryModes: SummaryMode[] = ['quick', 'pico', 'appraisal', 'detailed']

const modeKeys: Record<SummaryMode, StringKey> = {
  quick: 'modeQuick',
  pico: 'modePico',
  appraisal: 'modeAppraisal',
  detailed: 'modeDetailed',
}

const summaryLabelKeys: Record<SummaryMode, StringKey[]> = {
  quick: ['labelPoint'],
  pico: ['labelPopulation', 'labelIntervention', 'labelComparator', 'labelOutcome'],
  appraisal: ['labelDesign', 'labelSample', 'labelBlinding', 'labelStatistics', 'labelLimitations'],
  detailed: ['labelParagraph'],
}

interface Props {
  route: Route
  onNavigate: (next: { view: View } & Partial<Route>) => void
}

export function SearchView({ route, onNavigate }: Props) {
  const { t, L, lang } = useLang()
  const online = useOnline()
  const { setPageSources } = usePanel()
  const [query, setQuery] = useState(route.q)
  const [chip, setChip] = useState<Chip>(route.chip)
  // The chip lives in the address, so a reload and a shared link land on the same
  // filter instead of quietly dropping back to "all".
  useEffect(() => {
    setChip(route.chip)
  }, [route.chip])
  const [response, setResponse] = useState<SearchResponse | null>(null)
  const [cached, setCached] = useState<CachedSearch | null>(null)
  const [loading, setLoading] = useState(false)
  const [modes, setModes] = useState<Record<string, SummaryMode>>({})
  const [folders, setFolders] = useState<Folder[]>([])
  const [libraryItems, setLibraryItems] = useState<SavedItem[]>([])
  const [saveFor, setSaveFor] = useState<string | null>(null)

  const refreshLibrary = async () => {
    const [nextFolders, nextItems] = await Promise.all([listFolders(), listSaved()])
    setFolders(nextFolders)
    setLibraryItems(nextItems)
  }

  useEffect(() => {
    void refreshLibrary()
  }, [])

  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) {
      setResponse(null)
      setCached(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    // The literature index is English. Sending it an Arabic phrase returns
    // unrelated papers, so an Arabic query searches the site's own content and
    // leaves the paper list empty rather than showing a wrong match.
    const latinQuery = /[A-Za-z]/.test(trimmed)
    if (!latinQuery) {
      setResponse({ status: "ok", query: trimmed, results: [], sources: [] } as unknown as SearchResponse)
      setCached(null)
      setLoading(false)
      return
    }
    const timer = window.setTimeout(() => {
      searchLiterature(trimmed, { online })
        .then(async (result) => {
          if (cancelled) return
          setResponse(result)
          setLoading(false)
          if (result.status === 'ok' || result.status === 'partial') {
            if (result.results.length) await cacheSearch(trimmed, result.results)
            setCached(null)
          } else if (result.status === 'demo' && result.reason !== 'empty-query') {
            const hit = (await readCachedSearch(trimmed)) ?? (await readLastCachedSearch())
            if (!cancelled) setCached(hit)
          }
        })
        .catch(() => {
          if (!cancelled) setLoading(false)
        })
    }, 420)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query, online])

  const matches = (haystack: string) => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!terms.length) return true
    const target = haystack.toLowerCase()
    return terms.every((term) => target.includes(term))
  }

  const showArticles = chip === 'all' || chip === 'research'
  const usingCache = response?.status === 'demo' && cached !== null && cached.results.length > 0
  const noLiveMatches =
    (response?.status === 'ok' || response?.status === 'partial') && response.results.length === 0
  // No stand-in rows. A query that finds nothing shows nothing, because a made-up
  // citation on a clinical site is worse than an empty result.
  const articles: SearchResult[] = useMemo(() => {
    if (usingCache && cached) return cached.results
    return response?.results ?? []
  }, [usingCache, cached, response])

  const sources = useMemo<SourceItem[]>(
    () =>
      showArticles
        ? articles.map((result) => ({
            id: result.id,
            title: sanitizeText(result.title),
            publisher: result.source,
            year: result.year,
            url: result.url,
            note: result.journal,
            kind: result.isDemo ? 'sample record' : 'article',
          }))
        : [],
    [articles, showArticles],
  )

  useEffect(() => {
    setPageSources(sources)
  }, [sources, setPageSources])

  const savedTitles = useMemo(() => new Set(libraryItems.map((item) => item.title)), [libraryItems])

  const bookHits = books.filter((book) => matches(`${book.title.en} ${book.title.ar} ${book.summary.en} ${book.summary.ar}`))
  const modelHits = models.filter((model) => matches(`${model.title.en} ${model.title.ar} ${model.note.en} ${model.note.ar}`))
  const caseHits = cases.filter((item) => matches(`${item.title.en} ${item.title.ar} ${item.summary.en} ${item.summary.ar}`))
  const libraryHits = libraryItems.filter((item) => matches(item.title))
  // The site's own anatomy is the first thing a student should find here: the
  // landing box searches everything, and a structure result can be isolated.
  const structureHits = useMemo(() => {
    const rows = structuresData as Array<{ id: string; en: string; ar: string; la: string; layer: string; region: string }>
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!terms.length) return []
    // The atlas indexes a sided structure as separate records, so one muscle
    // arrived as three identical rows. One row per structure, named with the
    // Latin term when the English one is missing.
    const seen = new Set<string>()
    const hits: typeof rows = []
    for (const row of rows) {
      const name = (row.en || row.la || '').trim()
      if (!name) continue
      const target = `${row.en} ${row.ar} ${row.la}`.toLowerCase()
      if (!terms.every((term) => target.includes(term))) continue
      const key = name.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      hits.push(row)
      if (hits.length >= 12) break
    }
    return hits
  }, [query])

  const saveTo = async (folderId: string, result: SearchResult) => {
    await saveItem({
      folderId,
      title: sanitizeText(result.title),
      source: result.source,
      year: result.year,
      url: safeUrl(result.url),
      kind: 'article',
    })
    setSaveFor(null)
    await refreshLibrary()
  }

  const statusBadge = () => {
    if (!response) return null
    if (noLiveMatches) {
      return (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-warn/40 bg-warnsoft px-3 py-2">
          <Badge tone="warn">{t('demoBadge')}</Badge>
          <p className="text-[11.5px] leading-5 text-warn">{t('noLiveMatches')}</p>
        </div>
      )
    }
    if (response.status === 'demo') {
      if (response.reason === 'empty-query') return null
      if (usingCache) {
        return (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2">
            <Badge tone="accent">{t('cachedResults')}</Badge>
            <p className="text-[11.5px] text-muted">
              {t('offlineBadge')} · {t('cachedAt')} {formatWhen(cached!.savedAt, lang)}
            </p>
          </div>
        )
      }
      return (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-warn/40 bg-warnsoft px-3 py-2">
          <Badge tone="warn">{t('demoBadge')}</Badge>
          <p className="text-[11.5px] leading-5 text-warn">
            {response.reason === 'offline' ? `${t('offlineBadge')}. ` : ''}
            {t('demoNotice')}
          </p>
        </div>
      )
    }
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="ok">{t('liveNotice')}</Badge>
        {response.sources.map((source) => (
          <span key={source} className="text-[11px] text-muted">
            {source === 'europepmc' ? 'Europe PMC' : 'PubMed'}
          </span>
        ))}
        {response.status === 'partial' ? (
          <span className="text-[11px] text-warn">
            {response.failed.map((source) => (source === 'europepmc' ? 'Europe PMC' : 'PubMed')).join(', ')}: {t('offline')}
          </span>
        ) : null}
        {chip === 'research' ? <span className="text-[11px] text-muted">{t('pedroNotice')}</span> : null}
      </div>
    )
  }

  const localSection = (
    title: string,
    icon: React.ReactNode,
    hits: Array<{ id: string; title: string; meta: string; body: string; onOpen: () => void; action: string }>,
  ) => {
    if (!hits.length) {
      // A chip that was chosen explicitly gets an answer, not a blank column.
      if (chip === 'all') return null
      return (
        <section className="mt-5">
          <div className="mb-2 flex items-center gap-2">
            <span className="text-muted">{icon}</span>
            <h3 className="text-[13.5px] font-semibold text-ink">{title}</h3>
          </div>
          <Card className="p-3.5">
            <p className="text-[12.5px] text-inksoft">
              {t('searchSectionEmpty')}
            </p>
          </Card>
        </section>
      )
    }
    return (
      <section className="mt-5">
        <div className="mb-2 flex items-center gap-2">
          <span className="text-muted">{icon}</span>
          <h3 className="text-[13.5px] font-semibold text-ink">{title}</h3>
          <span className="text-[11px] text-muted">
            {hits.length} {t('items')}
          </span>
        </div>
        <div className="grid gap-2.5 md:grid-cols-2">
          {hits.map((hit) => (
            <Card key={hit.id} className="flex flex-col justify-between p-3.5">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold leading-6 text-ink">
                  <LockedText text={sanitizeText(hit.title)} />
                </p>
                <p className="mt-0.5 text-[11px] text-muted">{hit.meta}</p>
                {hit.body ? (
                  <p className="mt-1.5 text-[12px] leading-6 text-inksoft">
                    <LockedText text={sanitizeText(hit.body)} />
                  </p>
                ) : null}
              </div>
              <div className="mt-2.5">
                <SecondaryButton onClick={hit.onOpen}>{hit.action}</SecondaryButton>
              </div>
            </Card>
          ))}
        </div>
      </section>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1080px] px-4 py-5 sm:px-6">
      <SectionHeading title={t('searchTitle')} subtitle={t('searchSubtitle')} />

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault()
          onNavigate({ view: 'search', q: query.trim(), chip })
        }}
      >
        <div className="relative min-w-0 flex-1">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.7}
            strokeLinecap="round"
            className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-muted"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('demoSearchPrompt')}
            aria-label={t('searchTitle')}
            className="h-11 w-full rounded-xl border border-line bg-surface ps-9 pe-3 text-[14px] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
        <PrimaryButton type="submit" className="sm:w-auto">
          {t('searchButton')}
        </PrimaryButton>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {CHIPS.map((item) => (
          <ChipButton
            key={item}
            active={chip === item}
            onClick={() => {
              setChip(item)
              onNavigate({ view: 'search', q: query.trim(), chip: item })
            }}
          >
            {t(chipKeys[item])}
          </ChipButton>
        ))}
      </div>

      <div className="mt-3 flex min-h-[26px] flex-wrap items-center gap-2">
        {loading ? <span className="text-[12px] text-muted">{t('searching')}</span> : statusBadge()}
      </div>

      {chip === '3d' || chip === 'all'
        ? localSection(
            t('threeDNav'),
            <CubeIcon className="h-4 w-4" />,
            structureHits.map((row) => ({
              id: row.id,
              title: lang === 'ar' && row.ar ? row.ar : row.en || row.la,
              // Latin and English are the same string for many records, and the
              // row used to print it twice.
              meta: (() => {
                const title = lang === 'ar' && row.ar ? row.ar : row.en || row.la
                const line = lang === 'ar' ? [row.en, row.la].filter(Boolean).join(' · ') : row.la || row.en || ''
                return line === title ? '' : line
              })(),
              body: '',
              action: t('threeDIsolate'),
              onOpen: () => {
                requestIsolate(row.id)
                onNavigate({ view: 'anatomy3d', region: row.region as Route['region'] })
              },
            })),
          )
        : null}

      {showArticles && articles.length > 0 ? (
        <div className="mt-3 space-y-3">
          {articles.map((result) => {
            const mode = modes[result.id]
            const summary = mode ? summarize(result.abstract, mode) : null
            const isSaved = savedTitles.has(result.title)
            const url = safeUrl(result.url)
            return (
              <Card key={result.id} className="fade-up p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{result.source}</Badge>
                  {result.year ? <span className="text-[11px] text-muted">{result.year}</span> : null}
                  {result.isDemo ? <Badge tone="warn">{t('demoBadge')}</Badge> : null}
                  {result.journal ? (
                    <span className="truncate text-[11px] text-muted">
                      <LockedText text={sanitizeText(result.journal)} />
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-2 text-[15px] font-semibold leading-6 text-ink">
                  <LockedText text={sanitizeText(result.title)} />
                  <CitationChip sources={sources} sourceId={result.id} />
                </h3>
                {result.authors ? (
                  <p className="mt-0.5 text-[11px] text-muted">
                    <LockedText text={sanitizeText(result.authors)} />
                  </p>
                ) : null}
                {result.abstract ? (
                  <p className={cx('mt-2 text-[12.5px] leading-6 text-inksoft', mode ? '' : 'line-clamp-3')}>
                    <LockedText text={sanitizeText(result.abstract)} />
                  </p>
                ) : (
                  <p className="mt-2 text-[12px] text-muted">{t('noAbstract')}</p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">{t('summaryMode')}</span>
                  {summaryModes.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setModes((current) => ({ ...current, [result.id]: current[result.id] === item ? 'quick' : item }))
                      }
                      className={cx(
                        'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                        mode === item
                          ? 'border-accent bg-accentsoft text-accent'
                          : 'border-line bg-surface text-inksoft hover:border-accent',
                      )}
                    >
                      {t(modeKeys[item])}
                    </button>
                  ))}
                  <div className="ms-auto flex items-center gap-1.5">
                    <div className="relative">
                      <SecondaryButton onClick={() => setSaveFor(saveFor === result.id ? null : result.id)}>
                        {isSaved ? t('saved') : t('saveToLibrary')}
                      </SecondaryButton>
                      {saveFor === result.id ? (
                        <div className="absolute end-0 top-full z-20 mt-1 w-52 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                            {t('saveToFolder')}
                          </p>
                          {folders.map((folder) => (
                            <button
                              key={folder.id}
                              type="button"
                              onClick={() => void saveTo(folder.id, result)}
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12px] text-inksoft hover:bg-bg hover:text-ink"
                            >
                              <FolderIcon className="h-3.5 w-3.5 text-muted" />
                              <span className="truncate">{folder.name}</span>
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={async () => {
                              const folder = await createFolder(`${t('newFolder')} ${folders.length + 1}`)
                              await saveTo(folder.id, result)
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12px] text-accent hover:bg-accentsoft"
                          >
                            + {t('newFolder')}
                          </button>
                        </div>
                      ) : null}
                    </div>
                    {url ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="tap inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-[12px] font-medium text-inksoft hover:border-accent hover:text-accent"
                      >
                        {t('openSource')}
                      </a>
                    ) : null}
                  </div>
                </div>

                {summary && mode ? (
                  <div className="mt-3 rounded-xl border border-line bg-panel p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-accent">{t(modeKeys[mode])}</p>
                      <p className="text-[10px] text-muted">{t('summaryNote')}</p>
                    </div>
                    <dl className="mt-2 space-y-1.5">
                      {summary.lines.map((line, index) => {
                        const labelKey = summaryLabelKeys[mode][Math.min(index, summaryLabelKeys[mode].length - 1)]
                        const needsIndex = labelKey === 'labelPoint' || labelKey === 'labelParagraph'
                        return (
                          <div key={index} className="text-[12px] leading-6 text-inksoft">
                            <dt className="inline font-semibold text-ink">
                              {t(labelKey)}
                              {needsIndex ? ` ${index + 1}` : ''}:{' '}
                            </dt>
                            <dd className="inline">
                              <LockedText text={sanitizeText(line)} />
                              <CitationChip sources={sources} sourceId={result.id} />
                            </dd>
                          </div>
                        )
                      })}
                    </dl>
                  </div>
                ) : null}
              </Card>
            )
          })}
        </div>
      ) : null}

      {chip === 'books' || chip === 'all'
        ? localSection(
            t('booksTitle'),
            <BookIcon className="h-4 w-4" />,
            bookHits.map((book) => ({
              id: book.id,
              title: L(book.title),
              meta: `${book.authors} · ${book.year}`,
              body: L(book.summary),
              action: t('open'),
              onOpen: () => onNavigate({ view: 'region', region: 'shoulder', tab: 'anatomy' }),
            })),
          )
        : null}

      {chip === '3d' || chip === 'all'
        ? localSection(
            t('modelsTitle'),
            <CubeIcon className="h-4 w-4" />,
            modelHits.map((model) => ({
              id: model.id,
              title: L(model.title),
              meta: t('modelPlaceholder'),
              body: L(model.note),
              action: t('open'),
              onOpen: () => onNavigate({ view: 'region', region: 'shoulder', tab: 'anatomy' }),
            })),
          )
        : null}

      {chip === 'cases' || chip === 'all'
        ? localSection(
            t('casesTitle'),
            <CaseIcon className="h-4 w-4" />,
            caseHits.map((item) => ({
              id: item.id,
              title: L(item.title),
              meta: t('caseBank'),
              body: L(item.summary),
              action: t('openCase'),
              onOpen: () => onNavigate({ view: 'case', caseId: item.id }),
            })),
          )
        : null}

      {chip === 'library' || chip === 'all'
        ? localSection(
            t('libraryResultsTitle'),
            <FolderIcon className="h-4 w-4" />,
            libraryHits.slice(0, 6).map((item) => ({
              id: item.id,
              title: item.title,
              meta: `${item.source}${item.year ? ` · ${item.year}` : ''}`,
              body: '',
              action: t('open'),
              onOpen: () => onNavigate({ view: 'library' }),
            })),
          )
        : null}

      {!loading && !articles.length && !bookHits.length && !modelHits.length && !caseHits.length && !libraryHits.length && !structureHits.length ? (
        <div className="mt-6">
          <EmptyState
            title={query.trim() ? t('noResults') : t('noQuery')}
            body={t('demoSearchPrompt')}
            icon={<BookIcon className="h-7 w-7" />}
          />
        </div>
      ) : null}
    </div>
  )
}
