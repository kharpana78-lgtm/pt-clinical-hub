import { useCallback, useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { readerError } from '../lib/readerError'
import {
  CHUNK_SECONDS,
  appendChunk,
  currentSessionId,
  progress as chunkProgress,
  readSession,
  runQueue,
  startSession,
  stitch,
  writeSession,
  type RecSession,
} from '../lib/recorder'
import { Card, PrimaryButton, SecondaryButton, SectionHeading } from './ui'

/**
 * The lecture recorder.
 *
 * Press record, and the lecture is captured a minute at a time. Each minute is
 * transcribed while the next one is being spoken, so the transcript is already
 * there when the lecture ends - and if the page is closed, the minutes already
 * transcribed are already on the device and the rest is picked up when it comes
 * back.
 *
 * The screen shows the three things a person recording a lecture needs: that it is
 * running, how much has been captured, and how much has been turned into words. No
 * waveform, no settings: the microphone is the phone's own, and the only choice is
 * where the transcript goes afterwards.
 */
export default function RecorderView() {
  const { t, lang } = useLang()
  const [session, setSession] = useState<RecSession | null>(null)
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [heldForQuota, setHeldForQuota] = useState(false)
  // The name the transcript is saved under. It was hidden until after the first
  // recording, so the page never said what the lecture would be called.
  const [title, setTitle] = useState('')

  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const sessionRef = useRef<string>('')
  const chunkStarted = useRef(0)
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null)
  const runner = useRef(false)
  const stopRequested = useRef(false)

  // A recording left unfinished - the tab was closed, or the quota stopped the
  // queue - is picked up here rather than shown as a lecture that never happened.
  useEffect(() => {
    void (async () => {
      const id = await currentSessionId()
      if (!id) return
      const saved = await readSession(id)
      if (saved) setSession(saved)
    })()
  }, [])

  const refresh = useCallback(async () => {
    if (!sessionRef.current) return
    const saved = await readSession(sessionRef.current)
    if (saved) setSession(saved)
  }, [])

  /**
   * Send whatever is queued. One runner at a time: the queue is the source of
   * truth, and two runners would send the same minute twice.
   */
  const pump = useCallback(async () => {
    if (runner.current || !sessionRef.current) return
    runner.current = true
    setBusy(true)
    try {
      const next = await runQueue(sessionRef.current, (state) => setHeldForQuota(state.heldForQuota === true))
      if (next) setSession(next)
    } catch (failure) {
      setError(readerError(failure, lang))
    } finally {
      runner.current = false
      setBusy(false)
    }
  }, [])

  const takeChunk = useCallback(
    async (blob: Blob, seconds: number) => {
      if (!sessionRef.current) return
      const next = await appendChunk(sessionRef.current, blob, seconds)
      if (next) setSession(next)
      void pump()
    },
    [pump],
  )

  const stop = useCallback(async () => {
    stopRequested.current = true
    const active = recorder.current
    if (active && active.state !== 'inactive') active.stop()
    if (ticker.current) {
      clearInterval(ticker.current)
      ticker.current = null
    }
    setRecording(false)
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    if (sessionRef.current) {
      const saved = await readSession(sessionRef.current)
      if (saved) setSession(await writeSession({ ...saved, endedAt: Date.now() }))
    }
  }, [])

  const begin = useCallback(async () => {
    setError('')
    setHeldForQuota(false)
    stopRequested.current = false
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      stream.current = mic
      const fresh = await startSession(title.trim() || t('recorderDefaultTitle'))
      sessionRef.current = fresh.id
      setSession(fresh)
      // A codec every browser that runs this page can write; Safari needs the
      // plain form, Chrome prefers the opus one.
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((candidate) =>
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidate),
      )
      const made = new MediaRecorder(mic, mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined)
      recorder.current = made
      chunkStarted.current = Date.now()
      made.ondataavailable = (event) => {
        if (!event.data || event.data.size === 0) return
        // The measured length of this chunk, not the configured one: a chunk that
        // ends early is a shorter minute, and the stitch says where it belongs.
        const seconds = Math.max(1, Math.round((Date.now() - chunkStarted.current) / 1000))
        chunkStarted.current = Date.now()
        void takeChunk(event.data, seconds)
      }
      made.onstop = () => {
        if (!stopRequested.current) return
        void refresh()
      }
      // A timeslice makes the recorder hand over a chunk every minute instead of
      // one blob at the end, which is the whole point: minutes land as they happen.
      made.start(CHUNK_SECONDS * 1000)
      setRecording(true)
      setElapsed(0)
      ticker.current = setInterval(() => setElapsed((value) => value + 1), 1000)
    } catch (failure) {
      const said = failure instanceof Error ? failure.message : String(failure)
      setError(
        /denied|permission|NotAllowed/i.test(said)
          ? t('recorderMicDenied')
          : /secure|https/i.test(said)
            ? t('recorderNeedsHttps')
            : readerError(failure, lang),
      )
    }
  }, [refresh, t, takeChunk])

  useEffect(() => {
    return () => {
      if (ticker.current) clearInterval(ticker.current)
      stream.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  const state = session ? chunkProgress(session) : null
  const transcript = session ? stitch(session) : ''
  const clock = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`

  return (
    <div className="mx-auto w-full max-w-[900px] px-4 py-5">
      <SectionHeading title={t('recorderTitle')} sub={t('recorderIntro')} />

      {!recording && !session ? (
        <Card className="mt-4 p-4">
          <label className="block text-[12px] font-semibold text-ink" htmlFor="recorder-title">
            {t('recorderTitleLabel')}
          </label>
          <input
            id="recorder-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('recorderDefaultTitle')}
            className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[13px] text-ink"
          />
          <p className="mt-1.5 text-[11.5px] leading-5 text-muted">{t('recorderWhereName')}</p>
          <ul className="mt-2 space-y-1 text-[11.5px] leading-5 text-muted">
            <li>· {t('recorderWhereTranscript')}</li>
            <li>· {t('recorderWhatHappens')}</li>
          </ul>
        </Card>
      ) : null}

      <Card className="mt-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={recording ? 'h-3 w-3 animate-pulse rounded-full bg-bad' : 'h-3 w-3 rounded-full bg-line'} />
            <span className="text-[13px] font-semibold text-ink">
              {recording ? t('recorderRecording') : session ? t('recorderStopped') : t('recorderIdle')}
            </span>
            <span className="text-[13px] tabular-nums text-muted">{clock}</span>
          </div>
          <div className="flex gap-2">
            {recording ? (
              <PrimaryButton onClick={() => void stop()}>{t('recorderStop')}</PrimaryButton>
            ) : (
              <PrimaryButton onClick={() => void begin()}>{session ? t('recorderNew') : t('recorderStart')}</PrimaryButton>
            )}
            {!recording && session && state && state.queued > 0 ? (
              <SecondaryButton disabled={busy} onClick={() => void pump()}>
                {busy ? t('recorderWorking') : t('recorderContinue')}
              </SecondaryButton>
            ) : null}
          </div>
        </div>

        {state ? (
          <p className="mt-3 text-[12px] text-muted">
            {t('recorderCaptured')}: {Math.floor(state.seconds / 60)} {t('recorderMinutes')} ·{' '}
            {t('recorderTranscribed')}: {state.done}/{state.total}
            {state.failed ? ` · ${state.failed} ${t('recorderFailed')}` : ''}
          </p>
        ) : null}

        {heldForQuota ? (
          <p className="mt-2 rounded-lg border border-warn bg-panel p-2 text-[11.5px] leading-5 text-inksoft">
            {t('recorderQuota')}
          </p>
        ) : null}
        {error ? <p className="mt-2 text-[12px] text-bad">{error}</p> : null}
      </Card>

      {session && session.chunks.length ? (
        <Card className="mt-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] font-semibold text-ink">{t('recorderTranscript')}</p>
            <SecondaryButton
              className="!min-h-0 !py-1 text-[11px]"
              onClick={() => void navigator.clipboard?.writeText(transcript)}
            >
              {t('recorderCopy')}
            </SecondaryButton>
          </div>
          <ol className="mt-2 space-y-1">
            {[...session.chunks]
              .sort((a, b) => a.index - b.index)
              .map((chunk) => (
                <li key={chunk.id} className="text-[11.5px] leading-5 text-inksoft">
                  <span className="me-2 tabular-nums text-muted">
                    {String(Math.floor((chunk.index * CHUNK_SECONDS) / 60)).padStart(2, '0')}:
                    {String((chunk.index * CHUNK_SECONDS) % 60).padStart(2, '0')}
                  </span>
                  {chunk.status === 'done'
                    ? chunk.text || t('recorderEmptyMinute')
                    : chunk.status === 'failed'
                      ? `${t('recorderFailed')} — ${chunk.error ?? ''}`
                      : t('recorderWaiting')}
                </li>
              ))}
          </ol>
        </Card>
      ) : null}
    </div>
  )
}
