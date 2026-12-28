import { useEffect, useMemo, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { REGION_LABELS, lookupMuscle, loadMuscleDetails, type MuscleDetail } from '../lib/anatomy'
import { REGION_IDS, type Route, type View } from '../lib/router'
import { requestIsolate } from './Anatomy3D'
import { Badge, Card, EmptyState, SectionHeading, cx } from './ui'

interface StructureRow {
  id: string
  en: string
  la: string
  site?: string
  layer: string
}

interface Row {
  key: string
  en: string
  la: string
  ar: string
  detail: MuscleDetail
  site: string
  structureId: string
}

/** Order the index by region, the way the rest of the site is ordered. */
const SITE_ORDER = ['shoulder', 'upper-limb', 'hand', 'lumbar', 'cervical', 'hip', 'knee', 'ankle', 'head', 'thigh', 'lower-leg']

export function MuscleIndex({ onNavigate }: { onNavigate: (next: { view: View } & Partial<Route>) => void }) {
  const { t, lang } = useLang()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [query, setQuery] = useState('')
  const [site, setSite] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [table, structuresModule, arabicModule] = await Promise.all([
        loadMuscleDetails(),
        import('../data/structures.json'),
        import('../data/anatomy-ar.json'),
      ])
      if (cancelled) return
      const structures = (structuresModule.default as StructureRow[]).filter((s) => s.layer === 'muscles')
      const arabic = arabicModule.default as Record<string, string>
      // One structure per muscle row: the model's own mesh, so the index links
      // into the stage rather than to a name nobody can tap.
      const normalise = (value: string) =>
        value
          .toLowerCase()
          .replace(/[()]/g, ' ')
          .replace(/\bmuscles?\b/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      // A structure that is the muscle itself, not one of its heads. The Latin
      // and Arabic names are only shown when they belong to the whole muscle:
      // labelling biceps brachii with a long head's Latin name is a small lie.
      const exact = new Map<string, StructureRow>()
      const anyMatch = new Map<string, StructureRow>()
      for (const structure of structures) {
        const detail = lookupMuscle(table, structure.en)
        if (!detail) continue
        const key = Object.keys(table).find((k) => table[k] === detail) ?? ''
        if (!key) continue
        if (normalise(structure.en) === key) exact.set(key, structure)
        const current = anyMatch.get(key)
        if (!current || (!current.site && structure.site)) anyMatch.set(key, structure)
      }
      const next: Row[] = Object.entries(table).map(([key, detail]) => {
        const whole = exact.get(key)
        const structure = whole ?? anyMatch.get(key)
        const label = whole ? whole.en.replace(/\s+muscles?$/i, '') : key.charAt(0).toUpperCase() + key.slice(1)
        return {
          key,
          en: label,
          la: whole?.la ?? '',
          ar: whole ? arabic[whole.en] ?? '' : '',
          detail,
          site: structure?.site ?? '',
          structureId: structure?.id ?? '',
        }
      })
      next.sort((a, b) => a.en.localeCompare(b.en))
      setRows(next)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const sites = useMemo(() => {
    const present = new Set((rows ?? []).map((row) => row.site).filter(Boolean))
    const ordered = SITE_ORDER.filter((value) => present.has(value))
    const rest = [...present].filter((value) => !SITE_ORDER.includes(value)).sort()
    return [...ordered, ...rest]
  }, [rows])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (rows ?? []).filter((row) => {
      if (site && row.site !== site) return false
      if (!needle) return true
      return [row.en, row.la, row.ar, row.detail.nerve, row.detail.origin?.join(' '), row.detail.insertion?.join(' ')]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    })
  }, [rows, query, site])

  const grouped = useMemo(() => {
    const groups = new Map<string, Row[]>()
    for (const row of filtered) {
      const key = row.site || ''
      const list = groups.get(key) ?? []
      list.push(row)
      groups.set(key, list)
    }
    const ordered = [...groups.keys()].sort((a, b) => {
      const ia = SITE_ORDER.indexOf(a)
      const ib = SITE_ORDER.indexOf(b)
      if (ia === -1 && ib === -1) return a.localeCompare(b)
      if (ia === -1) return 1
      if (ib === -1) return -1
      return ia - ib
    })
    return ordered.map((key) => ({ site: key, rows: groups.get(key) ?? [] }))
  }, [filtered])

  const openIn3D = (row: Row) => {
    if (!row.structureId) return
    // The stage picks this id up when it mounts; the two are different routes.
    requestIsolate(row.structureId)
    const region = REGION_IDS.includes(row.site as Route['region']) ? (row.site as Route['region']) : ('' as Route['region'])
    onNavigate({ view: 'anatomy3d', region })
  }

  return (
    <div className="mx-auto w-full max-w-[980px] px-4 py-5">
      <SectionHeading
        title={t('muscleIndexTitle')}
        subtitle={t('muscleIndexHint')}
        // A bare number beside a title says nothing about what it counts.
        actions={<Badge>{rows ? `${rows.length} ${t('muscleCountWord')}` : '…'}</Badge>}
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('muscleIndexSearch')}
          aria-label={t('muscleIndexSearch')}
          className="h-10 min-w-[220px] flex-1 rounded-full border border-line bg-surface px-4 text-[13px] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSite('')}
            className={cx(
              'rounded-full border px-2.5 py-1 text-[11.5px]',
              site === '' ? 'border-accent text-accent' : 'border-line text-muted',
            )}
          >
            {t('muscleIndexAll')}
          </button>
          {sites.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSite(value)}
              className={cx(
                'rounded-full border px-2.5 py-1 text-[11.5px]',
                site === value ? 'border-accent text-accent' : 'border-line text-muted',
              )}
            >
              {REGION_LABELS[value]?.[lang] ?? value}
            </button>
          ))}
        </div>
      </div>

      {rows === null ? (
        <p className="mt-6 text-[12.5px] text-muted">{t('muscleIndexLoading')}</p>
      ) : filtered.length === 0 ? (
        <div className="mt-6">
          <EmptyState title={t('muscleIndexEmpty')} body={t('muscleIndexEmptyBody')} />
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {grouped.map((group) => (
            <section key={group.site || 'none'}>
              <h3 className="mb-1.5 text-[12.5px] font-semibold uppercase tracking-wide text-muted">
                {group.site ? REGION_LABELS[group.site]?.[lang] ?? group.site : t('muscleIndexNoRegion')}
              </h3>
              <Card className="divide-y divide-line/60">
                {group.rows.map((row) => (
                  <div key={row.key} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => openIn3D(row)}
                      disabled={!row.structureId}
                      className={cx(
                        'text-start text-[13.5px] font-medium',
                        row.structureId ? 'text-accent underline-offset-2 hover:underline' : 'text-ink',
                      )}
                    >
                      {lang === 'ar' && row.ar ? row.ar : row.en}
                    </button>
                    <span className="text-[11.5px] text-muted" dir="ltr">
                      {[
                        lang === 'ar' && row.ar ? row.en : '',
                        row.la && row.la.toLowerCase() !== row.en.toLowerCase() ? row.la : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    <span className="ms-auto text-[11.5px] text-ink">
                      {/* The space has to be its own text node: a trailing space
                          inside an inline span disappears at the bidi boundary and
                          every one of the 166 rows read "التعصيب:Axillary nerve". */}
                      <span className="text-muted">{t('muscleNerveLabel')}:</span>{' '}
                      {row.detail.nerve || t('muscleIndexNoNerve')}
                    </span>
                  </div>
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}

      <p className="mt-5 text-[11px] leading-5 text-muted">{t('muscleIndexFootnote')}</p>
    </div>
  )
}
