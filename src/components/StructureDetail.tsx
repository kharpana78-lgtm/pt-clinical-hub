import { useLang } from '../i18n/LanguageProvider'
import { regionLabel, type MuscleDetail, type StructureInfo, type StructureRecord } from '../lib/anatomy'
import { clinicalNotes, relatedContent } from '../lib/structure-content'
import { Badge } from './ui'

interface Props {
  info: StructureInfo
  record: StructureRecord | null
  detail: MuscleDetail | null
  isolated: boolean
  tone?: 'light' | 'dark'
  onIsolate?: () => void
  onShowAll?: () => void
  onClose?: () => void
}

/**
 * Everything we hold on one structure, in one panel.
 *
 * The same component is used on the landing stage, in the depth panels and in the
 * full 3D view, so a click behaves the same wherever it happens. A field we do
 * not have is said out loud rather than left as a blank row.
 */
const LAYER_NAME: Record<string, { en: string; ar: string }> = {
  bones: { en: 'Bones', ar: 'العظام' },
  muscles: { en: 'Muscles', ar: 'العضلات' },
  ligaments: { en: 'Ligaments', ar: 'الأربطة' },
  nerves: { en: 'Nerves', ar: 'الأعصاب' },
  vessels: { en: 'Vessels', ar: 'الأوعية' },
}

const SIDE_NAME: Record<string, { en: string; ar: string }> = {
  left: { en: 'Left', ar: 'أيسر' },
  right: { en: 'Right', ar: 'يمين' },
  median: { en: 'Median', ar: 'وسط' },
  both: { en: 'Both', ar: 'الجانبان' },
}

function layerName(layer: string, lang: 'ar' | 'en') {
  return LAYER_NAME[layer]?.[lang] ?? layer
}

function sideName(side: string, lang: 'ar' | 'en') {
  return SIDE_NAME[side]?.[lang] ?? side
}

export function StructureDetail({ info, record, detail, isolated, tone = 'light', onIsolate, onShowAll, onClose }: Props) {
  const { lang, t } = useLang()
  const dark = tone === 'dark'
  const surface = dark ? 'border-white/15 bg-[#11151a] text-white' : 'border-line bg-surface text-ink'
  const muted = dark ? 'text-white/55' : 'text-muted'
  const soft = dark ? 'text-white/80' : 'text-inksoft'
  const arabicName = record?.ar?.trim()
  const notes = record ? clinicalNotes(record, lang) : { specific: [], region: [] }
  const related = record ? relatedContent(record) : { quizzes: [], cases: [] }

  // A field the source does not give is left out, not printed as a dash: a dash
  // in a clinical panel reads as "we looked and found nothing", which is a claim.
  const field = (label: string, value: string | null) =>
    value && value.trim() ? (
      <div key={label}>
        <dt className={`text-[10.5px] font-semibold uppercase tracking-wide ${muted}`}>{label}</dt>
        <dd className={soft}>{value}</dd>
      </div>
    ) : null

  return (
    <div className={`w-[300px] max-w-[86vw] rounded-xl border ${surface} p-3 text-[12.5px] shadow-xl`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold">{lang === 'ar' && arabicName ? arabicName : info.name}</p>
          {lang === 'ar' && arabicName ? <p className="text-[11px]" dir="ltr">{info.name}</p> : null}
          {info.latin ? <p className={`mt-1 text-[11px] italic leading-4 ${muted}`} dir="ltr">{info.latin}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1 pt-0.5">
          <Badge tone="neutral">{sideName(info.side, lang)}</Badge>
          {onClose ? (
            <button type="button" onClick={onClose} className={`text-[15px] leading-none ${muted}`} aria-label={t('threeDClose')}>
              ×
            </button>
          ) : null}
        </div>
      </div>

      {record ? (
        <div className={`mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-2 py-1.5 text-[11px] ${dark ? 'border-white/10' : 'border-line'} ${muted}`}>
          <span>
            {t('threeDRegion')}: {regionLabel(record.region, lang)}
          </span>
          <span>·</span>
          <span>{layerName(record.layer, lang)}</span>
          {isolated ? <span className="ms-auto font-semibold text-accent">{t('threeDIsolated')}</span> : null}
        </div>
      ) : null}

      {detail ? (
        <dl className="mt-2 space-y-1.5">
          {field(t('threeDOrigin'), detail.origin.join(' · '))}
          {field(t('threeDInsertion'), detail.insertion.join(' · '))}
          {field(t('threeDAction'), detail.action.join(' · '))}
          {field(t('threeDNerve'), detail.nerve)}
        </dl>
      ) : info.layer === 'muscles' ? (
        <p className={`mt-2 text-[11.5px] ${muted}`}>
          {/\b(trochlea|tendon|aponeurosis|tract|ring|arch|retinaculum|bursa|septum|raphe)\b/i.test(info.name)
            ? t('threeDNoDetailTissue')
            : t('threeDNoDetail')}
        </p>
      ) : null}

      {notes.specific.length ? (
        <div className="mt-2">
          <p className={`text-[10.5px] font-semibold uppercase tracking-wide ${muted}`}>{t('structureClinical')}</p>
          <ul className={`mt-1 space-y-1 ${soft}`}>
            {notes.specific.map((note, index) => (
              <li key={index}>· {note.text}</li>
            ))}
          </ul>
        </div>
      ) : notes.region.length ? (
        <div className="mt-2">
          <p className={`text-[10.5px] font-semibold uppercase tracking-wide ${muted}`}>
            {t('structureRegionFlags')} {record ? regionLabel(record.region, lang) : ''}
          </p>
          <ul className={`mt-1 space-y-1 ${soft}`}>
            {notes.region.map((note, index) => (
              <li key={index}>· {note.text}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {related.quizzes.length || related.cases.length ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]">
          {related.quizzes.length ? (
            <a href={related.quizzes[0].href} className="text-accent underline">
              {t('structureQuiz')} ({related.quizzes.length})
            </a>
          ) : null}
          {related.cases.length ? (
            <a href={related.cases[0].href} className="text-accent underline">
              {t('structureCases')} ({related.cases.length})
            </a>
          ) : null}
        </div>
      ) : (
        <p className={`mt-2 text-[11px] ${muted}`}>{t('structureNoRelated')}</p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px]">
        {onIsolate && !isolated ? (
          <button type="button" onClick={onIsolate} className="rounded-full border border-accent px-2 py-0.5 text-accent">
            {t('structureOnlyThis')}
          </button>
        ) : null}
        {onShowAll && isolated ? (
          <button type="button" onClick={onShowAll} className="rounded-full border border-accent px-2 py-0.5 text-accent">
            {t('threeDShowAll')}
          </button>
        ) : null}
        {record?.site ? (
          <a href={`#/region/${record.site}/anatomy`} className={`ms-auto underline ${muted}`}>
            {t('threeDOpenRegion')}
          </a>
        ) : null}
      </div>

      {detail ? (
        // Four lines of provenance above the card pushed the anatomy off the
        // screen. One word stays, and the detail opens when someone asks for it.
        <details className={`mt-2 text-[10.5px] leading-4 ${muted}`}>
          <summary className="cursor-pointer underline">{t('sourcesLine')}</summary>
          <div className="mt-1 space-y-1">
            {detail.source ? (
              <p>
                {t('muscleRowSource')}: {detail.source}
              </p>
            ) : null}
            {detail.nerveSource ? (
              <p>
                {t('muscleNerveSource')}: {detail.nerveSource}
              </p>
            ) : null}
            <p>
              <a className="underline" href="https://doi.org/10.5281/zenodo.25195288" target="_blank" rel="noreferrer">
                {t('muscleDataAttribution')}
              </a>
            </p>
          </div>
        </details>
      ) : null}

      <p className={`mt-2 text-[10.5px] ${muted}`}>
        {t('threeDSideNote')} {info.side === 'left' ? t('threeDRight') : info.side === 'right' ? t('threeDLeft') : t('threeDBoth')}
      </p>
    </div>
  )
}
