import type { RegionId, RegionTab } from '../types'

export type Chip = 'all' | 'research' | 'books' | '3d' | 'cases' | 'library'
export type View = 'home' | 'region' | 'search' | 'flashcards' | 'quiz' | 'library' | 'case' | 'study' | 'anatomy3d' | 'sources' | 'muscles' | 'cram' | 'mistakes' | 'exams' | 'review' | 'oral' | 'whiteboard' | 'recorder'

export interface Route {
  view: View
  region: RegionId
  tab: RegionTab
  q: string
  chip: Chip
  caseId: string
  /** The lecture and section a cram sheet is built from. */
  cramLecture: string
  cramSection: string
  /** Which quiz a mistake came from, so a mistakes file can open it. */
  quizId: string
  /** Which step of a case a mistake came from. */
  caseStep: number
}

export const REGION_IDS: RegionId[] = ['shoulder', 'lumbar', 'knee', 'hip', 'cervical', 'ankle', 'neuro']
export const REGION_TABS: RegionTab[] = ['anatomy', 'physio', 'tests', 'imaging', 'pathology', 'rehab']
export const CHIPS: Chip[] = ['all', 'research', 'books', '3d', 'cases', 'library']

export const DEFAULT_ROUTE: Route = {
  view: 'home',
  region: 'shoulder',
  tab: 'anatomy',
  q: '',
  chip: 'all',
  caseId: '',
  cramLecture: '',
  cramSection: '',
  quizId: '',
  caseStep: 0,
}

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '')
  const [pathPart, queryPart] = raw.split('?')
  const params = new URLSearchParams(queryPart ?? '')
  const parts = pathPart.split('/').filter(Boolean)
  const route: Route = {
    ...DEFAULT_ROUTE,
    q: params.get('q') ?? '',
    chip: (() => {
      const raw = params.get('chip')
      return raw && CHIPS.includes(raw as Chip) ? (raw as Chip) : 'all'
    })(),
  }
  const [view, a, b] = parts
  if (!view) route.view = 'home'
  else if (view === 'home') route.view = 'home'
  else if (view === 'search') route.view = 'search'
  else if (view === 'flashcards') route.view = 'flashcards'
  else if (view === 'quiz') {
    route.view = 'quiz'
    route.quizId = a ?? ''
  }
  else if (view === 'library') route.view = 'library'
  else if (view === 'study') route.view = 'study'
  else if (view === 'sources') route.view = 'sources'
  else if (view === 'muscles') route.view = 'muscles'
  else if (view === 'mistakes') route.view = 'mistakes'
  else if (view === 'exams') route.view = 'exams'
  else if (view === 'review') route.view = 'review'
  else if (view === 'oral') route.view = 'oral'
  else if (view === 'whiteboard') route.view = 'whiteboard'
  else if (view === 'recorder') route.view = 'recorder'
  else if (view === '3d') {
    route.view = 'anatomy3d'
    // #/3d/knee keeps the region, so the stage can open framed on it.
    // #/3d alone must not inherit the default region: that made the stage open
    // on the shoulder preset, a chest close-up on a page nobody had touched.
    route.region = (a && REGION_IDS.includes(a as RegionId) ? a : '') as RegionId
  }
  else if (view === 'case') {
    route.view = 'case'
    route.caseId = a ?? ''
    const step = Number(b)
    route.caseStep = Number.isFinite(step) && step > 0 ? Math.floor(step) : 0
  } else if (view === 'cram') {
    route.view = 'cram'
    route.cramLecture = a ?? ''
    route.cramSection = b ?? ''
  } else if (view === 'region' && a) {
    route.view = 'region'
    if (REGION_IDS.includes(a as RegionId)) route.region = a as RegionId
    if (b && REGION_TABS.includes(b as RegionTab)) route.tab = b as RegionTab
  }
  return route
}

export function routeToHash(route: Route): string {
  switch (route.view) {
    case 'search': {
      const params = new URLSearchParams()
      if (route.q) params.set('q', route.q)
      if (route.chip !== 'all') params.set('chip', route.chip)
      const qs = params.toString()
      return `#/search${qs ? `?${qs}` : ''}`
    }
    case 'flashcards':
      return '#/flashcards'
    case 'quiz':
      return route.quizId ? `#/quiz/${route.quizId}` : '#/quiz'
    case 'library':
      return '#/library'
    case 'study':
      return '#/study'
    case 'oral':
      return '#/oral'
    case 'whiteboard':
      return '#/whiteboard'
    case 'recorder':
      return '#/recorder'
    case 'sources':
      return '#/sources'
    case 'muscles':
      return '#/muscles'
    case 'mistakes':
      return '#/mistakes'
    case 'exams':
      return '#/exams'
    case 'review':
      return '#/review'
    case 'anatomy3d':
      return route.region ? `#/3d/${route.region}` : '#/3d'
    case 'home':
      return '#/home'
    case 'case':
      return route.caseId ? `#/case/${route.caseId}${route.caseStep ? `/${route.caseStep}` : ''}` : '#/case'
    case 'cram':
      return route.cramLecture ? `#/cram/${route.cramLecture}/${route.cramSection}` : '#/cram'
    default:
      return `#/region/${route.region}/${route.tab}`
  }
}
