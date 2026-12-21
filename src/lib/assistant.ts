import type { Lang, RegionRecord } from '../types'

export interface AssistantReply {
  text: string
  sourceIds: string[]
  followUps: string[]
}

const STOP = new Set(['the', 'and', 'for', 'with', 'what', 'this', 'that', 'are', 'how', 'does', 'from'])

function words(input: string): string[] {
  return input
    .toLowerCase()
    .split(/[^a-z\u0600-\u06FF]+/)
    .filter((word) => word.length > 2 && !STOP.has(word))
}

function blockLines(region: RegionRecord, tab: 'tests' | 'rehab' | 'imaging' | 'anatomy' | 'pathology', lang: Lang, limit = 4): AssistantReply {
  const blocks = region.tabs[tab] ?? []
  if (!blocks.length) {
    return {
      text:
        lang === 'ar'
          ? 'لا يوجد محتوى في هذا القسم لهذه المنطقة بعد. أضف عناصر في ملف البيانات.'
          : 'This section has no entries for this region yet. Add blocks in the data file.',
      sourceIds: [],
      followUps: [],
    }
  }
  const points = blocks.slice(0, limit).map((block) => `• ${block.heading[lang]}`)
  const sourceIds = blocks.map((block) => block.sourceId).filter((id): id is string => Boolean(id))
  const intro =
    lang === 'ar' ? 'من محتوى هذه الصفحة:' : 'From this page:'
  return { text: `${intro}\n${points.join('\n')}`, sourceIds: [...new Set(sourceIds)], followUps: [] }
}

/**
 * Local, rule-based assistant. No model is called: it pulls sections out of the
 * region on screen and points at the search. Deliberately honest about that.
 */
export function buildReply(region: RegionRecord, input: string, lang: Lang): AssistantReply {
  const tokens = words(input)
  const has = (...needles: string[]): boolean => needles.some((needle) => tokens.includes(needle))

  if (has('test', 'tests', 'special')) {
    const reply = blockLines(region, 'tests', lang)
    return {
      ...reply,
      followUps: lang === 'ar' ? ['جدول الاختبارات', 'خطة التأهيل'] : ['Test table', 'Rehab protocol'],
    }
  }
  if (has('rehab', 'exercise', 'protocol', 'loading', 'treatment')) {
    const reply = blockLines(region, 'rehab', lang)
    return {
      ...reply,
      followUps: lang === 'ar' ? ['الاختبارات الخاصة', 'التصوير'] : ['Special tests', 'Imaging'],
    }
  }
  if (has('imaging', 'mri', 'xray', 'ultrasound', 'scan')) {
    const reply = blockLines(region, 'imaging', lang)
    return {
      ...reply,
      followUps: lang === 'ar' ? ['الأمراض', 'خطة التأهيل'] : ['Pathology', 'Rehab protocol'],
    }
  }
  if (has('anatomy', 'muscle', 'muscles', 'joint')) {
    const reply = blockLines(region, 'anatomy', lang)
    return {
      ...reply,
      followUps: lang === 'ar' ? ['الميكانيكا الحيوية'] : ['Biomechanics'],
    }
  }
  if (has('pathology', 'diagnosis', 'differential')) {
    const reply = blockLines(region, 'pathology', lang)
    return {
      ...reply,
      followUps: lang === 'ar' ? ['التصوير'] : ['Imaging'],
    }
  }
  if (has('red', 'flag', 'flags', 'danger', 'urgent')) {
    const points = region.redFlags.slice(0, 4).map((flag) => `• ${flag[lang]}`)
    return {
      text: lang === 'ar' ? `علامات الخطر:\n${points.join('\n')}` : `Red flags:\n${points.join('\n')}`,
      sourceIds: [],
      followUps: [],
    }
  }
  if (has('search', 'evidence', 'paper', 'papers', 'research', 'study')) {
    return {
      text:
        lang === 'ar'
          ? 'استخدم البحث في الأعلى: يجلب من Europe PMC وPubMed، وإن انقطع الاتصال يعرض نتائج محفوظة.'
          : 'Use the search field above: it queries Europe PMC and PubMed, and falls back to cached results when offline.',
      sourceIds: [],
      followUps: [],
    }
  }

  const counts = (['anatomy', 'physio', 'tests', 'imaging', 'pathology', 'rehab'] as const)
    .map((tab) => `${tab}: ${(region.tabs[tab] ?? []).length}`)
    .join(' · ')
  return {
    text:
      lang === 'ar'
        ? `يمكنني سحب أقسام من ${region.name.ar}. الأقسام المتاحة (${counts}). اسأل عن الاختبارات أو التأهيل أو التصوير أو علامات الخطر.`
        : `I can pull sections from ${region.name.en}. Available (${counts}). Ask about tests, rehab, imaging or red flags.`,
    sourceIds: [],
    followUps: lang === 'ar' ? ['الاختبارات الخاصة', 'علامات الخطر'] : ['Special tests', 'Red flags'],
  }
}
