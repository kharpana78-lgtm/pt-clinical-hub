import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatWhen } from '../lib/when'
import { readerError } from '../lib/readerError'
import { useLang } from '../i18n/LanguageProvider'
import { runOverTime } from '../lib/runclock'
import { clearAiConfig, clearKeyFallback, readKeyFallback } from '../lib/ai'
import { LockedText } from '../i18n/termLock'
import sampleStudy from '../data/sample-study.json'

import { NoTextLayerError, extractPdf, sectionise, type ExtractedLecture, type PdfSection } from '../lib/pdf'
import { ocrPdf } from '../lib/ocr'
import { sectionHeading } from '../lib/pdf'
import { recordMistake } from '../lib/mistakes'
import { ALL_STUDY_PARTS, mergeRepair, sectionIsBlank, sectionIsMaterial, PROMPT_VERSION, estimateWork, explainLine, askLecture, mergeStudies, studySection, type SectionStudy, type StudyPart, partsPresent, weakPart, openIssuesFor, pairedReview, varyOptions } from '../lib/study'
import { deleteKV, getKV, saveItem, setKV } from '../lib/storage'
import { setUsageContext, usageLog } from '../lib/usage'
import {
  deleteLecture,
  lectureId,
  renameLecture,
  lectureRows,
  migrateLegacyLectures,
  repairStoredLectures,
  displayTitle,
  packIsComplete,
  packIsThin,
  readLecture,
  recordAttempt,
  savePack,
  writeLecture,
  type LectureRow,
  type SavedLecture,
  compactLectures,
  strictFor,
} from '../lib/lectures'
import { triggerDownload } from '../lib/download'
import { RedactionSettings } from './RedactionSettings'
import { summarizeLecture, summaryParts } from '../lib/lectureSummary'
import { bestArabicVoice, buildSpeakPlan, pickArabicVoices } from '../lib/speech'
import { Card, DownloadIcon, EmptyState, PrimaryButton, SecondaryButton, SectionHeading, SparkIcon, UploadIcon, cx, inputClass } from './ui'

interface FileMeta {
  id: string
  name: string
  size: number
}

const PART_LABELS: Array<{ id: StudyPart; key: string }> = [
  { id: 'summary', key: 'studySummary' },
  { id: 'points', key: 'studyKeyPoints' },
  { id: 'practical', key: 'studyPractical' },
  { id: 'questions', key: 'studyQuestions' },
  { id: 'exam', key: 'studyExam' },
  { id: 'tables', key: 'studyTables' },
  { id: 'cards', key: 'studyCards' },
  { id: 'map', key: 'studyMap' },
  { id: 'spoken', key: 'studySpoken' },
]

const sample = sampleStudy as unknown as SectionStudy & { _meta?: { note?: string } }

/**
 * The lane that wrote the last part of this run, read from the answers themselves.
 *
 * The record used to name `usage.model`, which is whatever the last call reported
 * and, on a run that ended in failures, was the label the page asked with - a pack
 * of free answers came out stamped "arena-router", the paid route. Nothing was
 * charged, but a record that reads like money was spent is worse than no record.
 * `models` holds "provider · model" per answered part, so the first half of the
 * last entry is the lane that actually answered.
 */
function answeredLane(result: { models?: string[]; usage?: { model?: string; provider?: string } }): string | undefined {
  const answered = (result.models ?? []).filter(Boolean)
  const last = answered[answered.length - 1]
  const lane = last ? last.split(' · ')[0] : ''
  return lane || undefined
}

type Tab = 'summary' | 'points' | 'practical' | 'questions' | 'exam' | 'tables' | 'cards' | 'map' | 'spoken'

/**
 * The function names a part in English ("tables", "key points"), and the banner
 * printed that straight onto an Arabic page. The tab labels are the Arabic names,
 * so the banner borrows them instead of inventing a second vocabulary.
 */
/** The function's English label for each part, so both vocabularies land in one list. */
const PART_LABEL: Record<string, string> = {
  summary: 'summary',
  points: 'key points',
  practical: 'practical points',
  questions: 'questions',
  exam: 'exam predictions',
  tables: 'tables',
  cards: 'flashcards',
  map: 'mind map',
  spoken: 'spoken summary',
}

const ISSUE_TO_TAB: Record<string, string> = {
  summary: 'summary',
  'key points': 'points',
  'practical points': 'practical',
  questions: 'questions',
  'exam predictions': 'exam',
  tables: 'tables',
  flashcards: 'cards',
  'mind map': 'map',
  'spoken summary': 'spoken',
}

// A label the function wrote as a part id ("keyPoints") is the same defect as an
// English id inside an Arabic sentence: the page has a name for that part, and it
// is not the code's spelling of it.
const PART_ALIASES: Record<string, string> = {
  keypoints: 'points',
  examprediction: 'exam',
  flashcard: 'cards',
  flashcards: 'cards',
  mindmap: 'map',
  spokensummary: 'spoken',
  practicalpoints: 'practical',
}

const PART_NAME_KEYS: Record<string, string> = {
  summary: 'studySummary',
  points: 'studyKeyPoints',
  practical: 'studyPractical',
  questions: 'studyQuestions',
  exam: 'studyExam',
  tables: 'studyTables',
  cards: 'studyCards',
  map: 'studyMindMap',
  spoken: 'studySpoken',
}

/** Any spelling of a part - id, the function's label, a camelCase variant - to its tab id. */
function partTab(label: string): string | undefined {
  const key = String(label).toLowerCase().replace(/[^a-z]/g, '')
  const direct = Object.prototype.hasOwnProperty.call(PART_NAME_KEYS, key) ? key : undefined
  return ISSUE_TO_TAB[label] ?? PART_ALIASES[key] ?? direct
}

/** The name this page shows for a part, in the reader's language. Never the id. */
function partName(label: string, t: (key: never) => string, _lang: string): string {
  const tab = partTab(label)
  const key = tab ? PART_NAME_KEYS[tab] : undefined
  return key ? t(key as never) : label
}

/** Titles saved before the parser cleaned them keep their bullets and fragments. */
function cleanTitle(title: string, index?: number, text?: string): string {
  // A section the splitter opened on a page boundary is stored as "Page 1", and
  // that was the name he read in the list. Its own first heading is its name.
  return sectionHeading({ title: String(title ?? '').replace(/^#{1,6}\s*/, ''), text }, index)
}

export function StudyView() {
  const { t, lang } = useLang()
  const [lecture, setLecture] = useState<SavedLecture | null>(null)
  const [pending, setPending] = useState<ExtractedLecture | null>(null)
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [studies, setStudies] = useState<Record<string, SectionStudy>>({})
  const [busy, setBusy] = useState<string>('')
  const [progress, setProgress] = useState<string>('')
  const [parts, setParts] = useState<StudyPart[]>(ALL_STUDY_PARTS)
  const [practiceOn, setPracticeOn] = useState(false)
  const [practice, setPractice] = useState<Record<number, number>>({})
  const [scanned, setScanned] = useState<{ file: File; pages: number } | null>(null)
  const [error, setError] = useState('')
  // The model that writes the pack is served from the backend. Until that is
  // live, a failed generation is a state to explain, not an error to shout.
  const [unavailable, setUnavailable] = useState(false)
  const [failure, setFailure] = useState('')
  // Sections whose panel is showing a half-finished pack. Without this the panel
  // looks exactly like a saved one, and closing the tab loses it silently.
  const [partials, setPartials] = useState<Record<string, boolean>>({})
  // A saved key that could not answer, and the proxy took over. He has no other
  // way to see or remove that key: the settings screen that wrote it is gone.
  const [keyFallback, setKeyFallback] = useState<{ at: number; reason: string } | null>(null)
  const [fileMeta, setFileMeta] = useState<FileMeta | null>(null)
  const [rows, setRows] = useState<LectureRow[]>([])
  // The rename field. One row at a time, and the draft lives here so a re-render
  // of the list cannot wipe what he is typing.
  const [autoFill, setAutoFill] = useState('')
  const autoFilledRef = useRef('')
  // A pack that stopped half-built leaves a marker. It is what turns "press generate
  // again from the start" into "continue from the four parts that are missing", and
  // it survives a reload because the pool comes back on its own schedule, not ours.
  const resumeKey = (lectureId: string, sectionId: string) => `study.resume:${lectureId}:${sectionId}`
  const RESUME_AFTER_MS = 3 * 60_000
  // A run that ends with parts still missing leaves ONE marker for the next open to
  // pick up, whether it saved a partial pack or died on an error. It used to be
  // written only on the partial-save path, so a run that failed outright spent the
  // old marker and left none: the pack was stranded with no retry and no sentence.
  // Every ending now goes through here, and the count is what bounds it.
  // ONE place turns a part id, or the function's own label for a part, into the
  // name this page shows. Every card and every status line goes through it.
  const partNames = (ids: string[]) => ids.map((id) => partName(id, t, lang)).join(lang === 'ar' ? '، ' : ', ')
  const noteShortfall = async (
    lectureId: string,
    section: PdfSection,
    pack: Parameters<typeof strictFor>[0] | undefined,
  ): Promise<{ missing: string[]; tries: number } | null> => {
    const held = new Set(partsPresent(pack?.study, section.text, pack?.asked ?? [], strictFor(pack)))
    const missing = ALL_STUDY_PARTS.filter((part) => !held.has(part))
    if (!missing.length) {
      await deleteKV(resumeKey(lectureId, section.id)).catch(() => undefined)
      return null
    }
    const previous = await getKV<{ tries?: number } | null>(resumeKey(lectureId, section.id), null)
    const tries = Math.min(3, (previous?.tries ?? 0) + 1)
    await setKV(resumeKey(lectureId, section.id), { parts: missing, at: Date.now(), tries })
    return { missing, tries }
  }
  const [summaryBusy, setSummaryBusy] = useState(false)
  const [summaryError, setSummaryError] = useState('')
  const [editingTitle, setEditingTitle] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [tab, setTab] = useState<Tab>('summary')
  const [openSection, setOpenSection] = useState<string>('')
  const [line, setLine] = useState('')
  const [explaining, setExplaining] = useState(false)
  // The per-lecture question: the thing a student asks in the hall, answered from
  // this lecture's own words rather than from the open web.
  const [askText, setAskText] = useState('')
  const [askAnswer, setAskAnswer] = useState('')
  const [asking, setAsking] = useState(false)
  const [explanation, setExplanation] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const anchorRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    void (async () => {
      // Lectures saved by the first version of this page are moved into one
      // object per lecture before anything is listed, so nothing already saved
      // disappears when the store changes shape.
      await migrateLegacyLectures()
      // One title is one record: duplicates from re-uploads and the empty copies
      // left by a lost file are folded before anything is listed. A record holding
      // content is never folded away.
      await compactLectures()
      // The splitter fix has to reach lectures saved before it existed.
      await repairStoredLectures()
      setKeyFallback(readKeyFallback())
      setRows(await lectureRows())
    })()
  }, [refresh])

  const persist = useCallback(async (next: SavedLecture) => {
    const saved = await writeLecture(next)
    setLecture(saved)
    setRows(await lectureRows())
    return saved
  }, [])

  const openLecture = useCallback(async (id: string) => {
    const found = await readLecture(id)
    if (!found) return
    const opened = await writeLecture({ ...found, openedAt: Date.now() })
    setLecture(opened)
    setStudies(Object.fromEntries(Object.entries(opened.packs).map(([sectionId, pack]) => [sectionId, pack.study])))
    setPartials({})
    const next = opened.sections.find((section) => !opened.packs[section.id]) ?? opened.sections[0]
    setOpenSection(next?.id ?? '')
    // Nothing is selected on purpose: opening a lecture must not queue any work.
    setSelected({})
    setFailure('')
    setUnavailable(false)
    setPending(null)
    setRefresh((value) => value + 1)
  }, [])

  // Renaming touches the name and nothing else: the same record comes back with
  // its sections, packs and attempts, so the list, the review page and the oral
  // page all read the new name without a single part being regenerated.
  const saveTitle = async (id: string) => {
    const name = draftTitle.trim()
    if (!name) return
    const saved = await renameLecture(id, name)
    setEditingTitle(null)
    setDraftTitle('')
    setRows(await lectureRows())
    if (saved && lecture?.id === id) setLecture(saved)
  }

  // What the whole-lecture summary can be written from, and what is still missing.
  const summarySource = useMemo(
    () => (lecture ? summaryParts(lecture) : { ready: [], missing: [] as string[] }),
    [lecture],
  )

  /**
   * One request, one document. The part summaries stay exactly where they are: this
   * writes a new field beside them, so nothing he already reads is replaced.
   */
  const buildLectureSummary = async () => {
    if (!lecture || summaryBusy) return
    setSummaryBusy(true)
    setSummaryError('')
    try {
      const summary = await summarizeLecture(lecture)
      const saved = await writeLecture({ ...lecture, summary })
      setLecture(saved)
      setRows(await lectureRows())
    } catch (error) {
      setSummaryError(readerError(error, lang))
    } finally {
      setSummaryBusy(false)
    }
  }

  const removeLecture = useCallback(
    async (row: LectureRow) => {
      const question = lang === 'ar' ? `تحذف محاضرة «${row.title}» وكل ما تولّد منها؟` : `Delete “${row.title}” and everything generated from it?`
      if (!window.confirm(question)) return
      await deleteLecture(row.id)
      if (lecture?.id === row.id) {
        setLecture(null)
        setStudies({})
        setOpenSection('')
      }
      setRows(await lectureRows())
    },
    [lang, lecture?.id],
  )

  const runOcr = async () => {
    if (!scanned) return
    setError('')
    setBusy('extract')
    try {
      const pages = await ocrPdf(scanned.file, {
        onProgress: (progress) =>
          setProgress(
            progress.phase === 'init'
              ? t('studyScannedPreparing')
              : `${progress.page}/${progress.total}${progress.phase === 'read' ? ' · OCR' : ''}`,
          ),
      })
      const sections = sectionise(pages)
      if (!sections.length) throw new Error(t('studyScannedEmpty'))
      // OCR runs over every page, so a page that comes out of it still empty is a
      // page with nothing to read: the same warning applies after OCR as before it.
      const emptyAfterOcr = pages.filter((page) => page.text.replace(/\s/g, '').length < 20).map((page) => page.page)
      setPending({
        pageCount: pages.length,
        pages,
        sections,
        textPages: pages.length - emptyAfterOcr.length,
        blankPages: emptyAfterOcr,
      })
      setSelected(Object.fromEntries(sections.map((section) => [section.id, true])))
      setScanned(null)
    } catch (err) {
      setError(readerError(err, lang))
    } finally {
      setBusy('')
      setProgress('')
    }
  }

  const onFile = async (file: File) => {
    setError('')
    setFailure('')
    setBusy('extract')
    try {
      // The lecture is identified by its own bytes, so uploading the same deck
      // again opens what is already saved against it instead of starting over.
      const id = await lectureId(await file.arrayBuffer())
      setFileMeta({ id, name: file.name, size: file.size })
      const extracted = await extractPdf(file, {
        onProgress: (page, total) => setProgress(`${page}/${total}`),
      })
      setPending(extracted)
      // Nothing is preselected: a 19-page deck must not queue nineteen sections
      // because the reader pressed upload.
      setSelected({})
    } catch (err) {
      if (err instanceof NoTextLayerError) {
        setScanned({ file, pages: err.pageCount })
        setError('')
      } else {
        setError(readerError(err, lang))
      }
    } finally {
      setBusy('')
    }
  }

  const startFromPending = async () => {
    if (!pending) return
    const id = fileMeta?.id ?? (await lectureId(new TextEncoder().encode(pending.sections.map((section) => section.text).join('\n')).buffer as ArrayBuffer))
    const existing = await readLecture(id)
    const sections = pending.sections
    const created: SavedLecture = existing
      ? {
          ...existing,
          sections,
          textPages: pending.textPages,
          blankPages: pending.blankPages,
          updatedAt: Date.now(),
          openedAt: Date.now(),
        }
      : {
          id,
          // The file name is a better name than a section heading that happens to
          // be first: it is what he called the lecture when he saved it.
          title: (fileMeta?.name ?? '').replace(/\.pdf$/i, '').slice(0, 80) || sections[0]?.title?.slice(0, 80) || t('studyUntitled'),
          fileName: fileMeta?.name ?? '',
          sizeBytes: fileMeta?.size ?? 0,
          pageCount: pending.pageCount,
          textPages: pending.textPages,
          blankPages: pending.blankPages,
          charCount: sections.reduce((sum, section) => sum + section.text.length, 0),
          sectionCount: sections.length,
          partCount: sections.reduce((sum, section) => sum + estimateWork(section).chunks, 0),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          openedAt: Date.now(),
          sections,
          packs: {},
          attempts: {},
        }
    const saved = await persist(created)
    setPending(null)
    setSelected({})
    const next = saved.sections.find((section) => !saved.packs[section.id]) ?? saved.sections[0]
    setOpenSection(next?.id ?? '')
    setStudies(Object.fromEntries(Object.entries(saved.packs).map(([sectionId, pack]) => [sectionId, pack.study])))
    await saveItem({
      folderId: '',
      title: saved.title,
      source: t('studyLecture'),
      kind: 'lecture',
    })
  }

  // Set when a run was cut off by the connection. The effect below resumes it
  // when the page is visible again, once per cut, so a locked phone does not
  // cost him the section he already paid for.
  const resumeRef = useRef<{ sectionId: string; parts: string[]; tried: boolean } | null>(null)

  /**
   * @param overrides.sectionId fill exactly this section
   * @param overrides.parts     ask for exactly these parts
   * @param overrides.silent    this is the page repairing itself, not a press
   */
  const generate = async (overrides: { sectionId?: string; parts?: StudyPart[]; silent?: boolean } = {}) => {
    if (!lecture) return
    setError('')
    setFailure('')
    setUnavailable(false)
    const askPartsBase = overrides.parts ?? parts
    const chosen = overrides.sectionId
      ? lecture.sections.filter((section) => section.id === overrides.sectionId)
      : lecture.sections.filter((section) => selected[section.id])
    // ONE PRESS COVERS THE WHOLE LECTURE. It used to fill only the section whose
    // tab was open, so a six-part lecture needed six presses and the list sat at
    // 1/6 with nothing on the page saying why - he would have had to work that out
    // on his first real deck. Ticking parts still narrows what is asked for inside
    // each section, and the cost line under the button prices the whole press
    // before he makes it.
    // The run's own clock, set ONCE here, before any guard reads it. The first version
    // of this declared it as zero and guarded with Date.now() - 0 > four minutes,
    // which is true on the first iteration, so every press was refused by the page
    // before a single request went out. A start time is set when the run starts, and
    // the guard below is a function of the time since it.
    const runStartedAt = Date.now()
    // The wall lives in one tested place: a clock that never started is a run with
    // its whole wall ahead of it, never a run that is over.
    const overTime = () => runOverTime(runStartedAt)
    let targets = chosen.length ? chosen : lecture.sections
    // A stray page is not a section: it has no material to ask nine parts about,
    // and offering it a pack spends requests on nothing.
    targets = targets.filter((section) => sectionIsMaterial(section.text))
    if (!targets.length) {
      setError(t('studySectionTooShort'))
      return
    }
    // A whole 121-page deck is ~276 requests and more than half the day's
    // allowance. That is allowed, but never without being asked in a sentence that
    // carries the number.
    const planned = targets.reduce((sum, section) => sum + estimateWork(section, askPartsBase).tasks, 0)
    if (planned > 150 && targets.length > 1 && !overrides.sectionId) {
      const message =
        lang === 'ar'
          ? `ده هيستهلك حوالي ${planned} طلب لكل أجزاء المحاضرة، وهو أكتر من نص حصة اليوم. تحب تولّد الجزء المفتوح بس (${estimateWork(lecture.sections.find((section) => section.id === openSection) ?? targets[0], parts).tasks} طلب)؟`
          : `This will spend about ${planned} requests, more than half the daily allowance. Generate only the open section instead (${estimateWork(targets[0], parts).tasks} requests)?`
      if (window.confirm(message)) {
        const openOnly = lecture.sections.find((section) => section.id === openSection)
        targets = openOnly ? [openOnly] : targets.slice(0, 1)
      }
    }
    const failed: string[] = []
    let current = lecture
    for (const [position, section] of targets.entries()) {
      // A section that already holds some parts asks only for the ones it is
      // missing. Without this a half-generated section re-ran the same ask, hit the
      // same cache and returned the same partial for free, forever.
      // A pack written by a different prompt is not a source of parts: the
      // instructions changed, so its parts were not asked the same question. It
      // is treated as absent, which is why a prompt change regenerates a section.
      const prior = lecture.packs[section.id]
      const priorUsable = prior && prior.promptVersion === PROMPT_VERSION ? prior : null
      const held = new Set(partsPresent(priorUsable?.study, section.text, priorUsable?.asked ?? [], strictFor(priorUsable)))
      const missing = askPartsBase.filter((part) => !held.has(part))
      const askParts = missing.length ? missing : askPartsBase
      if (held.size && !missing.length) {
        failed.push(`${section.title}: ${t('studyNothingMissing')}`)
        continue
      }
      setBusy(section.id)
      setProgress(`${position + 1}/${targets.length}`)
      // One press has a wall of its own: the per-request caps cannot promise anything
      // about a run of nine sections, and the tester watched a five-minute spinner with
      // no request in flight. Past this, the run stops STARTING new sections, keeps
      // everything that landed, and says so. It is checked before the work, never
      // instead of it, and it is false on the first section of a fresh run.
      if (overTime()) {
        failed.push(`${section.title}: ${t('studyRunStopped')}`)
        break
      }
      const work = estimateWork(section, askParts)
      // The deadline is sized to the work instead of a flat 150 seconds: one
      // request per chunk per pair of parts, at the 30-90 seconds a request takes.
      // Answers already paid for are kept per chunk, so a timeout resumes.
      const budgetMs = Math.max(150000, Math.ceil(work.tasks / 2) * 95000 + 30000)
      const deadline = new AbortController()
      let timer = setTimeout(() => deadline.abort(), budgetMs)
      const stop = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), budgetMs)
      })
      setUsageContext({ lectureId: current.id, sectionId: section.id })
      const before = (await usageLog()).length
      // The log is capped, so an index is not a stable mark: entries fall off the
      // front and `.slice(before)` starts returning nothing. The press's own start
      // time is the mark that cannot drift.
      const pressStartedAt = Date.now()
      try {
        const result = await Promise.race([studySection(section as PdfSection, current.title, {
          signal: deadline.signal,
          parts: askParts,
          onPart: (partial) => {
            setStudies((now) => ({ ...now, [section.id]: partial }))
            setPartials((now) => ({ ...now, [section.id]: true }))
            setOpenSection(section.id)
          },
          onProgress: (step) => {
            const part = step.parts > 1 ? ` · ${step.part}/${step.parts}` : ''
            const retry = step.retrying ? ` · ${t('studyRetrying')}` : ''
            setProgress(`${position + 1}/${targets.length}${part}${retry}`)
          },
        }), stop])
        clearTimeout(timer)
        // What actually answered, from the one instrument that records every call.
        // The pack used to name its lane from the run's own answer object, and that
        // object could carry a name the usage log had no successful row for - a pack
        // of free answers stamped with the paid route. The log is the fact; the
        // record now names the lanes the log says answered, and when there is more
        // than one it names them all instead of picking the most expensive one.
        const answeredRows = (await usageLog()).filter((row) => row.ok && row.at >= pressStartedAt)
        const answeredLanes = Array.from(
          new Set(answeredRows.map((row) => [row.provider, row.model].filter(Boolean).join(' · ')).filter(Boolean)),
        )
        const lastAnswered = answeredRows[answeredRows.length - 1]
        // The new parts are merged with what the section already held, not written
        // over them. A run that asks only for the one missing part used to replace
        // a pack of eight with a pack of one, which loses work he already paid for.
        // A repair replaces the part it asked for and leaves the rest exactly as it
        // was. It is not a merge: unioning lists grew a section's key points from
        // fourteen to twenty-four on one repair, and treating an older-prompt pack
        // as absent deleted eight paid parts on another. Neither may happen again.
        const mergedStudy = prior?.study ? mergeRepair(prior.study, result.study, askParts) : result.study
        const saved = await savePack(current, section.id, {
          study: mergedStudy,
          // What the pack holds, not what was asked for.
          // The function's verdict on each part, unioned with what the pack holds.
          // Asked for, or holding something: a part this run never asked for is
          // not "delivered" just because it is empty. That is how a points-only run
          // recorded العملي as delivered with nothing in it.
          parts: Array.from(
            new Set([
              ...partsPresent(mergedStudy, section.text, Array.from(new Set([...(prior?.asked ?? []), ...askParts])), true),
              ...(result.delivered ?? []),
            ]),
          ) as StudyPart[],
          // What this run actually asked for, so a deliberately small pack is not
          // judged thin by the parts it never requested.
          // What the section as a whole should hold: the parts already there plus
          // the ones this run asked for.
          asked: Array.from(
            new Set([...partsPresent(prior?.study, section.text, prior?.asked ?? [], strictFor(prior)), ...askParts]),
          ),
          promptVersion: PROMPT_VERSION,
          createdAt: Date.now(),
          // The size the pack was written at, so the floor can be recomputed exactly.
          chars: section.text.replace(/\s/g, '').length,
          // Every run's answered calls for this section, added up. It was this
          // run's spend, so a student who generated in two passes - points first,
          // the rest after - was shown less than he spent on the section.
          requests: (prior?.requests ?? 0) + (result.requests ?? work.tasks),
          model: lastAnswered?.provider || answeredLane(result) || result.usage?.model,
          provider: lastAnswered?.provider ?? result.usage?.provider ?? answeredLane(result),
          models: answeredLanes.length ? answeredLanes : result.models,
          flagged: result.flagged,
          issues: result.issues,
          costUsd: result.usage?.cost ?? null,
          droppedQuestions: result.droppedQuestions ?? 0,
          tokens: { prompt: result.usage?.promptTokens, completion: result.usage?.completionTokens },
        })
        // A part the pack claims but that fails its own check is not delivered: it
        // is named missing, so the marker carries it and the next run asks for it
        // instead of leaving him to read an English mind map or a thinner deck.
        const priorPack = lecture.packs[section.id]
        const weak = saved.lecture.packs[section.id]
        const weakParts = (['map', 'cards'] as const).filter((part) =>
          weakPart(part, weak?.study, priorPack?.study?.flashcards?.length ?? 0),
        )
        if (weakParts.length) {
          const kept = (weak.parts ?? []).filter((part) => !weakParts.includes(part as never))
          const patched = { ...weak, parts: kept }
          current = await savePack(saved.lecture, section.id, patched).then((again) => again.lecture)
        } else {
          current = saved.lecture
        }
        setLecture(current)
        // The list counts finished packs, and it used to be refreshed only when the
        // whole press finished: a two-part lecture read "0/2" through the entire
        // first part and then jumped to 2/2. On a 121-page deck that is minutes of
        // a number that does not move while work is plainly happening.
        setRows(await lectureRows())
        // The page shows what the pack holds, not what this one run asked for.
        // Reading the run's own answer here is why a complete pack could render
        // with five chips marked ناقص: the record was whole and the screen was
        // showing the last request.
        setStudies((now) => ({ ...now, [section.id]: mergedStudy }))
        setPartials((now) => {
          const next = { ...now }
          delete next[section.id]
          return next
        })
        // Same rule: the section by the name the list shows. The kept-existing reason
        // is the function's English, so it is not put in front of the reader.
        if (saved.kept === 'kept-existing') failed.push(`${cleanTitle(section.title, undefined, section.text)}: ${t('studyPartialSaved')}`)
        // A pack that saved without all its parts says which ones are missing and
        // keeps the rest: the reader does not lose what was already paid for.
        if (result.incomplete) {
          const missingNow = ALL_STUDY_PARTS.filter((part) => !partsPresent(result.study, section.text, askParts, true).includes(part))
          // The marker says which parts are still owed. A run that stopped because
          // the free lanes were spent is not a failure to start over from.
          // Counted, not just timed: a pack that stops, resumes and stops again
          // would otherwise cycle until the pool recovered, which on a spent day
          // is all afternoon. Three tries, then the page says so and stops.
          const shortfall = missingNow.length ? await noteShortfall(current.id, section, saved.lecture.packs[section.id]) : null
          if (shortfall && shortfall.tries >= 3) {
            // Pushed into the run's own list, not set on its own: the end of the run
            // writes the list, so a sentence set here was overwritten by the summary
            // line and he never read it.
            failed.push(
              lang === 'ar'
                ? `الجزء ده وقف تلات مرات في نفس المكان، فمش هحاول تاني لوحدي. الأجزاء الناقصة: ${partNames(shortfall.missing)}. جرّب بعد شوية، أو ابعتلي وأنا أكمّله لما اللينكات ترجع.`
                : `This part stopped three times in the same place, so I will not retry it on my own. Still missing: ${partNames(shortfall.missing)}. Try later, or tell me and I will finish it when the lanes are back.`,
            )
          }
          failed.push(
            // The reader's line: the section under the name the list shows, the parts
            // by the page's names, and none of the function's English diagnostic -
            // that stays in the attempt record, where it is useful and unread.
            `${cleanTitle(section.title, undefined, section.text)}: ${t('studyPartialSaved')}${missingNow.length ? ` (${partNames(missingNow)})` : ''}`,
          )
        }
      } catch (err) {
        clearTimeout(timer)
        const raw = err instanceof Error ? err.message : 'failed'
        // The reason he reads is always a sentence in his language: the classifier
        // lives in one place so no diagnostic of the proxy's can reach the page.
        const dropped = /connection dropped|could not be reached|load failed|failed to fetch|network/i.test(raw)
        const reason = readerError(err, lang)
        // A run that died because the page went away should pick itself up when
        // the page comes back, once, without asking him to press generate again.
        resumeRef.current = dropped ? { sectionId: section.id, parts, tried: false } : null
        // A failure that spent requests has to say so: that is the number he cares
        // about most when something goes wrong.
        const spent = (await usageLog()).slice(before)
        const requests = spent.length
        const last = spent[spent.length - 1]
        failed.push(`${section.title}: ${reason}${requests ? ` — ${requests} ${t('studyRequests')}` : ''}`)
        current = await recordAttempt(current, section.id, reason, {
          requests,
          model: last?.model,
          provider: last?.provider,
          costUsd: last?.costUsd ?? null,
        })
        setLecture(current)
        // An error is an ending too. The parts already held stay held, so the marker
        // this leaves is what makes the next open continue instead of start over -
        // and what lets the three-try bound fire on the failure path, which is the
        // one a spent pool produces most often.
        const shortfall = await noteShortfall(current.id, section, current.packs[section.id])
        if (shortfall && shortfall.tries >= 3) {
          failed.push(
            lang === 'ar'
              ? `الجزء ده وقف تلات مرات في نفس المكان، فمش هحاول تاني لوحدي. الأجزاء الناقصة: ${partNames(shortfall.missing)}. جرّب بعد شوية، أو ابعتلي وأنا أكمّله لما اللينكات ترجع.`
              : `This part stopped three times in the same place, so I will not retry it on my own. Still missing: ${partNames(shortfall.missing)}. Try later, or tell me and I will finish it when the lanes are back.`,
          )
        }
      } finally {
        setBusy('')
      }
    }
    setBusy('')
    setProgress('')
    setUsageContext({})
    setRows(await lectureRows())
    if (failed.length) {
      setFailure(failed.join('\n'))
      setUnavailable(true)
    }
  }

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      const pending = resumeRef.current
      if (!pending || pending.tried) return
      pending.tried = true
      if (!busy && pending.sectionId === openSection) void generate()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  })

  // What the button will spend, before it is pressed: one request per chunk per
  // pair of parts. He should never be able to spend a day's allowance without
  // seeing the number first.
  // What the button will spend: the same missing-part list the run uses, so the
  // number cannot promise five requests for a section that has already paid for
  // three. The banner says the finished parts are free; the estimate has to agree.
  // A section under the floor is refused, so it is not offered a price: the page
  // said "too short to generate from" and, three lines lower, "press generate,
  // about 5 requests" in the same panel.
  const openTooShort = useMemo(() => {
    const section = lecture?.sections.find((item) => item.id === openSection)
    return Boolean(section) && !sectionIsMaterial(section?.text ?? '')
  }, [lecture, openSection])

  // Two different facts wear the same face: a page with nothing on it, and a page
  // with a heading and a few lines that is simply too short to build a pack from.
  // A photographed handout is the second kind, and calling it blank is wrong.
  const shortMessage = useMemo(() => {
    const section = lecture?.sections.find((item) => item.id === openSection)
    return sectionIsBlank(section?.text ?? '') ? t('studySectionTooShort') : t('studySectionShortPage')
  }, [lecture, openSection, t])

  const plannedRequests = useMemo(() => {
    if (!lecture) return 0
    const chosen = lecture.sections.filter((section) => selected[section.id])
    const targets = (chosen.length ? chosen : lecture.sections).filter(
      (section) => sectionIsMaterial(section.text),
    )
    return targets.reduce((sum, section) => {
      const held = new Set(
        partsPresent(lecture.packs[section.id]?.study, section.text, lecture.packs[section.id]?.asked ?? [], strictFor(lecture.packs[section.id])),
      )
      const missing = parts.filter((part) => !held.has(part))
      if (held.size && !missing.length) return sum
      return sum + estimateWork(section, missing.length ? missing : parts).tasks
    }, 0)
  }, [lecture, selected, openSection, parts])

  const currentStudy = lecture ? studies[openSection] : undefined
  const currentSection = lecture?.sections.find((s) => s.id === openSection)

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voiceName, setVoiceName] = useState<string>(() => {
    try {
      return localStorage.getItem('hub.voice') ?? ''
    } catch {
      return ''
    }
  })

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const load = () => setVoices(pickArabicVoices(window.speechSynthesis.getVoices()))
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])

  /**
   * Reads the summary that already exists - never a second model call. The best
   * installed Arabic voice speaks the Arabic phrases and an English voice takes
   * the medical terms, with a short pause between paragraphs.
   */
  const speak = (text: string, title: string) => {
    if (!('speechSynthesis' in window) || !text) return
    const synth = window.speechSynthesis
    synth.cancel()
    const arabic = bestArabicVoice(synth.getVoices(), voiceName)
    const english = synth.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('en')) ?? null
    const plan = buildSpeakPlan(title, text, lang === 'ar' ? 'ملخص الجزء:' : 'Summary of')
    const queue: SpeechSynthesisUtterance[] = []
    const push = (value: string, phraseLang: 'ar' | 'en') => {
      const utterance = new SpeechSynthesisUtterance(value)
      const voice = phraseLang === 'ar' ? arabic : english
      if (voice) utterance.voice = voice
      utterance.lang = voice?.lang ?? (phraseLang === 'ar' ? 'ar-EG' : 'en-GB')
      utterance.rate = 0.95
      utterance.pitch = 1
      queue.push(utterance)
    }
    push(plan.intro, lang === 'ar' ? 'ar' : 'en')
    for (const phrase of plan.phrases) {
      if (phrase.text) push(phrase.text, phrase.lang)
      if (phrase.pauseAfterMs > 200) push('. . .', phrase.lang)
    }
    for (const utterance of queue) synth.speak(utterance)
  }

  // The banner reads the pack against itself, so a saved pack from an older build
  // cannot name a part the reader is looking at on the same screen.
  const openIssues = useMemo(() => {
    const pack = lecture?.packs[openSection]
    if (!pack) return []
    const text = lecture?.sections.find((section) => section.id === openSection)?.text ?? ''
    const named = openIssuesFor(pack.study, pack.issues, text, pack.asked ?? [])
    // A part that was asked for and holds nothing is named here even when the
    // function did not call it short: "asked and empty" is the condition he named,
    // not "the lane said so".
    const present = new Set(partsPresent(pack.study, text, pack.asked ?? [], strictFor(pack)))
    // Every part the pack should hold, asked or not. The banner is the thing that
    // tells him to press generate, and it read the pack's own asked list - so a
    // pack generated with two of nine parts said nothing while seven chips read
    // ناقص. A part that was never asked is still a part that is missing.
    const expected = new Set<StudyPart>([...ALL_STUDY_PARTS, ...((pack.asked ?? []) as StudyPart[])])
    const missing = [...expected]
      .filter((part) => !present.has(part))
      .map((part) => (PART_LABEL[part] ?? part) as string)
    return Array.from(new Set([...named, ...missing]))
  }, [lecture, openSection])

  // The lines that carry a paired response, named for the reader. The check cannot
  // know which side is right - only the source page does - so it points at the
  // lines and says where to look. This is the Landau class of error: a fluent
  // summary that answers the question backwards.
  const pairLines = useMemo(() => {
    const pack = lecture?.packs[openSection]
    return pack ? pairedReview(pack.study) : []
  }, [lecture, openSection])

  // A saved pack with a hole in it is repaired when it is opened, not when someone
  // remembers to press. The hole is usually one part, which is one request, and the
  // page says what it is doing and what it costs while it does it. A bigger gap is
  // his decision: the button prices it and waits for the press.
  useEffect(() => {
    if (!lecture || !openSection || busy) return
    void (async () => {
    const section = lecture.sections.find((item) => item.id === openSection)
    const pack = lecture.packs[openSection]
    if (!section || !pack?.study) return
    const held = new Set(partsPresent(pack.study, section.text, pack.asked ?? [], strictFor(pack)))
    const missing = ALL_STUDY_PARTS.filter((part) => !held.has(part))
    if (!missing.length) {
      // Whole again: the marker has done its job.
      await deleteKV(resumeKey(lecture.id, section.id)).catch(() => undefined)
      return
    }
    const cost = estimateWork(section, missing).tasks
    // A hole of one or two parts is repaired on the spot: it is one request and the
    // reader is looking at the gap. A bigger hole is resumed only when a previous
    // run left a marker for it AND the backoff has passed, so a bad pool is not
    // hammered and the work is not thrown away either.
    const marker = await getKV<{ parts?: string[]; at?: number; tries?: number } | null>(resumeKey(lecture.id, section.id), null)
    // Three tries is the bound: past it the marker stays as a record of what is
    // missing and the page stops trying by itself.
    const resumable = Boolean(marker && marker.at && (marker.tries ?? 0) < 3 && Date.now() - marker.at >= RESUME_AFTER_MS)
    // Past the bound the marker is the record of what is still owed, and the page
    // says so every time it opens. Saying it only in the run that hit the bound
    // meant he read it once and never again, while the pack stayed half built.
    if (marker && (marker.tries ?? 0) >= 3) {
      const owed = partNames((marker.parts ?? []).length ? marker.parts! : (missing as string[]))
      setFailure(
        lang === 'ar'
          ? `الجزء ده وقف تلات مرات في نفس المكان، فمش هحاول تاني لوحدي. الأجزاء الناقصة: ${owed}. جرّب بعد شوية، أو ابعتلي وأنا أكمّله لما اللينكات ترجع.`
          : `This part stopped three times in the same place, so I will not retry it on my own. Still missing: ${owed}. Try later, or tell me and I will finish it when the lanes are back.`,
      )
      setUnavailable(true)
    }
    if (cost > 2 && !resumable) return
    const stamp = `${lecture.id}:${section.id}:${missing.join(',')}:${pack.createdAt}`
    if (autoFilledRef.current === stamp) return
    autoFilledRef.current = stamp
    // The tab labels are the Arabic names; the function's English labels are for
    // the banner. A line that said "(practical points)" on an Arabic page is the
    // same defect the banner had.
    const names = missing
      .map((part) => {
        const entry = PART_LABELS.find((item) => item.id === part)
        return entry ? t(entry.key as never) : part
      })
      .join(lang === 'ar' ? '، ' : ', ')
    setAutoFill(
      lang === 'ar'
        ? `الجزء ده محفوظ ناقص (${names}). بكمّله دلوقتي: ${cost} طلب.`
        : `This saved part is missing ${names}. Filling it now: ${cost} request.`,
    )
    // The marker is NOT deleted here. Deleting it before the run started the count
    // over from one every time, so the three-try bound could never be reached: a
    // resumed run that stopped short wrote a fresh marker with tries 1 again. The
    // run itself writes the marker when it ends short - new time, count + 1 - and
    // removes it when the pack is whole.
    void generate({ sectionId: section.id, parts: missing, silent: true }).finally(() => setAutoFill(''))
    })()
  }, [lecture, openSection, busy, lang])

  const tabs: Array<{ id: Tab; label: string; count: number; delivered: boolean }> = useMemo(() => {
    const study = currentStudy
    // Whether a part was answered is the function's verdict, not the item count.
    // A section that is not a technique answers the practical part with an empty
    // list on purpose, and that showed as ناقص on a pack the record called whole.
    const accepted = new Set<string>((openSection && lecture?.packs[openSection]?.parts) || [])
    const mark = (id: Tab) => accepted.has(id)
    return [
      { id: 'summary', label: t('studySummary'), count: study?.summary ? 1 : 0, delivered: mark('summary') },
      { id: 'points', label: t('studyKeyPoints'), count: study?.keyPoints.length ?? 0, delivered: mark('points') },
      { id: 'practical', label: t('studyPractical'), count: study?.practical.length ?? 0, delivered: mark('practical') },
      { id: 'questions', label: t('studyQuestions'), count: study?.questions.length ?? 0, delivered: mark('questions') },
      { id: 'exam', label: t('studyExam'), count: study?.examPrediction.length ?? 0, delivered: mark('exam') },
      { id: 'tables', label: t('studyTables'), count: study?.tables.length ?? 0, delivered: mark('tables') },
      { id: 'cards', label: t('studyCards'), count: study?.flashcards.length ?? 0, delivered: mark('cards') },
      { id: 'map', label: t('studyMindMap'), count: study?.mindMap.length ?? 0, delivered: mark('map') },
      { id: 'spoken', label: t('studySpoken'), count: study?.spokenSummary ? 1 : 0, delivered: mark('spoken') },
    ]
  }, [currentStudy, t, lecture, openSection])

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-ink">{t('studyTitle')}</h1>
          <p className="mt-1 max-w-[60ch] text-[13px] text-muted">{t('studyIntro')}</p>
        </div>
      </div>

      <Card className="mt-4 flex flex-wrap items-center justify-between gap-2 p-3">
        <p className="text-[12px] text-muted">{t('studySampleNote')}</p>
        <SecondaryButton
          className="!min-h-0 !py-1.5 text-[12px]"
          onClick={() => {
            setLecture({
              id: 'sample',
              title: t('studySampleTitle'),
              fileName: '',
              sizeBytes: 0,
              pageCount: 1,
              charCount: 0,
              sectionCount: 1,
              partCount: 1,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              openedAt: Date.now(),
              sections: [{ id: 's1', title: t('studySampleSection'), text: '', pages: [1] }],
              packs: { s1: { study: sample, parts: [], promptVersion: 'sample', createdAt: Date.now(), requests: 0, model: 'sample' } },
              attempts: {},
            })
            setStudies({ s1: sample })
            setOpenSection('s1')
          }}
        >
          {t('studySampleOpen')}
        </SecondaryButton>
      </Card>

      {keyFallback ? (
        <Card className="mt-4 border-warn p-3">
          <p className="text-[12.5px] font-semibold text-ink">{t('studyKeyFallbackTitle')}</p>
          <p className="mt-1 text-[11.5px] leading-5 text-inksoft">{t('studyKeyFallbackBody')}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <SecondaryButton
              className="!min-h-0 !py-1 text-[11px]"
              onClick={() => {
                clearAiConfig()
                clearKeyFallback()
                setKeyFallback(null)
              }}
            >
              {t('studyKeyFallbackClear')}
            </SecondaryButton>
            <span className="text-[10.5px] text-muted">{formatWhen(keyFallback.at, lang)}</span>
          </div>
        </Card>
      ) : null}

      {rows.length ? (
        <Card className="mt-4 p-3">
          <p className="text-[11px] font-semibold text-muted">{lang === 'ar' ? 'محاضراتك' : 'Your lectures'}</p>
          <ul className="mt-2 space-y-1">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1.5">
                {editingTitle === row.id ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <input
                      className={cx(inputClass, 'h-7 min-w-0 flex-1 text-[12px]')}
                      value={draftTitle}
                      autoFocus
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void saveTitle(row.id)
                        if (e.key === 'Escape') setEditingTitle(null)
                      }}
                    />
                    <button
                      type="button"
                      className="shrink-0 rounded-md border border-accent px-2 py-0.5 text-[11px] text-accent disabled:opacity-40"
                      onClick={() => void saveTitle(row.id)}
                      disabled={!draftTitle.trim()}
                    >
                      {t('studyRenameSave')}
                    </button>
                    <button type="button" className="shrink-0 text-[11px] text-muted" onClick={() => setEditingTitle(null)}>
                      {t('studyCancel')}
                    </button>
                  </div>
                ) : row.missing ? (
                  // The record is gone, so the parts are gone with it. A row that
                  // opened nothing when he pressed it looked like a broken page; it
                  // now says what happened and leaves only the delete.
                  <span className="flex min-w-0 flex-1 flex-col text-start">
                    <span className="truncate text-[12.5px] text-ink">{row.title}</span>
                    <span className="text-[10.5px] leading-4 text-warn">{t('studyRecordMissing')}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-start"
                    onClick={() => void openLecture(row.id)}
                  >
                    <span
                      className={cx(
                        'h-1.5 w-1.5 shrink-0 rounded-full',
                        row.asked ? (row.held === row.asked && row.partial === 0 ? 'bg-ok' : 'bg-warn') : row.ready ? 'bg-ok' : 'bg-line',
                      )}
                    />
                    <span className="truncate text-[12.5px] text-ink">{row.title}</span>
                    <span className="ms-auto shrink-0 text-[11px] text-muted">
                      {row.asked
                        ? `${row.held}/${row.asked} ${t('studyPartsUnit')}`
                        : `${row.ready}/${row.total}`}{' '}
                      {row.broken ? <span className="text-bad">{t('studyBrokenRow')}</span> : null}{' '}
                      · {row.pageCount} {t('studyPages')}
                    </span>
                  </button>
                )}
                {editingTitle === row.id ? null : (
                  <button
                    type="button"
                    className="shrink-0 text-[11px] text-inksoft hover:text-accent"
                    onClick={() => {
                      setEditingTitle(row.id)
                      setDraftTitle(row.title)
                    }}
                  >
                    {t('studyRename')}
                  </button>
                )}
                <button type="button" className="shrink-0 text-[11px] text-bad" onClick={() => void removeLecture(row)}>
                  {lang === 'ar' ? 'حذف' : 'Delete'}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <RedactionSettings />

      <Card className="mt-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void onFile(file)
                e.target.value = ''
              }}
            />
            <PrimaryButton className="!min-h-0 !py-2 text-[13px]" onClick={() => fileRef.current?.click()} disabled={busy === 'extract'}>
              <UploadIcon className="h-4 w-4" /> {busy === 'extract' ? t('studyExtracting') : t('studyUpload')}
            </PrimaryButton>
            <span className="text-[12px] text-muted">{t('studyUploadHint')}</span>
          </div>
          {error ? <p className="mt-2 text-[12px] text-bad">{error}</p> : null}
          {scanned ? (
            <div className="mt-3 rounded-xl border border-line bg-panel p-3">
              <p className="text-[12.5px] text-ink">{t('studyScannedTitle')}</p>
              <p className="mt-1 text-[11.5px] text-muted">
                {scanned.pages} {t('studyPages')} · {t('studyScannedBody')}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <PrimaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={runOcr} disabled={busy === 'extract'}>
                  {busy === 'extract' ? `${t('studyScannedRunning')} ${progress}`.trim() : t('studyScannedStart')}
                </PrimaryButton>
                <SecondaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={() => setScanned(null)}>
                  {t('studyCancel')}
                </SecondaryButton>
              </div>
            </div>
          ) : null}
      </Card>

      {pending ? (
        <Card className="mt-4 p-4">
          <SectionHeading title={t('studySectionsFound')} />
          <p className="mt-1 text-[12px] text-muted">
            {pending.pageCount} {t('studyPages')} · {pending.sections.length} {t('studySections')}
          </p>
          <ul className="mt-3 max-h-[280px] space-y-1 overflow-auto">
            {pending.sections.map((section) => (
              <li key={section.id} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(selected[section.id])}
                  onChange={(e) => setSelected((current) => ({ ...current, [section.id]: e.target.checked }))}
                />
                <span className="truncate text-[13px] text-ink">{cleanTitle(section.title, (lecture?.sections ?? []).findIndex((item) => item.id === section.id), section.text)}</span>
                <span className="ms-auto shrink-0 text-[11px] text-muted">{section.text.split(/\s+/).length} {t('studyWords')}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-2">
            <PrimaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={startFromPending}>
              {t('studyUseLecture')}
            </PrimaryButton>
            <SecondaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={() => setPending(null)}>
              {t('studyCancel')}
            </SecondaryButton>
          </div>
        </Card>
      ) : null}

      {/* Nothing open and nothing pending is a real state, not a blank page: say
          what to do next instead of leaving two thirds of the screen empty. */}
      {!lecture && !pending ? (
        <Card className="mt-4 p-4">
          <p className="text-[13px] font-semibold text-ink">
            {rows.length ? t('studyNoLectureOpenTitle') : t('studyNoLectureTitle')}
          </p>
          <p className="mt-1 text-[12px] leading-6 text-inksoft">
            {rows.length ? t('studyNoLectureOpenBody') : t('studyNoLectureBody')}
          </p>
        </Card>
      ) : null}

      {lecture && !pending ? (
        <div className="mt-4 grid gap-4 md:grid-cols-[260px_1fr]">
          <Card className="h-fit p-3">
            <p className="break-words text-[13px] font-semibold leading-5 text-ink line-clamp-2" title={lecture.title}>
              {displayTitle(lecture)}
            </p>
            {lecture.blankPages && lecture.blankPages.length ? (
              // The pack can only be as good as the text it is given. A deck where
              // six of nineteen pages carry text produces a pack about six pages,
              // and saying so before he spends a request is the honest thing to do.
              <div className="mt-2 rounded-lg border border-warn bg-panel p-2">
                <p className="text-[11.5px] font-semibold text-ink">
                  {t('studyTextPages')} {lecture.textPages ?? 0} / {lecture.pageCount}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-inksoft">
                  {/* The count, spelled the way Arabic spells it: 3-10 take صفحات,
                      eleven and up take صفحة, and one and two are their own words. */}
                  {(() => {
                    const n = lecture.blankPages.length
                    if (lang === 'ar') return n === 1 ? 'صفحة واحدة' : n === 2 ? 'صفحتان' : n <= 10 ? `${n} صفحات` : `${n} صفحة`
                    return n === 1 ? '1 page' : `${n} pages`
                  })()}{' '}
                  {t('studyBlankPages')} {lecture.blankPages.slice(0, 8).join('، ')}
                  {lecture.blankPages.length > 8 ? '…' : ''}
                </p>
              </div>
            ) : null}
            <ul className="mt-2 space-y-1">
              {lecture.sections.map((section) => {
                // Green means the section is whole. A pack with parts missing is
                // work still to do, and it is the reason a section could read as
                // done with five of nine parts empty.
                const saved = lecture.packs[section.id]
                const done = saved ? packIsComplete(saved, section.text) : Boolean(studies[section.id])
                const tooShort = !sectionIsMaterial(section.text)
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      onClick={() => setOpenSection(section.id)}
                      className={cx(
                        'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start text-[12.5px]',
                        openSection === section.id ? 'bg-accentsoft text-accent' : 'text-inksoft hover:bg-panel',
                      )}
                    >
                      <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', done ? 'bg-ok' : 'bg-line')} />
                      <span className="break-words text-start leading-5 line-clamp-2">{cleanTitle(section.title, undefined, section.text)}</span>
                      {tooShort ? <span className="ms-auto text-[10px] text-muted">{t('studyTooShort')}</span> : null}
                      {busy === section.id ? <span className="ms-auto text-[10px] text-accent">…</span> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="mt-3 border-t border-line pt-3">
              <p className="text-[11px] font-semibold text-muted">{t('studyPickOutputs')}</p>
              {/* Two rows of pills, and only the lower one opened a tab. He tapped
                  "الأسئلة" here and nothing happened, because this row chooses what
                  to generate. It now reads as a checklist and says so. */}
              <p className="mt-0.5 text-[10.5px] leading-4 text-muted">{t('studyPickOutputsHint')}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setParts(parts.length === ALL_STUDY_PARTS.length ? ['summary'] : ALL_STUDY_PARTS)}
                  className={cx(
                    'flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]',
                    parts.length === ALL_STUDY_PARTS.length
                      ? 'border-accent bg-accentsoft text-accent'
                      : 'border-line text-inksoft hover:border-accent',
                  )}
                  aria-pressed={parts.length === ALL_STUDY_PARTS.length}
                >
                  <span
                    aria-hidden
                    className={cx(
                      'grid h-3 w-3 place-items-center rounded-[3px] border text-[8px] leading-none',
                      parts.length === ALL_STUDY_PARTS.length ? 'border-accent bg-accent text-accentink' : 'border-line',
                    )}
                  >
                    {parts.length === ALL_STUDY_PARTS.length ? '✓' : ''}
                  </span>
                  {t('studyEverything')}
                </button>
                {PART_LABELS.map((item) => {
                  const on = parts.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setParts((current) => {
                          const next = current.includes(item.id)
                            ? current.filter((id) => id !== item.id)
                            : [...current, item.id]
                          return next.length ? next : ['summary']
                        })
                      }
                      className={cx(
                        'flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]',
                        on && parts.length !== ALL_STUDY_PARTS.length
                          ? 'border-accent bg-accentsoft text-accent'
                          : 'border-line text-inksoft hover:border-accent',
                      )}
                      aria-pressed={on}
                    >
                      <span
                        aria-hidden
                        className={cx(
                          'grid h-3 w-3 place-items-center rounded-[3px] border text-[8px] leading-none',
                          on ? 'border-accent bg-accent text-accentink' : 'border-line',
                        )}
                      >
                        {on ? '✓' : ''}
                      </span>
                      {t(item.key as never)}
                    </button>
                  )
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {/* A section under the floor is not offered a button at all. A dead
                    button that the page has just told him cannot work is the same
                    unfinished look as a part that holds nothing: one sentence, once. */}
                {openTooShort ? null : (
                  <PrimaryButton className="!min-h-0 !py-1.5 text-[12px]" onClick={generate} disabled={Boolean(busy)}>
                    <SparkIcon className="h-4 w-4" /> {busy ? `${t('studyWorking')} ${progress}`.trim() : t('studyGenerate')}
                  </PrimaryButton>
                )}
                {openTooShort ? null : plannedRequests > 0 ? (
                  <span className="text-[11px] text-muted">
                    {t('studyWillSpend')} {plannedRequests} {t('studyRequests')}
                  </span>
                ) : null}
              </div>
              {/* One summary for the whole lecture, beside the per-part packs. It is
                  a different thing from generating a part, so it sits on its own
                  line with its own price, and it says what it will cost before the
                  press like everything else here. */}
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2">
                <SecondaryButton
                  className="!min-h-0 !py-1.5 text-[12px]"
                  onClick={() => void buildLectureSummary()}
                  disabled={summaryBusy || Boolean(busy) || summarySource.missing.length > 0 || !summarySource.ready.length}
                >
                  {summaryBusy
                    ? lang === 'ar'
                      ? 'بكتب الملخص…'
                      : 'Writing the summary…'
                    : lecture?.summary
                      ? lang === 'ar'
                        ? 'جدّد ملخص المحاضرة'
                        : 'Rebuild the lecture summary'
                      : lang === 'ar'
                        ? 'ملخص واحد للمحاضرة'
                        : 'One summary for the lecture'}
                </SecondaryButton>
                <span className="text-[11px] text-muted">
                  {lang === 'ar' ? 'طلب واحد' : 'One request'} ·{' '}
                  {lang === 'ar'
                    ? 'بياخد ملخصات الأجزاء ويكتب منهم صفحة واحدة'
                    : 'takes the part summaries and writes one page from them'}
                </span>
              </div>
              {summarySource.missing.length ? (
                <p className="mt-1 text-[11px] leading-5 text-warn">
                  {lang === 'ar'
                    ? `لسه فيه ${summarySource.missing.length} جزء من غير ملخص (${summarySource.missing.slice(0, 3).join('، ')}${summarySource.missing.length > 3 ? '…' : ''}). ولّده الأول، والملخص الواحد بيغطي المحاضرة كلها.`
                    : `${summarySource.missing.length} part(s) have no summary yet (${summarySource.missing.slice(0, 3).join(', ')}${summarySource.missing.length > 3 ? '…' : ''}). Generate those first; the single summary covers the whole lecture.`}
                </p>
              ) : null}
              {summaryError ? <p className="mt-1 text-[11px] text-bad">{summaryError}</p> : null}
            </div>
          </Card>

          <div>
            {autoFill ? (
              <Card className="mb-3 p-3">
                <p className="text-[11.5px] leading-5 text-muted">{autoFill}</p>
              </Card>
            ) : null}
            {/* A run that ended with failures on a section that already holds a
                pack used to have nowhere to say so: the failure card below renders
                only when the section holds nothing. The half-built pack stayed on
                screen with no word about what was missing or that it had stopped. */}
            {!busy && unavailable && failure && currentStudy ? (
              <Card className="mb-3 p-4">
                <p className="text-[12.5px] font-medium text-ink">{t('studySomeFailed')}</p>
                <p className="mt-1 whitespace-pre-line text-[11.5px] leading-6 text-muted">{failure}</p>
                <p className="mt-2 text-[11px] text-muted">{t('studyFailureHint')}</p>
              </Card>
            ) : null}
            {lecture?.summary ? (
              <Card className="mb-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold text-ink">
                    {lang === 'ar' ? 'ملخص المحاضرة كلها' : 'Summary of the whole lecture'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10.5px] text-muted">
                      {lecture.summary.covered.length} {lang === 'ar' ? 'جزء' : 'parts'} · {formatWhen(lecture.summary.at, lang)}
                    </span>
                    <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => window.print()}>
                      {lang === 'ar' ? 'اطبع' : 'Print'}
                    </SecondaryButton>
                    <SecondaryButton
                      className="!min-h-0 !py-1 text-[11px]"
                      onClick={() =>
                        triggerDownload(anchorRef.current, `${displayTitle(lecture)}-summary.txt`, lecture.summary!.text)
                      }
                    >
                      <DownloadIcon className="h-3.5 w-3.5" /> {lang === 'ar' ? 'نزّل نص' : 'Download text'}
                    </SecondaryButton>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-line text-[13px] leading-7 text-ink">{lecture.summary.text}</p>
              </Card>
            ) : null}
            {busy ? (
              <Card className="p-4">
                <p className="text-[12.5px] font-medium text-ink">{t('studyWorking')} {progress}</p>
                <p className="mt-1 text-[11.5px] text-muted">{currentSection?.title}</p>
              </Card>
            ) : !currentStudy && unavailable ? (
              <Card className="p-4">
                <p className="text-[12.5px] font-medium text-ink">{t('studySomeFailed')}</p>
                <p className="mt-1 whitespace-pre-line text-[11.5px] leading-6 text-muted">
                  {failure || t('studyUnavailableBody')}
                </p>
                <p className="mt-2 text-[11px] text-muted">{t('studyFailureHint')}</p>
              </Card>
            ) : !currentStudy ? (
              <EmptyState
                title={currentSection ? cleanTitle(currentSection.title, undefined, currentSection.text) : t('studyEmptyTitle')}
                body={
                  currentSection
                    ? openTooShort
                      ? shortMessage
                      : `${t('studySectionNotGenerated')}${plannedRequests ? ` — ${t('studyWillSpend')} ${plannedRequests} ${t('studyRequests')}` : ''}`
                    : t('studyEmptyBody')
                }
              />
            ) : (
              <Card className="p-4">
                {currentSection && openIssues.length ? (
                  // A part that shipped thin or in the wrong language says so here.
                  // The part is in the pack because a hole is worse, but the reader
                  // is never left to find it himself.
                  <div className="mb-3 rounded-xl border border-warn bg-panel p-2.5">
                    <p className="text-[12px] font-semibold text-ink">{t('studyIssuesTitle')}</p>
                    <p className="mt-1 text-[11.5px] leading-5 text-inksoft">
                      {openIssues.map((label) => partName(label, t, lang)).join(' · ')}
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-muted">{t('studyIssuesAction')}</p>
                  </div>
                ) : null}
                {currentSection && (lecture?.packs[currentSection.id]?.flagged ?? []).length ? (
                  // A part that shipped with an Arabic structure name says so here,
                  // with the English it should have been. A visible error he can fix
                  // is better than a part that never lands, and both are better than
                  // a pack that quietly teaches the wrong term.
                  <div className="mb-3 rounded-xl border border-warn bg-panel p-2.5">
                    <p className="text-[12px] font-semibold text-ink">{t('studyFlaggedTitle')}</p>
                    <ul className="mt-1 space-y-0.5">
                      {(lecture?.packs[currentSection.id]?.flagged ?? []).slice(0, 6).map((flag) => (
                        <li key={flag.term} className="text-[11.5px] leading-5 text-inksoft">
                          {flag.term}
                          {flag.expected ? ` → ${flag.expected}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {currentSection && pairLines.length ? (
                  <div className="mb-3 rounded-xl border border-warn bg-panel p-2.5">
                    <p className="text-[12px] font-semibold text-ink">{t('studyPairTitle')}</p>
                    <p className="mt-1 text-[11px] leading-5 text-muted">{t('studyPairBody')}</p>
                    <ul className="mt-1.5 space-y-1">
                      {pairLines.slice(0, 4).map((entry) => (
                        <li key={`${entry.part}|${entry.line}`} className="text-[11.5px] leading-5 text-inksoft">
                          <span className="text-muted">[{partName(PART_LABEL[entry.part] ?? entry.part, t, lang)}]</span>{' '}
                          {entry.line.length > 220 ? `${entry.line.slice(0, 220)}…` : entry.line}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {currentSection &&
                (partials[currentSection.id] ||
                  (lecture?.packs[currentSection.id] && !packIsComplete(lecture.packs[currentSection.id], currentSection.text))) ? (
                  <div className="mb-3 rounded-xl border border-warn bg-panel p-2.5">
                    <p className="text-[12px] font-semibold text-ink">{t('studyPartialTitle')}</p>
                    <p className="mt-1 text-[11.5px] leading-5 text-inksoft">{t('studyPartialBody')}</p>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="max-w-[46ch] break-words text-[12px] leading-5 text-muted line-clamp-2">
                      {currentSection?.title}
                    </p>
                    <p className="text-[11px] text-muted">{t('studySampleNoteShort')}</p>
                  </div>
                  <div className="flex gap-2">
                    <SecondaryButton
                      className="!min-h-0 !py-1 text-[11px]"
                      onClick={() => speak(currentStudy.spokenSummary, currentSection?.title ?? '')}
                    >
                      {t('studyListen')}
                    </SecondaryButton>
                    {voices.length > 1 ? (
                      <select
                        aria-label={t('studyVoice')}
                        className="h-7 rounded-lg border border-line bg-surface px-1.5 text-[11px] text-inksoft"
                        value={voiceName || voices[0]?.name || ''}
                        onChange={(event) => {
                          setVoiceName(event.target.value)
                          try {
                            localStorage.setItem('hub.voice', event.target.value)
                          } catch {
                            /* the choice just does not persist */
                          }
                        }}
                      >
                        {voices.map((voice) => (
                          <option key={voice.name} value={voice.name}>
                            {voice.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    <SecondaryButton
                      className="!min-h-0 !py-1 text-[11px]"
                      onClick={() => {
                        if (!lecture || !currentSection) return
                        window.location.hash = `#/cram/${lecture.id}/${currentSection.id}`
                      }}
                    >
                      {t('studyCram')}
                    </SecondaryButton>
                    <SecondaryButton
                      className="!min-h-0 !py-1 text-[11px]"
                      onClick={() => {
                        triggerDownload(anchorRef.current, `${currentSection?.title ?? 'study'}.json`, JSON.stringify(currentStudy, null, 2))
                      }}
                    >
                      <DownloadIcon className="h-3.5 w-3.5" /> {t('studyExport')}
                    </SecondaryButton>
                  </div>
                </div>

                <a ref={anchorRef} className="hidden" aria-hidden="true" />
                <div className="mt-3 rounded-xl border border-line bg-panel p-2.5">
                <div className="mb-3 rounded-xl border border-line bg-surface p-3">
                  <p className="text-[12px] font-semibold text-ink">{t('studyAskLecture')}</p>
                  <div className="mt-1.5 flex flex-wrap items-start gap-2">
                    <textarea
                      className={cx(inputClass, 'min-h-16 min-w-[220px] flex-1 text-[12.5px] leading-6')}
                      placeholder={t('studyAskPlaceholder')}
                      value={askText}
                      onChange={(e) => setAskText(e.target.value)}
                      rows={2}
                    />
                    <PrimaryButton
                      className="!min-h-0 !py-1.5 text-[11.5px]"
                      disabled={!askText.trim() || asking}
                      onClick={async () => {
                        setAsking(true)
                        setAskAnswer('')
                        try {
                          const whole = (lecture?.sections ?? [])
                            .map((section) => `${section.title}\n${section.text}`)
                            .join('\n\n')
                          setAskAnswer(await askLecture(askText, whole))
                        } catch (err) {
                          setAskAnswer(readerError(err, lang))
                        } finally {
                          setAsking(false)
                        }
                      }}
                    >
                      {asking ? t('studyAskWorking') : t('studyAskButton')}
                    </PrimaryButton>
                  </div>
                  {askAnswer ? (
                    <p className="mt-2 whitespace-pre-line border-t border-line pt-2 text-[13px] leading-7 text-ink">
                      <LockedText text={askAnswer} />
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[11px] leading-5 text-muted">{t('studyAskEmpty')}</p>
                  )}
                </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      className={cx(inputClass, 'h-8 min-w-[220px] flex-1 text-[12.5px]')}
                      placeholder={t('studyExplainPlaceholder')}
                      value={line}
                      onChange={(e) => setLine(e.target.value)}
                    />
                    <SecondaryButton
                      className="!min-h-0 !py-1 text-[11px]"
                      disabled={!line.trim() || explaining}
                      onClick={async () => {
                        setExplaining(true)
                        setExplanation('')
                        try {
                          setExplanation(await explainLine(line, currentSection?.text ?? ''))
                        } catch (err) {
                          setExplanation(readerError(err, lang))
                        } finally {
                          setExplaining(false)
                        }
                      }}
                    >
                      {explaining ? t('studyWorking') : t('studyExplain')}
                    </SecondaryButton>
                  </div>
                  {explanation ? (
                    <p className="mt-2 border-t border-line pt-2 text-[13px] leading-relaxed text-ink">
                      <LockedText text={explanation} />
                    </p>
                  ) : null}
                </div>

                {lecture?.packs[openSection]?.droppedQuestions ? (
                  <p className="mt-3 text-[11px] text-bad">
                    {t('studyDropped')}: {lecture.packs[openSection].droppedQuestions}
                  </p>
                ) : null}
                {lecture?.packs[openSection] ? (
                  <p className="mt-3 text-[11px] text-muted">
                    {t('studyModel')}:{' '}
                    {lecture.packs[openSection].model === 'cache'
                      ? t('studyFromCache')
                      : (lecture.packs[openSection].models ?? []).length > 1
                        // One line cannot attribute nine parts to their lanes, so it
                        // says the pack took more than one model and names them,
                        // rather than naming whichever answered last.
                        ? `${t('studyModelMixed')} (${(lecture.packs[openSection].models ?? [])
                            .map((entry) => entry.split(' · ')[0])
                            .filter((name, index, all) => all.indexOf(name) === index)
                            .join(', ')})`
                        // One lane answered, and the record names the lane that did,
                        // never a label the page asked with.
                        : (lecture.packs[openSection].models ?? [])[0] || lecture.packs[openSection].model || '—'}
                    {lecture.packs[openSection].model !== 'cache' &&
                    (lecture.packs[openSection].models ?? []).length === 0 &&
                    lecture.packs[openSection].provider
                      ? ` · ${lecture.packs[openSection].provider}`
                      : ''}
                    {' · '}
                    {lecture.packs[openSection].costUsd == null ? t('studyFree') : `$${lecture.packs[openSection].costUsd.toFixed(4)}`}
                    {' · '}
                    {/* What the section cost in total, including the runs that failed:
                        a pack assembled from earlier parts spent nothing now, and
                        "0 طلب" would be the wrong number to leave him with. */}
                    {lecture.packs[openSection].requests +
                      (lecture.attempts?.[openSection] ?? []).reduce((sum, item) => sum + (item.requests ?? 0), 0)}{' '}
                    {t('studyRequests')}
                  </p>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {tabs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={cx(
                        'rounded-full border px-2.5 py-1 text-[11.5px] font-medium',
                        tab === item.id
                          ? 'border-accent bg-accentsoft text-accent'
                          : item.count
                            ? 'border-line text-inksoft hover:border-accent'
                            : 'border-warn text-warn hover:border-accent',
                      )}
                    >
                      {item.label}
                      {item.count ? (
                        <span className="ms-1 text-muted">{item.count}</span>
                      ) : (
                        // A part that holds nothing is missing, whatever the reason it
                        // came back empty. A bare "0" told him the part was fine when
                        // it was the one thing he asked not to see, and nothing on the
                        // screen told him to press generate again.
                        // A part with nothing in it is a state, not a blank: the
                        // reader has to be able to tell "not generated" from
                        // "generated and empty".
                        <span className="ms-1 text-warn">{t('studyPartMissing')}</span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="mt-4 space-y-3 text-[13.5px] leading-relaxed text-ink">
                  {tab === 'summary' ? <p><LockedText text={currentStudy.summary} /></p> : null}
                  {tab === 'points' ? (
                    <ul className="list-disc space-y-1.5 ps-5">
                      {currentStudy.keyPoints.map((point, i) => (
                        <li key={i}><LockedText text={point} /></li>
                      ))}
                    </ul>
                  ) : null}
                  {tab === 'practical' ? (
                    currentStudy.practical.length ? (
                      <ol className="list-decimal space-y-1.5 ps-5">
                        {currentStudy.practical.map((step, i) => (
                          <li key={i}><LockedText text={step} /></li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-muted">{t('studyNoPractical')}</p>
                    )
                  ) : null}
                  {tab === 'questions' ? (
                    <div className="space-y-4">
                      {/* A pack's questions used to print with the answer already
                          marked, so a student could read them but never get one
                          wrong - and غلطاتك could only ever fill from the quiz bank.
                          This switch turns them into questions he answers, and a
                          wrong pick is recorded with the section it came from. */}
                      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                        <p className="text-[11.5px] text-muted">{t('practiceHint')}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setPracticeOn((current) => !current)
                            setPractice({})
                          }}
                          className={cx(
                            'rounded-full border px-2.5 py-1 text-[11.5px]',
                            practiceOn ? 'border-accent bg-accentsoft text-accent' : 'border-line text-inksoft hover:border-accent',
                          )}
                        >
                          {practiceOn ? t('practiceOn') : t('practiceOff')}
                        </button>
                      </div>
                      {currentStudy.questions.map((stored, qi) => {
                        // Display order, not the model's order: the correct answer
                        // landed on B in twelve of fifteen questions.
                        const question = varyOptions(stored)
                        const picked = practice[qi]
                        const answered = typeof picked === 'number'
                        return (
                        <div key={qi} className="rounded-xl border border-line p-3">
                          <p className="font-medium"><LockedText text={question.stem} /></p>
                          <ul className="mt-2 space-y-1">
                            {question.options.map((option, oi) => {
                              const right = oi === question.answer
                              const chosenWrong = answered && oi === picked && !right
                              const hidden = practiceOn && !answered
                              return (
                                <li key={oi}>
                                  <button
                                    type="button"
                                    // Answering does not lock the question: a revision
                                    // tool that will not let him try again is the wrong
                                    // shape, so another pick simply re-answers it.
                                    disabled={!practiceOn}
                                    onClick={() => {
                                      setPractice((current) => ({ ...current, [qi]: oi }))
                                      if (!right) {
                                        void recordMistake({
                                          source: 'pack',
                                          stem: question.stem,
                                          chosen: option,
                                          correct: question.options[question.answer] ?? '',
                                          why: question.whyWrong?.[oi] || question.whyRight || '',
                                          whyRight: question.whyRight || '',
                                          lectureId: lecture?.id,
                                          lectureTitle: lecture ? displayTitle(lecture) : '',
                                          sectionId: currentSection?.id,
                                          sectionTitle: currentSection ? cleanTitle(currentSection.title, undefined, currentSection.text) : '',
                                        })
                                      }
                                    }}
                                    className={cx(
                                      'w-full rounded-lg px-2 py-1 text-start',
                                      !practiceOn
                                        ? right
                                          ? 'bg-oksoft text-ok'
                                          : 'text-inksoft'
                                        : chosenWrong
                                          ? 'bg-badsoft text-bad'
                                          : answered && right
                                            ? 'bg-oksoft text-ok'
                                            : 'text-inksoft hover:bg-panel',
                                    )}
                                  >
                                    <LockedText text={`${String.fromCharCode(65 + oi)}. ${option}`} />
                                    {hidden ? null : null}
                                  </button>
                                </li>
                              )
                            })}
                          </ul>
                          {!practiceOn || answered ? (
                            <>
                              <p className="mt-2 text-[12.5px] text-ok"><LockedText text={question.whyRight} /></p>
                              <ul className="mt-1 space-y-1 text-[12px] text-muted">
                                {question.whyWrong.map((why, wi) =>
                                  why ? (
                                    <li key={wi}>
                                      <span className="font-semibold">{String.fromCharCode(65 + wi)}. </span>
                                      <LockedText text={why} />
                                    </li>
                                  ) : null,
                                )}
                              </ul>
                            </>
                          ) : null}
                        </div>
                        )
                      })}
                    </div>
                  ) : null}
                  {tab === 'exam' ? (
                    <ul className="list-disc space-y-1.5 ps-5">
                      {currentStudy.examPrediction.map((item, i) => (
                        <li key={i}><LockedText text={item} /></li>
                      ))}
                    </ul>
                  ) : null}
                  {tab === 'tables' ? (
                    <div className="space-y-4">
                      {currentStudy.tables.map((table, ti) => (
                        <div key={ti}>
                          <p className="mb-1 font-medium"><LockedText text={table.title} /></p>
                          <div className="overflow-auto">
                            <table className="w-full border-collapse text-[12.5px]">
                              <thead>
                                <tr>
                                  {table.columns.map((column, ci) => (
                                    <th key={ci} className="border border-line bg-panel px-2 py-1 text-start font-semibold">
                                      <LockedText text={column} />
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {table.rows.map((row, ri) => (
                                  <tr key={ri}>
                                    {row.map((cell, ci) => (
                                      <td key={ci} className="border border-line px-2 py-1 align-top">
                                        <LockedText text={cell} />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {tab === 'cards' ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {currentStudy.flashcards.map((card, ci) => (
                        <div key={ci} className="rounded-xl border border-line p-2.5">
                          <p className="font-medium"><LockedText text={card.front} /></p>
                          <p className="mt-1 text-[12.5px] text-muted"><LockedText text={card.back} /></p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {tab === 'map' ? (
                    <ul className="space-y-2">
                      {currentStudy.mindMap.map((node, ni) => (
                        <li key={ni} className="rounded-xl border border-line p-2.5">
                          <p className="font-medium"><LockedText text={node.label} /></p>
                          <ul className="mt-1 flex flex-wrap gap-1.5">
                            {node.children.map((child, ci) => (
                              <li key={ci} className="rounded-full bg-panel px-2 py-0.5 text-[11.5px] text-inksoft">
                                <LockedText text={child} />
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {tab === 'spoken' ? <p><LockedText text={currentStudy.spokenSummary} /></p> : null}
                </div>
              </Card>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
