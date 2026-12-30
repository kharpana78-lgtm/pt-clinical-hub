import { useLang } from '../i18n/LanguageProvider'
import regionsData from '../data/regions.json'
import type { RegionRecord } from '../types'
import type { Route, View } from '../lib/router'
import { cx, CardsIcon, QuizIcon, CaseIcon, FolderIcon, BookIcon, SparkIcon, CubeIcon, MuscleIcon, MicIcon } from './ui'

const regions = regionsData as RegionRecord[]

export function RegionGlyph({ region, className }: { region: string; className?: string }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: className ?? 'h-[18px] w-[18px]',
    'aria-hidden': true,
  }
  switch (region) {
    case 'shoulder':
      return (
        <svg {...common}>
          <circle cx="9" cy="9" r="4.2" />
          <path d="M13.2 9.4c2.4.4 4.2 1.4 5.3 2.9M6.2 13.2C5.4 15 5.2 17 5.6 19" />
        </svg>
      )
    case 'lumbar':
      return (
        <svg {...common}>
          <rect x="7" y="4" width="10" height="3.4" rx="1.2" />
          <rect x="7" y="9" width="10" height="3.4" rx="1.2" />
          <rect x="7" y="14" width="10" height="3.4" rx="1.2" />
          <path d="M12 17.4V20" />
        </svg>
      )
    case 'knee':
      return (
        <svg {...common}>
          <circle cx="9" cy="7" r="3.4" />
          <circle cx="9" cy="16.5" r="3.4" />
          <path d="M9 10.4v2.7M15 6.5c1.6 3 1.6 8 0 11" />
        </svg>
      )
    case 'hip':
      return (
        <svg {...common}>
          <circle cx="10" cy="6.5" r="2.6" />
          <path d="M10 9.1 8.5 14l3 1.5 2 4.5M8.5 14 5 18.5" />
        </svg>
      )
    case 'cervical':
      return (
        <svg {...common}>
          <circle cx="12" cy="5" r="2.2" />
          <circle cx="12" cy="10" r="2" />
          <circle cx="12" cy="15" r="2" />
          <path d="M12 17v3.5M9 20.5h6" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <path d="M9 4v8.5c0 1.5-1 2.5-2.5 2.5S4 16 4 18.5 5.5 21 8 21h7c2 0 3-1.2 3-3V9" />
          <path d="M9 4h3.5M14.5 4v6" />
        </svg>
      )
  }
}

interface Props {
  route: Route
  onNavigate: (next: { view: View } & Partial<Route>) => void
}

export function LeftRail({ route, onNavigate }: Props) {
  const { t, L } = useLang()

  const tool = (view: View, label: string, icon: React.ReactNode) => {
    const active = route.view === view
    return (
      <button
        key={view}
        type="button"
        onClick={() => onNavigate({ view })}
        title={label}
        aria-label={label}
        className={cx(
          'min-h-[44px] flex w-full items-center justify-center gap-2.5 rounded-xl px-2 py-2 text-start text-[13px] font-medium transition-colors md:justify-start md:px-2.5',
          active ? 'bg-accentsoft text-accent' : 'text-inksoft hover:bg-bg hover:text-ink',
        )}
      >
        <span className={cx('shrink-0', active ? 'text-accent' : 'text-muted')}>{icon}</span>
        <span className="hidden min-w-0 leading-4 md:inline">{label}</span>
      </button>
    )
  }

  return (
    <nav className="hidden w-14 shrink-0 flex-col border-e border-line bg-panel sm:flex md:w-[172px]">
      <div className="min-h-0 flex-1 overflow-y-auto scroll-area px-2.5 py-3">
        <p className="hidden px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted md:block">{t('regions')}</p>
        <div className="space-y-0.5">
          {regions.map((region) => {
            const active = route.view === 'region' && route.region === region.id
            return (
              <button
                key={region.id}
                type="button"
                onClick={() => onNavigate({ view: 'region', region: region.id, tab: 'anatomy' })}
                title={L(region.name)}
                aria-label={L(region.name)}
                className={cx(
                  'min-h-[44px] flex w-full items-center justify-center gap-2.5 rounded-xl px-2 py-2 text-start text-[13px] font-medium transition-colors md:justify-start md:px-2.5',
                  active ? 'bg-accentsoft text-accent' : 'text-inksoft hover:bg-bg hover:text-ink',
                )}
              >
                <span className={cx('shrink-0', active ? 'text-accent' : 'text-muted')}>
                  <RegionGlyph region={region.id} />
                </span>
                <span className="hidden min-w-0 leading-4 md:inline">{L(region.name)}</span>
                {region.placeholder ? (
                  <span className="ms-auto hidden h-1.5 w-1.5 shrink-0 rounded-full bg-warn md:block" title={t('placeholderBadge')} />
                ) : null}
              </button>
            )
          })}
        </div>

        <p className="mt-5 hidden px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted md:block">{t('studyTools')}</p>
        <div className="space-y-0.5">
          {tool('anatomy3d', t('threeDNav'), <CubeIcon className="h-[18px] w-[18px]" />)}
          {tool('muscles', t('musclesNav'), <MuscleIcon className="h-[18px] w-[18px]" />)}
          {tool('study', t('studyNav'), <SparkIcon className="h-[18px] w-[18px]" />)}
          {tool('flashcards', t('flashcards'), <CardsIcon className="h-[18px] w-[18px]" />)}
          {tool('quiz', t('quiz'), <QuizIcon className="h-[18px] w-[18px]" />)}
          {tool('mistakes', t('mistakesNav'), <QuizIcon className="h-[18px] w-[18px]" />)}
          {tool('exams', t('examsNav'), <BookIcon className="h-[18px] w-[18px]" />)}
          {tool('review', t('reviewNav'), <BookIcon className="h-[18px] w-[18px]" />)}
          {tool('oral', t('oralNav'), <SparkIcon className="h-[18px] w-[18px]" />)}
          {tool('whiteboard', t('whiteboardNav'), <CubeIcon className="h-[18px] w-[18px]" />)}
          {tool('recorder', t('recorderNav'), <MicIcon className="h-[18px] w-[18px]" />)}
          {tool('case', t('caseBank'), <CaseIcon className="h-[18px] w-[18px]" />)}
          {tool('library', t('library'), <FolderIcon className="h-[18px] w-[18px]" />)}
          {tool('sources', t('sourcesNav'), <BookIcon className="h-[18px] w-[18px]" />)}
        </div>
      </div>

    </nav>
  )
}
