import { useMemo, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import library from '../data/library.json'
import { Badge, Card, SectionHeading, cx } from './ui'

interface Source {
  id: string
  title: string
  authors: string
  journal: string
  year: string
  licence: string
  url: string
}

interface Block {
  id: string
  region: string
  sourceId: string
  heading: string
  text: string
}

const DATA = library as { generated: string; licencePolicy: string; sources: Source[]; blocks: Block[] }
const SOURCES = new Map(DATA.sources.map((source) => [source.id, source]))

const REGION_ORDER = ['shoulder', 'knee', 'hip', 'lumbar', 'cervical', 'ankle', 'neuro'] as const

const REGION_LABEL: Record<string, { en: string; ar: string }> = {
  shoulder: { en: 'Shoulder', ar: 'الكتف' },
  knee: { en: 'Knee', ar: 'الركبة' },
  hip: { en: 'Hip', ar: 'الورك' },
  lumbar: { en: 'Lumbar', ar: 'الفقرات القطنية' },
  cervical: { en: 'Cervical', ar: 'الفقرات العنقية' },
  ankle: { en: 'Ankle', ar: 'الكاحل' },
  neuro: { en: 'Nervous system', ar: 'الجهاز العصبي' },
}

/**
 * The open reference library.
 *
 * Every block here comes from a source whose licence allows commercial use, and
 * each one shows its own attribution and licence: the text is not ours and never
 * pretends to be.
 */
export function SourcesView() {
  const { t, lang } = useLang()
  const [region, setRegion] = useState<string>('all')

  const blocks = useMemo(
    () => DATA.blocks.filter((block) => region === 'all' || block.region === region),
    [region],
  )

  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-5">
      <SectionHeading
        title={t('sourcesTitle')}
        subtitle={t('sourcesIntro')}
        actions={<Badge tone="neutral">{DATA.blocks.length}</Badge>}
      />

      <div className="mt-3 flex flex-wrap gap-1.5">
        {['all', ...REGION_ORDER].map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setRegion(id)}
            className={cx(
              'rounded-full border px-2.5 py-1 text-[11.5px]',
              region === id ? 'border-accent bg-accentsoft text-accent' : 'border-line text-inksoft hover:border-accent',
            )}
          >
            {id === 'all' ? t('sourcesAll') : (REGION_LABEL[id]?.[lang] ?? id)}
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-3">
        {blocks.length === 0 ? (
          <Card className="p-4">
            <p className="text-[12.5px] text-inksoft">
              {lang === 'ar'
                ? 'هذا القسم لا يحتوي بعد على مقاطع مسندة إلى مصدر مفتوح. والمحتوى موجود في صفحة القسم، وتُضاف المصادر المفتوحة إليه واحدًا واحدًا.'
                : 'This section has no blocks with an open source attached yet. Its content lives on the section page, and open sources are added to it one at a time.'}
            </p>
          </Card>
        ) : null}
        {blocks.map((block) => {
          const source = SOURCES.get(block.sourceId)
          if (!source) return null
          return (
            <Card key={block.id} className="p-4">
              <p className="text-[13.5px] font-semibold leading-6 text-ink" dir="ltr">
                {source.title}
              </p>
              <p className="mt-0.5 text-[11px] text-muted" dir="ltr">
                {source.authors ? `${source.authors} ` : ''}
                {source.journal ? `· ${source.journal} ` : ''}
                {source.year ? `· ${source.year}` : ''}
              </p>
              <p className="mt-2 text-[12.5px] leading-6 text-inksoft" dir="ltr">
                {block.text}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone="ok">{source.licence}</Badge>
                <a className="text-[11.5px] text-accent underline" href={source.url} target="_blank" rel="noreferrer">
                  {lang === 'ar' ? 'المصدر الأصلي' : 'Original source'}
                </a>
                <span className="text-[11px] text-muted">
                  {t('sourcesRegion')}: {REGION_LABEL[block.region]?.[lang] ?? block.region}
                </span>
              </div>
            </Card>
          )
        })}
      </div>

      <p className="mt-4 text-[11px] leading-5 text-muted">{t('sourcesPolicy')}</p>
      <p className="mt-2 flex flex-wrap gap-3 text-[11px]">
        <a className="text-accent underline" href={`${import.meta.env.BASE_URL}library-manifest.json`} target="_blank" rel="noreferrer">
          {t('sourcesManifest')}
        </a>
        <a className="text-accent underline" href={`${import.meta.env.BASE_URL}library.json`} target="_blank" rel="noreferrer">
          {t('sourcesFull')}
        </a>
      </p>
    </div>
  )
}
