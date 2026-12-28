export type Lang = 'en' | 'ar'

export interface LocalizedText {
  en: string
  ar: string
}

export type RegionId = 'shoulder' | 'lumbar' | 'knee' | 'hip' | 'cervical' | 'ankle' | 'neuro'

export type RegionTab = 'anatomy' | 'physio' | 'tests' | 'imaging' | 'pathology' | 'rehab'

export interface BlockSource {
  title: string
  url: string
  licence: string
  journal?: string
  year?: string
}

export interface ContentBlock {
  heading: LocalizedText
  body: LocalizedText
  tags?: string[]
  sourceId?: string
  /** Where this block comes from. Empty means it is our own summary. */
  sources?: BlockSource[]
}

export interface TestRow {
  test: string
  sensitivity: string
  specificity: string
  lrPos: string
  lrNeg: string
  note: LocalizedText
  sourceId?: string
}

export interface RegionRecord {
  id: RegionId
  name: LocalizedText
  placeholder: boolean
  redFlags: LocalizedText[]
  testTable?: TestRow[]
  tabs: Partial<Record<RegionTab, ContentBlock[]>>
  note?: LocalizedText
  sourced?: boolean
}

/** A source as the right panel shows it (strings already localized). */
export interface SourceItem {
  id: string
  title: string
  publisher: string
  year?: string
  url?: string
  note?: string
  kind?: string
}

/** A source as stored in data/sources.json (localized). */
export interface SourceRecord {
  id: string
  title: LocalizedText
  publisher: string
  year: string
  kind: string
  url?: string
  note: LocalizedText
}

export type SourceName = 'PubMed' | 'Europe PMC' | 'PEDro'

export type ResultKind = 'article' | 'book' | 'model' | 'case' | 'library'

export interface SearchResult {
  id: string
  kind: ResultKind
  title: string
  source: string
  year?: string
  authors?: string
  journal?: string
  abstract?: string
  url?: string
  isDemo?: boolean
  region?: string
}

export type SummaryMode = 'quick' | 'pico' | 'appraisal' | 'detailed'

export interface Flashcard {
  id: string
  front: LocalizedText
  back: LocalizedText
}

export interface Deck {
  id: string
  title: LocalizedText
  cards: Flashcard[]
}

export interface QuizOption {
  id: string
  text: LocalizedText
  /** Why this option is right or wrong, shown after the answer is checked. */
  why?: LocalizedText
}

export interface QuizQuestion {
  id: string
  stem: LocalizedText
  options: QuizOption[]
  correctId: string
  explanation: LocalizedText
}

export interface Quiz {
  id: string
  title: LocalizedText
  questions: QuizQuestion[]
}

export interface CaseOption {
  id: string
  text: LocalizedText
  correct: boolean
  evidence: LocalizedText
}

export interface CaseStep {
  id: string
  /** A short name for this step, used when two steps of the case share a kind. */
  label?: LocalizedText
  kind: 'history' | 'tests' | 'imaging' | 'differential' | 'rehab' | 'assessment' | 'exam' | 'plan' | 'redflag'
  prompt: LocalizedText
  options: CaseOption[]
}

export interface ClinicalCase {
  id: string
  title: LocalizedText
  summary: LocalizedText
  steps: CaseStep[]
  /** What the case turns out to be, named at the end where a bare score is a dead end. */
  diagnosis?: LocalizedText
  /** Two or three things this case exists to teach. */
  takeaways?: LocalizedText[]
}
