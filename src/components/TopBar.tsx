import { useEffect, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import type { Chip, Route, View } from '../lib/router'
import { CHIPS } from '../lib/router'
import { usePanel } from '../lib/panel'
import { useOnline } from '../lib/online'
import { cx, SearchIcon, SunIcon, MoonIcon, PanelIcon, InfoIcon } from './ui'
import type { StringKey } from '../i18n/strings'

const chipKeys: Record<Chip, StringKey> = {
  all: 'chipAll',
  research: 'chipResearch',
  books: 'chipBooks',
  '3d': 'chip3d',
  cases: 'chipCases',
  library: 'chipLibrary',
}

interface Props {
  route: Route
  onNavigate: (next: { view: View } & Partial<Route>) => void
  onOpenPalette: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
}

export function TopBar({ route, onNavigate, onOpenPalette, theme, onToggleTheme, overlay = false }: Props & { overlay?: boolean }) {
  const { t, lang, setLang } = useLang()
  const { open, openAssistant, close } = usePanel()
  const online = useOnline()
  const [query, setQuery] = useState(route.q)

  useEffect(() => {
    setQuery(route.q)
  }, [route.q])

  // The chips are landing navigation; the stage has its own rail and needs the
  // height more than it needs a second header row.
  const showChips = route.view !== 'search' && route.view !== 'anatomy3d'

  return (
    <header
      className={
        overlay
          ? 'absolute inset-x-0 top-0 z-30 h-16 border-b border-transparent bg-transparent text-white'
          : 'shrink-0 border-b border-line bg-surface'
      }
    >
      {overlay ? (
        <div className="flex h-16 flex-nowrap items-center gap-6 px-5 sm:px-8 lg:pe-[72px] lg:ps-[72px]">
          <span className="shrink-0 whitespace-nowrap text-[15px] font-semibold tracking-tight text-white">{t('appName')}</span>
          <nav className="hidden items-center gap-6 text-[15px] text-white/70 lg:flex">
            <button type="button" onClick={() => onNavigate({ view: 'region', region: 'knee', tab: 'anatomy' })} className="min-h-[44px] py-3 hover:text-white">
              {t('tabAnatomy')}
            </button>
            <button type="button" onClick={() => onNavigate({ view: 'sources' })} className="min-h-[44px] py-3 hover:text-white">
              {t('sourcesNav')}
            </button>
            <button type="button" onClick={() => onNavigate({ view: 'case', caseId: 'case-neuro-stroke' })} className="min-h-[44px] py-3 hover:text-white">
              {t('caseBank')}
            </button>
          </nav>
          <div className="ms-auto flex items-center gap-1 rounded-lg border border-white/20 p-0.5 text-[12px]">
            {(['en', 'ar'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={
                  lang === code
                    ? 'min-h-[44px] rounded-md bg-white px-3 py-2 font-semibold text-[#0a0b0d]'
                    : 'min-h-[44px] rounded-md px-3 py-2 text-white/70 hover:text-white'
                }
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {!overlay ? (
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-4">
        {false ? (
          <>
            <span className="text-[15px] font-semibold tracking-tight text-white">{t('appName')}</span>
            <div className="ms-auto flex items-center gap-1 rounded-lg border border-white/20 p-0.5 text-[12px]">
              {(['en', 'ar'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={
                    lang === code
                      ? 'min-h-[44px] rounded-md bg-white px-3 py-2 font-semibold text-[#0a0b0d]'
                      : 'min-h-[44px] rounded-md px-3 py-2 text-white/70 hover:text-white'
                  }
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => onNavigate({ view: 'region', region: 'shoulder', tab: 'anatomy' })}
          className="flex shrink-0 items-center gap-2.5 rounded-xl px-1 py-1 text-start"
          aria-label={t('appName')}
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-accentink">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 12h4l2-5 3 10 2.5-7 1.8 4h5.7" />
            </svg>
          </span>
          <span className="hidden leading-tight min-[900px]:block">
            <span className="block text-[15px] font-semibold tracking-tight text-ink">{t('appName')}</span>
            <span className="hidden text-[11px] text-muted min-[1240px]:block">{t('appTagline')}</span>
          </span>
        </button>

        <form
          // 800px, not 900: at 820 the field was hidden while its chips stayed,
          // which left a row of filters and a pink button with nothing to filter.
          className="relative mx-auto hidden w-full min-w-0 max-w-xl min-[800px]:block"
          onSubmit={(event) => {
            event.preventDefault()
            onNavigate({ view: 'search', q: query.trim(), chip: 'all' })
          }}
          role="search"
        >

          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="h-11 w-full rounded-full border border-line bg-bg ps-4 pe-14 text-[14px] text-ink placeholder:text-muted focus:border-accent focus:bg-surface focus:outline-none"
          />
          {/* One action, not two. The field and a pink "بحث" beside it read as two
              ways to do one thing; the submit is the magnifier at the end of the
              field, named for a screen reader and for a long press. */}
          <button
            type="submit"
            aria-label={t('searchButton')}
            title={t('searchButton')}
            className="absolute bottom-1.5 end-1.5 top-1.5 grid w-9 place-items-center rounded-full bg-accent text-accentink"
          >
            <SearchIcon className="h-4 w-4" />
          </button>
        </form>

        {!online ? (
          <span className="hidden shrink-0 items-center gap-1 rounded-full border border-warn/40 bg-warnsoft px-2 py-1 text-[11px] font-semibold text-warn sm:inline-flex">
            <InfoIcon className="h-3 w-3" />
            {t('offline')}
          </span>
        ) : null}

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenPalette}
            title={t('commandPalette')}
            aria-label={t('commandPalette')}
            className="tap hidden items-center gap-1.5 rounded-full border border-line bg-bg px-2.5 text-[11px] font-semibold text-muted hover:text-accent min-[1100px]:flex"
          >
            {/* A keyboard shortcut is not a label. It shows what it opens, and the
                shortcut rides along beside it for the people who use one. */}
            <SearchIcon className="h-3.5 w-3.5" />
            <span className="text-[11px]">{t('commandPalette')}</span>
            <span className="hidden rounded border border-line bg-surface px-1 py-0.5 text-[10px] min-[1240px]:inline">⌘K</span>
          </button>

          <div className="flex items-center rounded-full border border-line bg-bg p-0.5" role="group" aria-label={t('language')}>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={cx(
                'min-h-[44px] rounded-full px-3 text-[12px] font-semibold transition-colors',
                lang === 'en' ? 'bg-accent text-accentink' : 'text-muted',
              )}
              aria-pressed={lang === 'en'}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('ar')}
              title={t('termLockLabel')}
              className={cx(
                'min-h-[44px] rounded-full px-3 text-[12px] font-semibold transition-colors',
                lang === 'ar' ? 'bg-accent text-accentink' : 'text-muted',
              )}
              aria-pressed={lang === 'ar'}
            >
              AR
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? t('light') : t('dark')}
            aria-label={theme === 'dark' ? t('light') : t('dark')}
            className="tap grid place-items-center rounded-full border border-line bg-bg text-inksoft hover:text-accent"
          >
            {theme === 'dark' ? <SunIcon className="h-[18px] w-[18px]" /> : <MoonIcon className="h-[18px] w-[18px]" />}
          </button>

          <button
            type="button"
            onClick={() => (open ? close() : openAssistant())}
            aria-label={open ? t('assistantClose') : t('assistantOpen')}
            aria-expanded={open}
            className={cx(
              'tap flex items-center gap-2 rounded-full border px-2.5 sm:px-3',
              open ? 'border-accent bg-accentsoft text-accent' : 'border-line bg-bg text-inksoft hover:text-accent',
            )}
          >
            <PanelIcon className="h-[18px] w-[18px]" />
            {/* The rail names its controls from md up, so the assistant does too:
                an unlabeled rounded square at 820 was one of four. */}
            <span className="hidden text-[12.5px] font-medium md:inline">{t('assistant')}</span>
          </button>
        </div>
      </div>
      ) : null}

      {!overlay && showChips ? (
        <div className="hidden items-center gap-2 overflow-x-auto px-3 pb-2.5 no-scrollbar min-[800px]:flex sm:px-4">
          {CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onNavigate({ view: 'search', chip, q: query.trim() })}
              className="min-h-[44px] shrink-0 rounded-full border border-line bg-bg px-3 text-[12.5px] font-medium text-inksoft transition-colors hover:border-accent hover:text-accent"
            >
              {t(chipKeys[chip])}
            </button>
          ))}
        </div>
      ) : null}
    </header>
  )
}
