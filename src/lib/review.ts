import { displayTitle, listLectures, type SavedLecture } from './lectures'
import { sectionHeading } from './pdf'
import type { SectionStudy } from './study'

/**
 * مراجعة المادة كلها في ملف واحد: one document for the whole subject.
 *
 * The material is already on his device - every pack he paid to generate - and the
 * night before a paper he does not want to open twelve sections one at a time. This
 * collects what the packs actually hold into one printable document, in the order of
 * his lectures, with a contents list that counts what each part carries.
 *
 * Nothing here is written for the file. Every line is a line of a pack he already
 * has, because a review document that invents a sentence is the one thing he would
 * trust without checking.
 */
export interface ReviewSection {
  lectureId: string
  lectureTitle: string
  sectionId: string
  sectionTitle: string
  summary: string
  keyPoints: string[]
  examPrediction: string[]
  practical: string[]
  tables: Array<{ title: string; columns: string[]; rows: string[][] }>
  /** How many parts the pack holds, for the contents line. */
  counts: { points: number; questions: number; cards: number; tables: number; exam: number }
  /** The section has no pack yet: it is listed as missing, never printed as empty. */
  missing: boolean
}

export interface ReviewDocument {
  lectures: Array<{ lectureId: string; lectureTitle: string; sections: ReviewSection[] }>
  /** Lectures whose record carries no parts at all: named, never silently dropped. */
  lecturesWithoutParts: string[]
  included: number
  missing: number
  total: number
}

/**
 * A pack with no procedure carries one sentence saying so instead of an empty list.
 * That sentence is not material to review, so it is the one thing filtered out here.
 */
const NOT_A_PROCEDURE = /(تقنية عملية|ليس\s*جزء\s*عملي|لا يوجد جزء عملي|no practical)/i

function hasContent(study: SectionStudy | undefined): boolean {
  if (!study) return false
  return Boolean(
    String(study.summary ?? '').trim() ||
      (study.keyPoints ?? []).length ||
      (study.examPrediction ?? []).length ||
      (study.practical ?? []).length ||
      (study.tables ?? []).length,
  )
}

export function buildReview(lectures: SavedLecture[], onlyIds?: Set<string>): ReviewDocument {
  const doc: ReviewDocument = { lectures: [], lecturesWithoutParts: [], included: 0, missing: 0, total: 0 }
  for (const lecture of lectures) {
    const lectureTitle = displayTitle(lecture)
    const sections: ReviewSection[] = []
    for (const section of lecture.sections ?? []) {
      if (onlyIds && !onlyIds.has(section.id)) continue
      const pack = lecture.packs?.[section.id]
      const study = pack?.study
      const title = sectionHeading(section, (lecture.sections ?? []).findIndex((item) => item.id === section.id))
      const present = hasContent(study)
      doc.total += 1
      if (present) doc.included += 1
      else doc.missing += 1
      sections.push({
        lectureId: lecture.id,
        lectureTitle,
        sectionId: section.id,
        sectionTitle: title,
        summary: present ? String(study?.summary ?? '').trim() : '',
        keyPoints: present ? (study?.keyPoints ?? []).filter((point) => String(point ?? '').trim().length > 12) : [],
        examPrediction: present ? (study?.examPrediction ?? []).filter((item) => String(item ?? '').trim().length > 8) : [],
        practical: present
          ? (study?.practical ?? [])
              .filter((item) => String(item ?? '').trim().length > 8)
              .filter((item) => !NOT_A_PROCEDURE.test(String(item)))
          : [],
        tables: present
          ? (study?.tables ?? []).filter((table) => (table?.columns ?? []).length >= 2 && (table?.rows ?? []).length >= 1)
          : [],
        counts: {
          points: present ? (study?.keyPoints ?? []).length : 0,
          questions: present ? (study?.questions ?? []).length : 0,
          cards: present ? (study?.flashcards ?? []).length : 0,
          tables: present ? (study?.tables ?? []).length : 0,
          exam: present ? (study?.examPrediction ?? []).length : 0,
        },
        missing: !present,
      })
    }
    if (sections.length) doc.lectures.push({ lectureId: lecture.id, lectureTitle, sections })
    else doc.lecturesWithoutParts.push(lectureTitle)
  }
  // The same lecture uploaded more than once leaves several records under one
  // title - twelve of them on his device, each with the same part and nothing in
  // it, so the contents printed that line twelve times. One title is one lecture
  // in a review document: the parts are merged and a part that exists anywhere is
  // the one kept.
  const merged: typeof doc.lectures = []
  for (const lecture of doc.lectures) {
    const same = merged.find((entry) => entry.lectureTitle === lecture.lectureTitle)
    if (!same) {
      merged.push({ ...lecture, sections: [...lecture.sections] })
      continue
    }
    for (const section of lecture.sections) {
      const existing = same.sections.find((entry) => entry.sectionTitle === section.sectionTitle)
      if (!existing) {
        same.sections.push(section)
        continue
      }
      if (existing.missing && !section.missing) {
        const index = same.sections.indexOf(existing)
        same.sections[index] = section
      }
    }
  }
  doc.lectures = merged
  doc.lecturesWithoutParts = Array.from(new Set(doc.lecturesWithoutParts))
  // Counted after the merge, so twelve copies of one empty part read as one.
  doc.total = doc.lectures.reduce((count, lecture) => count + lecture.sections.length, 0)
  doc.included = doc.lectures.reduce(
    (count, lecture) => count + lecture.sections.filter((section) => !section.missing).length,
    0,
  )
  doc.missing = doc.total - doc.included
  return doc
}

export async function loadReview(onlyIds?: Set<string>): Promise<ReviewDocument> {
  return buildReview(await listLectures(), onlyIds)
}

/** The whole document as text, for a file he can carry or paste. */
export function reviewToMarkdown(doc: ReviewDocument, lang: 'ar' | 'en'): string {
  const lines: string[] = []
  lines.push(lang === 'ar' ? '# مراجعة المادة في ملف واحد' : '# The whole subject in one file')
  for (const title of doc.lecturesWithoutParts) {
    lines.push('', `## ${title}`, '', lang === 'ar' ? '_مفيش أجزاء متولدة من المحاضرة دي لسه._' : '_No parts generated for this lecture yet._')
  }
  for (const lecture of doc.lectures) {
    lines.push('', `## ${lecture.lectureTitle}`)
    for (const section of lecture.sections) {
      if (section.missing) continue
      lines.push('', `### ${section.sectionTitle}`)
      if (section.summary) lines.push('', section.summary)
      if (section.keyPoints.length) {
        lines.push('')
        for (const point of section.keyPoints) lines.push(`- ${point}`)
      }
      if (section.practical.length) {
        lines.push('', lang === 'ar' ? '**العملي**' : '**Practical**')
        section.practical.forEach((step, index) => lines.push(`${index + 1}. ${step}`))
      }
      for (const table of section.tables) {
        if (table.title) lines.push('', `**${table.title}**`)
        lines.push('', `| ${table.columns.join(' | ')} |`, `| ${table.columns.map(() => '---').join(' | ')} |`)
        for (const row of table.rows) lines.push(`| ${row.join(' | ')} |`)
      }
      if (section.examPrediction.length) {
        lines.push('', lang === 'ar' ? '**متوقع في الامتحان**' : '**Expected in the exam**')
        for (const item of section.examPrediction) lines.push(`- ${item}`)
      }
    }
  }
  return lines.join('\n')
}
