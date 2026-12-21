import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import { usePanel } from '../lib/panel'
import { buildReply } from '../lib/assistant'
import { safeUrl, sanitizeText } from '../lib/sanitize'
import { citationIndex } from '../lib/sources'
import regionsData from '../data/regions.json'
import type { RegionRecord } from '../types'
import type { Route, View } from '../lib/router'
import { CitationChip } from './CitationChip'
import { EmptyState, InfoIcon, SparkIcon, CloseIcon, cx } from './ui'

const regions = regionsData as RegionRecord[]

interface Message {
  id: string
  role: 'user' | 'assistant'
  text: string
  sourceIds: string[]
  followUps?: string[]
}

function AssistantTab({ route, onNavigate }: { route: Route; onNavigate: (next: { view: View } & Partial<Route>) => void }) {
  const { t, lang } = useLang()
  const { pageSources } = usePanel()
  const region = regions.find((item) => item.id === route.region) ?? regions[0]
  const [messages, setMessages] = useState<Message[]>([{ id: 'intro', role: 'assistant', text: '', sourceIds: [] }])
  const [input, setInput] = useState('')
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  const send = (raw: string) => {
    const text = raw.trim()
    if (!text) return
    const reply = buildReply(region, text, lang)
    setMessages((current) => [
      ...current,
      { id: `u-${Date.now()}`, role: 'user', text, sourceIds: [] },
      { id: `a-${Date.now()}-r`, role: 'assistant', text: reply.text, sourceIds: reply.sourceIds, followUps: reply.followUps },
    ])
    setInput('')
  }

  const quick = [
    { label: t('qaTests'), run: () => send(t('tabTests')) },
    { label: t('qaRehab'), run: () => send(t('tabRehab')) },
    { label: t('qaImaging'), run: () => send(t('tabImaging')) },
    { label: t('qaSearch'), run: () => onNavigate({ view: 'search', q: region.name.en, chip: 'research' }) },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto scroll-area px-3 py-3">
        {messages.map((message) => (
          <div key={message.id} className={cx('flex', message.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div
              className={cx(
                'max-w-[92%] rounded-2xl px-3 py-2 text-[12.5px] leading-6',
                message.role === 'user' ? 'bg-accent text-accentink' : 'border border-line bg-panel text-inksoft',
              )}
            >
              {message.id === 'intro' ? (
                <span>{t('assistantIntro')}</span>
              ) : (
                <span className="whitespace-pre-line">
                  <LockedText text={message.text} />
                </span>
              )}
              {message.sourceIds.length ? (
                <span className="ms-1 inline-flex flex-wrap items-center gap-0.5 align-middle">
                  {message.sourceIds.slice(0, 4).map((id) => (
                    <CitationChip key={id} sources={pageSources} sourceId={id} />
                  ))}
                </span>
              ) : null}
              {message.role === 'assistant' && message.id !== 'intro' ? (
                <span className="mt-1 block text-[10px] text-muted">· {t('assistantLocalTag')}</span>
              ) : null}
            </div>
          </div>
        ))}

        {messages.length === 1 ? (
          <div className="rounded-xl border border-dashed border-line p-2.5">
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('quickActions')}</p>
            <div className="flex flex-wrap gap-1.5">
              {quick.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.run}
                  className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11.5px] text-inksoft hover:border-accent hover:text-accent"
                >
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages[messages.length - 1]?.followUps?.length ? (
          <div className="flex flex-wrap gap-1.5">
            <span className="text-[10.5px] text-muted">{t('followUps')}:</span>
            {messages[messages.length - 1].followUps?.map((followUp) => (
              <button
                key={followUp}
                type="button"
                onClick={() => send(followUp)}
                className="rounded-full border border-accent bg-accentsoft px-2 py-0.5 text-[11px] text-accent"
              >
                {followUp}
              </button>
            ))}
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      <form
        className="flex items-center gap-1.5 border-t border-line p-2"
        onSubmit={(event) => {
          event.preventDefault()
          send(input)
        }}
      >
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={t('assistantPlaceholder')}
          aria-label={t('assistantPlaceholder')}
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-[12.5px] text-ink placeholder:text-muted focus:border-accent focus:bg-surface focus:outline-none"
        />
        <button type="submit" className="tap grid place-items-center rounded-xl bg-accent px-3 text-accentink" aria-label={t('assistantSend')}>
          <SparkIcon className="h-4 w-4" />
        </button>
      </form>
    </div>
  )
}

function SourcesTab({ focusSourceId }: { focusSourceId: string | null }) {
  const { t } = useLang()
  const { pageSources } = usePanel()

  if (!pageSources.length) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <EmptyState title={t('noSources')} body={t('sourcesOnPage')} icon={<InfoIcon className="h-6 w-6" />} />
      </div>
    )
  }

  const ordered = focusSourceId
    ? [...pageSources].sort((a, b) => (a.id === focusSourceId ? -1 : b.id === focusSourceId ? 1 : 0))
    : pageSources

  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto scroll-area p-3">
      <p className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">
        {t('sourcesOnPage')} · {pageSources.length}
      </p>
      {ordered.map((source) => {
        const index = citationIndex(pageSources, source.id)
        const url = safeUrl(source.url)
        const highlighted = source.id === focusSourceId
        return (
          <div key={source.id} className={cx('rounded-xl border p-2.5', highlighted ? 'border-accent bg-accentsoft' : 'border-line bg-panel')}>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[10px] font-bold text-accentink">
                {index}
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold leading-5 text-ink">
                  <LockedText text={sanitizeText(source.title)} />
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {source.publisher}
                  {source.year ? ` · ${source.year}` : ''}
                  {source.kind ? ` · ${source.kind}` : ''}
                </p>
                {source.note ? (
                  <p className="mt-1 text-[11.5px] leading-5 text-inksoft">
                    <LockedText text={sanitizeText(source.note)} />
                  </p>
                ) : null}
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-accent hover:underline"
                  >
                    {t('openInNewTab')} ↗
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        )
      })}
      <p className="pt-1 text-[10px] leading-4 text-muted">{t('testTableNote')}</p>
    </div>
  )
}

export function RightPanel({ route, onNavigate }: { route: Route; onNavigate: (next: { view: View } & Partial<Route>) => void }) {
  const { t } = useLang()
  const { open, tab, setTab, close, focusSourceId, pageSources } = usePanel()
  if (!open) return null

  return (
    <>
      <div className="absolute inset-0 z-20 bg-black/25 lg:hidden" onClick={close} aria-hidden />
      <aside className="absolute inset-y-0 end-0 z-30 flex w-[min(92vw,360px)] flex-col border-s border-line bg-surface shadow-2xl lg:static lg:z-auto lg:w-[340px] lg:shrink-0 lg:shadow-none">
        <div className="flex items-center gap-1 border-b border-line px-2 py-2">
          <div className="flex flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('assistant')}
              className={cx(
                'rounded-full px-3 py-1.5 text-[12.5px] font-semibold',
                tab === 'assistant' ? 'bg-accentsoft text-accent' : 'text-muted hover:text-ink',
              )}
            >
              {t('panelAssistant')}
            </button>
            <button
              type="button"
              onClick={() => setTab('sources')}
              className={cx(
                'flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold',
                tab === 'sources' ? 'bg-accentsoft text-accent' : 'text-muted hover:text-ink',
              )}
            >
              {t('panelSources')}
              <span className="rounded-full bg-line px-1.5 text-[10px] text-inksoft">{pageSources.length}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={t('closePanel')}
            className="tap grid place-items-center rounded-full text-muted hover:text-ink"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {tab === 'assistant' ? <AssistantTab route={route} onNavigate={onNavigate} /> : <SourcesTab focusSourceId={focusSourceId} />}
      </aside>
    </>
  )
}
