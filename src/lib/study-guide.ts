import type { Lang, RegionRecord, RegionTab } from '../types'

const TAB_TITLES: Record<RegionTab, { en: string; ar: string }> = {
  anatomy: { en: 'Anatomy', ar: 'التشريح' },
  physio: { en: 'Physiology and Biomechanics', ar: 'الفسيولوجيا والميكانيكا الحيوية' },
  tests: { en: 'Special Tests', ar: 'الاختبارات الخاصة' },
  imaging: { en: 'Imaging', ar: 'التصوير' },
  pathology: { en: 'Pathology', ar: 'الأمراض' },
  rehab: { en: 'Rehab protocols', ar: 'بروتوكولات التأهيل' },
}

const TAB_ORDER: RegionTab[] = ['anatomy', 'physio', 'tests', 'imaging', 'pathology', 'rehab']

export interface StudyGuideSection {
  title: string
  points: string[]
}

/** Build a plain study guide from a region's data. Pure, no React. */
export function buildStudyGuide(region: RegionRecord, lang: Lang): StudyGuideSection[] {
  const sections: StudyGuideSection[] = []

  if (region.redFlags.length) {
    sections.push({
      title: lang === 'ar' ? 'علامات الخطر' : 'Red flags',
      points: region.redFlags.map((flag) => flag[lang]),
    })
  }

  if (region.testTable?.length) {
    sections.push({
      title: lang === 'ar' ? 'جدول الاختبارات' : 'Test table',
      points: region.testTable.map(
        (row) =>
          `${row.test}: Se ${row.sensitivity}, Sp ${row.specificity}, +LR ${row.lrPos}, -LR ${row.lrNeg}. ${row.note[lang]}`,
      ),
    })
  }

  for (const tab of TAB_ORDER) {
    const blocks = region.tabs[tab] ?? []
    if (!blocks.length) continue
    sections.push({
      title: TAB_TITLES[tab][lang],
      points: blocks.map((block) => `${block.heading[lang]}: ${block.body[lang]}`),
    })
  }

  return sections
}

export function studyGuideToMarkdown(region: RegionRecord, lang: Lang): string {
  const sections = buildStudyGuide(region, lang)
  const heading = `# ${region.name[lang]}`
  const body = sections
    .map((section) => `## ${section.title}\n${section.points.map((point) => `- ${point}`).join('\n')}`)
    .join('\n\n')
  return `${heading}\n\n${body}\n`
}
