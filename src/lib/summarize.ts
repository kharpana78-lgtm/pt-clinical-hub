import type { SummaryMode } from '../types'

export interface SummaryOutput {
  lines: string[]
  labels: string[]
}

const SENTENCE_SPLIT = /(?<=[.!?])\s+(?=[A-Z0-9])/

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(SENTENCE_SPLIT)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 20)
}

const INTERVENTIONS = [
  'exercise', 'strengthening', 'eccentric', 'isometric', 'manual therapy', 'mobilisation', 'mobilization',
  'stretching', 'education', 'taping', 'dry needling', 'injection', 'corticosteroid', 'surgery', 'repair',
  'progressive resistance', 'usual care', 'physiotherapy', 'physical therapy', 'loading', 'acupuncture',
]

const OUTCOMES = [
  'pain', 'function', 'range of motion', 'strength', 'disability', 'return to sport', 'return to work',
  'quality of life', 'stiffness', 'patient-reported', 'shoulder score', 'walking speed', 'balance',
]

function findFirst(text: string, terms: string[]): string | null {
  const lower = text.toLowerCase()
  for (const term of terms) {
    const index = lower.indexOf(term)
    if (index >= 0) {
      const start = Math.max(0, index - 30)
      const end = Math.min(text.length, index + term.length + 40)
      return `...${text.slice(start, end).trim()}...`
    }
  }
  return null
}

function populationLine(text: string): string {
  const match = text.match(/(\d[\d,]{0,5})\s+(participants|patients|adults|athletes|children|people|subjects|women|men|individuals)/i)
  const group = text.match(/\b(adults|older adults|athletes|children|adolescents|workers|patients)\b[^.]{0,40}/i)
  if (match) return `${match[0]} mentioned in the abstract.`
  if (group) return group[0].trim()
  return 'Not stated clearly in the abstract.'
}

export function summarize(abstract: string | undefined, mode: SummaryMode): SummaryOutput {
  const text = (abstract ?? '').trim()
  if (!text) {
    return { lines: ['No abstract text was returned for this record, so no summary can be generated.'], labels: ['Note'] }
  }
  const list = sentences(text)

  if (mode === 'quick') {
    const picks = list.slice(0, 3)
    return {
      labels: picks.map((_, index) => `Point ${index + 1}`),
      lines: picks.length ? picks : [text.slice(0, 220)],
    }
  }

  if (mode === 'pico') {
    const lower = text.toLowerCase()
    const comparator = ['versus', 'compared with', 'compared to', 'usual care', 'placebo', 'control group'].find((term) =>
      lower.includes(term),
    )
    return {
      labels: ['P - Population', 'I - Intervention', 'C - Comparator', 'O - Outcome'],
      lines: [
        populationLine(text),
        findFirst(text, INTERVENTIONS) ?? 'No intervention named in the abstract.',
        comparator ? findFirst(text, [comparator]) ?? `Comparator mentioned: ${comparator}.` : 'No comparator stated.',
        findFirst(text, OUTCOMES) ?? 'No outcome named in the abstract.',
      ],
    }
  }

  if (mode === 'appraisal') {
    const lower = text.toLowerCase()
    const design = [
      ['systematic review', 'systematic review'],
      ['meta-analysis', 'meta-analysis'],
      ['randomised', 'randomised trial'],
      ['randomized', 'randomized trial'],
      ['cohort', 'cohort study'],
      ['case-control', 'case-control study'],
      ['cross-sectional', 'cross-sectional study'],
      ['case report', 'case report'],
    ].find(([needle]) => lower.includes(needle))
    const sample = text.match(/(\d[\d,]{1,5})\s+(participants|patients|adults|athletes|children|people|subjects)/i)
    const blinded = /double-blind|single-blind|blinded|masked/i.test(text)
    const stats = /p\s*[<=]|confidence interval|\bCI\b|effect size|odds ratio|hazard ratio/i.test(text)
    const limitations = /limitation|small sample|dropout|heterogeneity|cannot be assumed|cross-sectional|single-centre|single-center/i.test(text)
    return {
      labels: ['Design', 'Sample', 'Blinding', 'Statistics', 'Limitations'],
      lines: [
        design ? design[1] : 'Design not stated clearly.',
        sample ? `${sample[1]} participants reported.` : 'Sample size not stated in the abstract.',
        blinded ? 'Blinding mentioned.' : 'No blinding mentioned.',
        stats ? 'Inferential statistics reported.' : 'No inferential statistics mentioned.',
        limitations ? 'Limitations acknowledged in the abstract.' : 'No limitations acknowledged in the abstract.',
      ],
    }
  }

  const paragraphs: string[] = []
  for (let index = 0; index < list.length; index += 3) {
    paragraphs.push(list.slice(index, index + 3).join(' '))
  }
  return {
    labels: paragraphs.map((_, index) => `Paragraph ${index + 1}`),
    lines: paragraphs.length ? paragraphs : [text],
  }
}

export function summaryLabelKey(mode: SummaryMode): string {
  switch (mode) {
    case 'quick':
      return 'modeQuick'
    case 'pico':
      return 'modePico'
    case 'appraisal':
      return 'modeAppraisal'
    default:
      return 'modeDetailed'
  }
}
