import quizData from '../data/quiz.json'
import caseData from '../data/cases.json'
import keyfacts from '../data/keyfacts.json'
import regionsData from '../data/regions.json'
import type { StructureRecord } from './anatomy'

const FOLD = (value: string) =>
  value
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')

/** The words a student would actually search for, out of a mesh name. */
export function nameTokens(record: StructureRecord): string[] {
  return FOLD(record.en)
    .replace(/[()]/g, ' ')
    .replace(/\b(muscle|muscles|part|of|the|left|right|nerve|artery|vein|ligament)\b/g, ' ')
    .split(/[^a-z\u0600-\u06FF]+/)
    .filter((token) => token.length >= 4)
}

interface LinkedItem {
  id: string
  title: string
  region: string
  href: string
}

/**
 * Quiz questions and cases that name this structure.
 *
 * Matching is by name, not by guesswork: the structure's own English name has to
 * appear in the question or case text. When nothing names it, the list is empty
 * and the panel says so instead of padding it with the whole region.
 */
export function relatedContent(record: StructureRecord): { quizzes: LinkedItem[]; cases: LinkedItem[] } {
  const tokens = nameTokens(record)
  const full = FOLD(record.en).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()
  const mentions = (text: string) => {
    const folded = FOLD(text)
    if (full.length > 6 && folded.includes(full)) return true
    if (!tokens.length) return false
    return tokens.every((token) => folded.includes(token))
  }

  const quizzes: LinkedItem[] = []
  for (const quiz of (quizData as any).quizzes ?? []) {
    for (const question of quiz.questions ?? []) {
      const text = [
        question.stem?.en,
        question.stem?.ar,
        question.explanation?.en,
        question.explanation?.ar,
      ]
        .filter(Boolean)
        .join(' ')
      if (mentions(text)) {
        quizzes.push({
          id: question.id ?? quiz.id,
          title: question.stem?.en ?? quiz.title?.en ?? quiz.id,
          region: quiz.region ?? '',
          href: `#/quiz`,
        })
        break
      }
    }
  }

  const cases: LinkedItem[] = []
  for (const item of (caseData as any).cases ?? []) {
    const steps = item.steps ?? []
    const text = steps
      .flatMap((step: any) => [step.prompt?.en, step.prompt?.ar, ...(step.options ?? []).flatMap((o: any) => [o.text?.en, o.evidence?.en])])
      .filter(Boolean)
      .join(' ')
    if (mentions(text)) {
      cases.push({ id: item.id, title: item.title?.en ?? item.id, region: item.region ?? '', href: `#/case/${item.id}` })
    }
  }

  return { quizzes: quizzes.slice(0, 4), cases: cases.slice(0, 4) }
}

interface ClinicalNote {
  text: string
  source: string
}

/**
 * What we hold clinically for this structure.
 *
 * A key-facts row that names the structure is specific and comes first. Failing
 * that, the region's red flags are returned with the region named, because they
 * apply to everything in it rather than to this one structure, and the panel says
 * which of the two it is showing.
 */
export function clinicalNotes(record: StructureRecord, lang: 'en' | 'ar'): { specific: ClinicalNote[]; region: ClinicalNote[] } {
  const tokens = nameTokens(record)
  const folded = (value: string) => FOLD(value)
  const mentions = (text: string) => tokens.length > 0 && tokens.every((token) => folded(text).includes(token))

  const specific: ClinicalNote[] = []
  const facts = (keyfacts as any)[record.site] ?? (keyfacts as any)[record.region]
  if (facts) {
    for (const group of Object.values(facts) as Array<Record<string, { en: string; ar: string }>>) {
      for (const row of Object.values(group ?? {})) {
        const text = lang === 'ar' ? row.ar : row.en
        if (text && mentions(text)) specific.push({ text, source: 'keyfacts' })
      }
    }
  }

  const regionRows = ((regionsData as any).regions ?? []).find(
    (row: any) => row.id === record.site || row.id === record.region,
  )
  const region: ClinicalNote[] = (regionRows?.redFlags ?? []).map((flag: any) => ({
    text: lang === 'ar' ? flag.ar : flag.en,
    source: lang === 'ar' ? regionRows?.name?.ar ?? '' : regionRows?.name?.en ?? '',
  }))

  return { specific: specific.slice(0, 3), region: region.slice(0, 3) }
}
