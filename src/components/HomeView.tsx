import { useLang } from '../i18n/LanguageProvider'
import { regions } from '../lib/sources'
import type { Route, View } from '../lib/router'
import { Card, CubeIcon, FolderIcon, SparkIcon, cx } from './ui'

interface Props {
  onNavigate: (next: { view: View } & Partial<Route>) => void
}

export function HomeView({ onNavigate }: Props) {
  const { t, L } = useLang()

  const entries = [
    {
      view: 'study' as View,
      icon: <SparkIcon className="h-5 w-5" />,
      title: t('homeStudyTitle'),
      body: t('homeStudyBody'),
    },
    {
      view: 'anatomy3d' as View,
      icon: <CubeIcon className="h-5 w-5" />,
      title: t('homeThreeDTitle'),
      body: t('homeThreeDBody'),
    },
    {
      view: 'search' as View,
      icon: <FolderIcon className="h-5 w-5" />,
      title: t('homeEvidenceTitle'),
      body: t('homeEvidenceBody'),
    },
  ]

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 py-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">{t('appName')}</p>
      <h1 className="mt-2 max-w-[24ch] text-[30px] font-semibold leading-tight tracking-tight text-ink sm:text-[34px]">
        {t('homeHeadline')}
      </h1>
      <p className="mt-3 max-w-[62ch] text-[14px] leading-relaxed text-inksoft">{t('homeSub')}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {entries.map((entry) => (
          <button
            key={entry.view}
            type="button"
            onClick={() => onNavigate({ view: entry.view })}
            className="group rounded-2xl border border-line bg-surface p-4 text-start transition-colors hover:border-accent"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accentsoft text-accent">{entry.icon}</span>
            <span className="mt-3 block text-[14px] font-semibold text-ink">{entry.title}</span>
            <span className="mt-1 block text-[12.5px] leading-relaxed text-muted">{entry.body}</span>
          </button>
        ))}
      </div>

      <div className="mt-8">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('regions')}</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {regions.map((region) => (
            <button
              key={region.id}
              type="button"
              onClick={() => onNavigate({ view: 'region', region: region.id, tab: 'anatomy' })}
              className={cx(
                'flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2.5 text-start text-[13px] text-ink transition-colors hover:border-accent',
              )}
            >
              <span>{L(region.name)}</span>
              <span className="text-[11px] text-muted">
                {Object.values(region.tabs).reduce((total, blocks) => total + (blocks?.length ?? 0), 0)}
              </span>
            </button>
          ))}
        </div>
      </div>

      <Card className="mt-8 p-4">
        <p className="text-[12.5px] leading-relaxed text-inksoft">{t('homeFoot')}</p>
      </Card>
    </div>
  )
}
