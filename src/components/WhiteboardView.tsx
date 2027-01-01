import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { readerError } from '../lib/readerError'
import { buildBoard, type Board, type Shape } from '../lib/whiteboard'
import { bestArabicVoice, splitPhrases } from '../lib/speech'
import { lectureRows, readLecture, type LectureRow } from '../lib/lectures'
import { PrimaryButton, SectionHeading } from './ui'

/**
 * The whiteboard tutor.
 *
 * One question, one board: the answer is drawn step by step on an SVG the size of a
 * whiteboard and spoken as each step lands. The drawing is not decoration - it is the
 * explanation, in the order a person would give it - so the controls are "next",
 * "back", "say it again" and "play", and nothing else.
 *
 * Everything is drawn in a 0-100 grid and scaled to whatever width the page has, so
 * the same board is legible on the iPad and on a phone.
 */
export default function WhiteboardView() {
  const { t, lang } = useLang()
  const [question, setQuestion] = useState('')
  const [board, setBoard] = useState<Board | null>(null)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState(false)
  const [material, setMaterial] = useState('')
  const [lectures, setLectures] = useState<LectureRow[]>([])
  const [lectureId, setLectureId] = useState('')
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    void lectureRows()
      .then((rows) => {
        setLectures(rows)
        // A lecture is chosen for him. The board used to open on "no lecture" with a
        // line saying there was nothing to draw from, which read as blocked while a
        // lecture was sitting right there in the list.
        setLectureId((current) => current || rows[0]?.id || '')
      })
      .catch(() => setLectures([]))
  }, [])

  // The section text is the board's material when one is chosen: a board built from
  // the lecture teaches what the lecture teaches, and cannot invent a page he does
  // not have.
  useEffect(() => {
    if (!lectureId) {
      setMaterial('')
      return
    }
    let alive = true
    void (async () => {
      const record = await readLecture(lectureId)
      if (!alive) return
      // The board is built from the lecture's own words, all of them up to the size
      // the prompt can carry: a board that teaches something the lecture never says
      // is worse than no board.
      const text = (record?.sections ?? [])
        .filter((section) => section.text?.trim())
        .map((section) => `${section.title}\n${section.text}`)
        .join('\n\n')
      setMaterial(text)
    })()
    return () => {
      alive = false
    }
  }, [lectureId])

  const speak = (text: string) => {
    if (!('speechSynthesis' in window) || !text.trim()) return
    const synth = window.speechSynthesis
    synth.cancel()
    const arabic = bestArabicVoice(synth.getVoices())
    for (const phrase of splitPhrases(text)) {
      if (!phrase.text.trim()) continue
      const utterance = new SpeechSynthesisUtterance(phrase.text)
      if (phrase.lang === 'ar' && arabic) utterance.voice = arabic
      utterance.lang = phrase.lang === 'ar' ? (arabic?.lang ?? 'ar-EG') : 'en-GB'
      utterance.rate = 0.95
      synth.speak(utterance)
    }
  }

  const say = (index: number, autoplay = false) => {
    const current = board?.steps[index]
    if (!current) return
    if (current.say) speak(current.say)
    if (autoplay) {
      const next = index + 1
      if (next < (board?.steps.length ?? 0)) {
        window.setTimeout(() => {
          setStep(next)
          say(next, true)
        }, Math.min(14_000, 1_800 + current.say.length * 90))
      } else {
        setPlaying(false)
      }
    }
  }

  const start = async () => {
    const asked = question.trim()
    if (!asked || busy) return
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    setBusy(true)
    setError('')
    setBoard(null)
    setStep(0)
    setPlaying(false)
    try {
      const next = await buildBoard(asked, material, { signal: controller.signal })
      setBoard(next)
      setStep(0)
      say(0, false)
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      setError(/abort|stop/i.test(message) ? t('whiteboardStopped') : readerError(err, lang))
    } finally {
      setBusy(false)
    }
  }

  const visible = useMemo(() => {
    if (!board) return [] as Shape[]
    return board.steps.slice(0, step + 1).flatMap((item) => item.shapes)
  }, [board, step])

  const atEnd = board ? step >= board.steps.length - 1 : false

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <SectionHeading title={t('whiteboardTitle')} subtitle={t('whiteboardSubtitle')} />

      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-panel p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={lectureId}
            onChange={(event) => setLectureId(event.target.value)}
            // The list itself is drawn by the browser, not by the page, so the
            // colour has to be on the option as well: a dark theme left the popup
            // light with near-white text, and the chosen lecture read as a blank box.
            className="min-h-9 rounded-xl border border-line bg-surface px-2 text-[12px] text-ink"
            style={{ color: 'var(--ink)', backgroundColor: 'var(--surface)' }}
          >
            <option value="" style={{ color: 'var(--ink)', backgroundColor: 'var(--surface)' }}>
              {t('whiteboardNoLecture')}
            </option>
            {lectures.map((row) => (
              <option key={row.id} value={row.id} style={{ color: 'var(--ink)', backgroundColor: 'var(--surface)' }}>
                {row.title}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-muted">
            {material
              ? t('whiteboardMaterialOn')
              : lectures.length
                ? t('whiteboardMaterialLoading')
                : t('whiteboardMaterialOff')}
          </span>
        </div>
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder={t('whiteboardPlaceholder')}
          rows={2}
          className="w-full resize-none rounded-xl border border-line bg-surface p-3 text-[13px] leading-6"
        />
        <div className="flex items-center gap-2">
          <PrimaryButton onClick={() => void start()} disabled={busy || !question.trim()}>
            {busy ? t('whiteboardDrawing') : t('whiteboardAsk')}
          </PrimaryButton>
          {board ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setPlaying(true)
                  say(0, true)
                }}
                disabled={playing}
                className="min-h-9 rounded-xl border border-line px-3 text-[12px]"
              >
                {t('whiteboardPlay')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false)
                  window.speechSynthesis?.cancel()
                }}
                className="min-h-9 rounded-xl border border-line px-3 text-[12px]"
              >
                {t('whiteboardStopVoice')}
              </button>
            </>
          ) : null}
        </div>
      </div>

      {error ? <p className="rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-[12px] text-warn">{error}</p> : null}

      {board ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold">{board.title}</h3>
            <span className="text-[11px] text-muted" dir="ltr">
              {step + 1} / {board.steps.length}
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-line bg-white">
            <svg viewBox="0 0 100 62" className="block h-auto max-h-[58vh] w-full" role="img" aria-label={board.title}>
              <rect x="0" y="0" width="100" height="62" fill="#ffffff" />
              {visible.map((shape, index) => {
                const key = `${index}`
                if (shape.k === 't') {
                  return (
                    <text
                      key={key}
                      x={shape.x}
                      y={shape.y}
                      fontSize={(shape.size ?? 4.6) * 0.52}
                      textAnchor="middle"
                      fill="#0f172a"
                      fontFamily="'Cairo', 'Noto Naskh Arabic', system-ui"
                    >
                      {shape.text}
                    </text>
                  )
                }
                if (shape.k === 'b') {
                  return (
                    <g key={key}>
                      <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx="1.6" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.3" />
                      {shape.text ? (
                        <text
                          x={shape.x + shape.w / 2}
                          y={shape.y + shape.h / 2 + 1.4}
                          fontSize="1.9"
                          textAnchor="middle"
                          fill="#0f172a"
                          fontFamily="'Cairo', 'Noto Naskh Arabic', system-ui"
                        >
                          {shape.text}
                        </text>
                      ) : null}
                    </g>
                  )
                }
                if (shape.k === 'a') {
                  const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1) * (180 / Math.PI)
                  return (
                    <g key={key}>
                      <line x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke="#0f172a" strokeWidth="0.3" markerEnd="url(#arrow)" />
                      {shape.text ? (
                        <text
                          x={(shape.x1 + shape.x2) / 2}
                          y={(shape.y1 + shape.y2) / 2 - 1}
                          fontSize="1.8"
                          textAnchor="middle"
                          fill="#334155"
                          transform={`rotate(${angle} ${(shape.x1 + shape.x2) / 2} ${(shape.y1 + shape.y2) / 2 - 1})`}
                          fontFamily="'Cairo', 'Noto Naskh Arabic', system-ui"
                        >
                          {shape.text}
                        </text>
                      ) : null}
                    </g>
                  )
                }
                if (shape.k === 'l') {
                  return <line key={key} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke="#0f172a" strokeWidth="0.25" />
                }
                return (
                  <g key={key}>
                    <circle cx={shape.x} cy={shape.y} r={shape.r} fill="none" stroke="#0f172a" strokeWidth="0.3" />
                    {shape.text ? (
                      <text
                        x={shape.x}
                        y={shape.y + 1.3}
                        fontSize="1.8"
                        textAnchor="middle"
                        fill="#0f172a"
                        fontFamily="'Cairo', 'Noto Naskh Arabic', system-ui"
                      >
                        {shape.text}
                      </text>
                    ) : null}
                  </g>
                )
              })}
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#0f172a" />
                </marker>
              </defs>
            </svg>
          </div>

          <p className="rounded-xl border border-line bg-surface px-3 py-2 text-[13px] leading-7" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            {board.steps[step]?.say}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStep((value) => Math.max(0, value - 1))}
              disabled={step === 0}
              className="min-h-9 rounded-xl border border-line px-3 text-[12px] disabled:opacity-40"
            >
              {t('whiteboardBack')}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(board.steps.length - 1, step + 1)
                setStep(next)
                say(next, false)
              }}
              disabled={atEnd}
              className="min-h-9 rounded-xl border border-line px-3 text-[12px] disabled:opacity-40"
            >
              {t('whiteboardNext')}
            </button>
            <button type="button" onClick={() => say(step, false)} className="min-h-9 rounded-xl border border-line px-3 text-[12px]">
              {t('whiteboardRepeat')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
