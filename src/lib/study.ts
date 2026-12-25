/**
 * Lecture section -> study pack.
 *
 * One model call per section, strict JSON back. The prompt carries the house
 * style the student asked for: explanation in Egyptian Arabic, every medical
 * term left in English, nothing invented beyond the section text.
 */
import { aiChat, hasModel, type AiUsage } from './ai'
import type { PdfSection } from './pdf'

export interface StudyQuestion {
  stem: string
  options: string[]
  answer: number
  whyRight: string
  whyWrong: string[]
}

export interface ComparisonTable {
  title: string
  columns: string[]
  rows: string[][]
}

export interface Flashcard {
  front: string
  back: string
}

export interface MindMapNode {
  label: string
  children: string[]
}

export interface SectionStudy {
  summary: string
  keyPoints: string[]
  practical: string[]
  questions: StudyQuestion[]
  examPrediction: string[]
  tables: ComparisonTable[]
  flashcards: Flashcard[]
  mindMap: MindMapNode[]
  spokenSummary: string
}

export interface StudyResult {
  sectionId: string
  title: string
  study: SectionStudy
  usage: AiUsage
}

const MAX_SECTION_CHARS = 14000

export const SYSTEM_PROMPT = `You are a physical therapy professor writing study material for a 5th-year PT student at Badr University in Cairo.

Rules you never break:
- Work only from the section text you are given. If something is not in the text, leave it out. Never invent numbers, values, or references.
- Explanation language: Egyptian colloquial Arabic. Every medical or anatomical term stays in English, exactly as written (Rotator cuff, Supraspinatus, Dermatome, MMT, SLR...). Do not translate or Arabise terms.
- Do not mix languages inside one line: an English term sits on its own inside the Arabic sentence.
- Be dense and exam-focused. No filler, no "in conclusion", no praise.

Answer with one JSON object and nothing else, no code fence, matching exactly this shape:
{
  "summary": "6-10 lines of Arabic explanation of the section",
  "keyPoints": ["8-14 short exam-ready points, Arabic with English terms"],
  "practical": ["only if the section is a practical technique: ordered steps, hand placement, sequence, what to tell the patient; else empty array"],
  "questions": [{"stem": "exam-style question", "options": ["a","b","c","d"], "answer": 0, "whyRight": "why this one is right", "whyWrong": ["why a is wrong","why b is wrong","why c is wrong"]}],
  "examPrediction": ["5-8 things most likely to be asked, as statements"],
  "tables": [{"title": "comparison title", "columns": ["c1","c2"], "rows": [["r1c1","r1c2"]]}],
  "flashcards": [{"front": "question", "back": "short answer"}],
  "mindMap": [{"label": "central node", "children": ["branch", "branch"]}],
  "spokenSummary": "60-90 second spoken summary in Egyptian Arabic for text-to-speech, no markdown, no lists"
}`

export function buildUserPrompt(section: PdfSection, lectureTitle: string, questionCount: number): string {
  const text = section.text.length > MAX_SECTION_CHARS ? `${section.text.slice(0, MAX_SECTION_CHARS)}\n[...truncated]` : section.text
  return `Lecture: ${lectureTitle}
Section: ${section.title}
Pages: ${section.pages.join(', ')}

Produce ${questionCount} multiple-choice questions with four options each.

SECTION TEXT:
${text}`
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function asStringArray(value: unknown, limit = 40): string[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => asString(item)).filter(Boolean).slice(0, limit)
}

/** Tolerant reader for the model's JSON: fences, prose around it, missing keys. */
export function parseStudyJson(raw: string): SectionStudy {
  const withoutFence = raw.replace(/```(?:json)?/gi, '').trim()
  const start = withoutFence.indexOf('{')
  const end = withoutFence.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('The model did not return JSON')
  let parsed: unknown
  try {
    parsed = JSON.parse(withoutFence.slice(start, end + 1))
  } catch {
    throw new Error('The model returned JSON that could not be read')
  }
  const root = (parsed ?? {}) as Record<string, unknown>

  const questions: StudyQuestion[] = Array.isArray(root.questions)
    ? root.questions
        .map((item) => {
          const q = (item ?? {}) as Record<string, unknown>
          const options = asStringArray(q.options, 6)
          const answerRaw = typeof q.answer === 'number' ? q.answer : Number(q.answer)
          return {
            stem: asString(q.stem),
            options,
            answer: Number.isFinite(answerRaw) ? answerRaw : 0,
            whyRight: asString(q.whyRight),
            whyWrong: asStringArray(q.whyWrong, 6),
          }
        })
        .filter((q) => q.stem && q.options.length >= 2)
        .map((q) => ({ ...q, answer: Math.min(Math.max(q.answer, 0), q.options.length - 1) }))
    : []

  const tables: ComparisonTable[] = Array.isArray(root.tables)
    ? root.tables
        .map((item) => {
          const t = (item ?? {}) as Record<string, unknown>
          const columns = asStringArray(t.columns, 8)
          const rows = Array.isArray(t.rows)
            ? t.rows.map((row) => asStringArray(row, 8)).filter((row) => row.length > 0)
            : []
          return { title: asString(t.title), columns, rows }
        })
        .filter((t) => t.title && t.columns.length > 0)
    : []

  const flashcards: Flashcard[] = Array.isArray(root.flashcards)
    ? root.flashcards
        .map((item) => {
          const c = (item ?? {}) as Record<string, unknown>
          return { front: asString(c.front), back: asString(c.back) }
        })
        .filter((c) => c.front && c.back)
    : []

  const mindMap: MindMapNode[] = Array.isArray(root.mindMap)
    ? root.mindMap
        .map((item) => {
          const n = (item ?? {}) as Record<string, unknown>
          return { label: asString(n.label), children: asStringArray(n.children, 12) }
        })
        .filter((n) => n.label)
    : []

  return {
    summary: asString(root.summary),
    keyPoints: asStringArray(root.keyPoints, 20),
    practical: asStringArray(root.practical, 30),
    questions,
    examPrediction: asStringArray(root.examPrediction, 15),
    tables,
    flashcards,
    mindMap,
    spokenSummary: asString(root.spokenSummary),
  }
}

export async function studySection(
  section: PdfSection,
  lectureTitle: string,
  options: { questionCount?: number; signal?: AbortSignal } = {},
): Promise<StudyResult> {
  if (!hasModel()) throw new Error('No model key saved on this device and no cloud proxy configured')
  const reply = await aiChat(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(section, lectureTitle, options.questionCount ?? 6) },
    ],
    { maxTokens: 8000, signal: options.signal },
  )
  return { sectionId: section.id, title: section.title, study: parseStudyJson(reply.text), usage: reply.usage }
}

const EXPLAIN_PROMPT = `You explain one line of a physical therapy lecture to a 5th-year PT student.
Answer in Egyptian colloquial Arabic, with every medical term left in English exactly as it appears.
Explain what the line means, why it matters clinically, and how it is usually asked in an exam.
Six lines maximum. No preamble, no markdown, no lists.`

/** Instant explanation of a single line or slide fragment, with the section as context. */
export async function explainLine(line: string, context: string): Promise<string> {
  if (!hasModel()) throw new Error('No model key saved on this device and no cloud proxy configured')
  const reply = await aiChat(
    [
      { role: 'system', content: EXPLAIN_PROMPT },
      { role: 'user', content: `Section context (use only for grounding):\n${context.slice(0, 4000)}\n\nLine to explain:\n${line}` },
    ],
    { maxTokens: 600, temperature: 0.3 },
  )
  return reply.text.trim()
}
