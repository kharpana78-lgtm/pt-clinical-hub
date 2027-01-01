import { useCallback, useEffect, useRef, useState } from 'react'
import { LanguageProvider } from './i18n/LanguageProvider'
import { PanelProvider } from './lib/panel'
import { parseRoute, routeToHash, type Route, type View } from './lib/router'
import { TopBar } from './components/TopBar'
import { LeftRail } from './components/LeftRail'
import { RightPanel } from './components/RightPanel'
import { CommandPalette } from './components/CommandPalette'
import { SyncBanner } from './components/SyncBanner'
import { RegionView } from './components/RegionView'
import { SearchView } from './components/SearchView'
import { FlashcardsView } from './components/FlashcardsView'
import { QuizView } from './components/QuizView'
import { LibraryView } from './components/LibraryView'
import { CaseView } from './components/CaseView'
import { StudyView } from './components/StudyView'
import { ViewBoundary } from './components/ViewBoundary'
import { CramView } from './components/CramView'
import { MistakesView } from './components/MistakesView'
import { ExamsView } from './components/ExamsView'
import { ReviewView } from './components/ReviewView'
import { OralView } from './components/OralView'
import RecorderView from './components/RecorderView'
import WhiteboardView from './components/WhiteboardView'
import { SourcesView } from './components/SourcesView'
import { MuscleIndex } from './components/MuscleIndex'
import { LandingHero } from './components/LandingHero'
import { ProofStrip } from './components/ProofStrip'
import { DepthSection } from './components/DepthSection'
import { RegionGrid } from './components/RegionGrid'
import { Anatomy3D } from './components/Anatomy3D'
import { HomeView } from './components/HomeView'

function initialTheme(): 'light' | 'dark' {
  try {
    const stored = localStorage.getItem('hub.theme')
    if (stored === 'dark' || stored === 'light') return stored
  } catch {
    /* ignore */
  }
  // Dark is the default: long study sessions on an iPad at night.
  return 'dark'
}

function Shell() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash))
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(initialTheme)
  const routeRef = useRef(route)

  useEffect(() => {
    routeRef.current = route
  }, [route])

  useEffect(() => {
    const sync = () => setRoute(parseRoute(window.location.hash))
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem('hub.theme', theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  useEffect(() => {
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((current) => !current)
      }
      if (event.key === 'Escape') setPaletteOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const navigate = useCallback((next: { view: View } & Partial<Route>) => {
    const merged: Route = { ...routeRef.current, ...next }
    routeRef.current = merged
    setRoute(merged)
    const hash = routeToHash(merged)
    if (window.location.hash !== hash) window.history.pushState(null, '', hash)
    setPaletteOpen(false)
  }, [])

  const view = (() => {
    switch (route.view) {
      case 'search':
        return <SearchView key={`${route.q}|${route.chip}`} route={route} onNavigate={navigate} />
      case 'flashcards':
        return <FlashcardsView />
      case 'quiz':
        return <QuizView route={route} />
      case 'library':
        return <LibraryView />
      case 'home':
        return (
          <>
            <LandingHero onNavigate={navigate} />
            <ProofStrip />
            <DepthSection />
            <RegionGrid onNavigate={navigate} />
          </>
        )
      case 'study':
        return <StudyView />
      case 'cram':
        return <CramView route={route} />
      case 'mistakes':
        return <MistakesView />
      case 'exams':
        return <ExamsView />
      case 'review':
        return <ReviewView />
      case 'oral':
        return <OralView />
      case 'whiteboard':
        return <WhiteboardView />
      case 'recorder':
        return <RecorderView />
      case 'sources':
        return <SourcesView />
      case 'muscles':
        return <MuscleIndex onNavigate={navigate} />
      case 'anatomy3d':
        return (
          <div className="flex h-full min-h-0 w-full min-w-0 flex-col px-3 py-3">
            <Anatomy3D regionSite={route.region ?? null} />
          </div>
        )
      case 'case':
        return <CaseView route={route} onNavigate={navigate} />
      default:
        return <RegionView route={route} onNavigate={navigate} />
    }
  })()

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-bg text-ink">
      <TopBar
        route={route}
        onNavigate={navigate}
        onOpenPalette={() => setPaletteOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
        // One header everywhere. Home used to render a stripped-down bar with no
        // search and no rail, so at 820 the landing page had no navigation at all.
        overlay={false}
      />
      {route.view === 'home' ? null : <SyncBanner />}
      <div className={route.view === 'home' ? 'relative flex min-h-0 flex-1 bg-[#0a0b0d]' : 'relative flex min-h-0 flex-1'}>
        <LeftRail route={route} onNavigate={navigate} />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto scroll-area">
          {/* A view that throws loses itself, not the site: the shell, the nav and
              every other page stay. */}
          <ViewBoundary key={route.view}>{view}</ViewBoundary>
        </main>
        {route.view === 'home' ? null : <RightPanel route={route} onNavigate={navigate} />}
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onNavigate={navigate} />
    </div>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <PanelProvider>
        <Shell />
      </PanelProvider>
    </LanguageProvider>
  )
}
