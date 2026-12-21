import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import { LockedText } from '../i18n/termLock'
import { sanitizeText } from '../lib/sanitize'
import type { Route, View } from '../lib/router'
import regionsData from '../data/regions.json'
import type { RegionRecord } from '../types'
import { listSaved, type SavedItem } from '../lib/storage'
import { cx, SearchIcon, ChevronRight } from './ui'

const regions = regionsData as RegionRecord[]

interface Item {
  id: string
  label: string
  group: string
  hint?: string
  run: () => void
}

interface Props {
  open: boolean
  onClose: () => void
  onNavigate: (next: { view: View } & Partial<Route>) => void
}

export function CommandPalette({ open, onClose, onNavigate }: Props) {
  const { t, L } = useLang()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [saved, setSaved] = useState<SavedItem[]>([])
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    void listSaved().then(setSaved)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20)
    return () => window.clearTimeout(timer)
  }, [open])

  const items = useMemo<Item[]>(() => {
    const regionItems: Item[] = regions.map((region) => ({
      id: `region-${region.id}`,
      label: L(region.name),
      group: t('commandRegions'),
      hint: t('regions'),
      run: () => onNavigate({ view: 'region', region: region.id, tab: 'anatomy' }),
    }))
    const toolItems: Item[] = [
      { id: 'tool-search', label: t('searchTitle'), group: t('commandTools'), run: () => onNavigate({ view: 'search', q: '', chip: 'all' }) },
      { id: 'tool-flashcards', label: t('flashcards'), group: t('commandTools'), run: () => onNavigate({ view: 'flashcards' }) },
      { id: 'tool-quiz', label: t('quiz'), group: t('commandTools'), run: () => onNavigate({ view: 'quiz' }) },
      { id: 'tool-case', label: t('caseBank'), group: t('commandTools'), run: () => onNavigate({ view: 'case' }) },
      { id: 'tool-library', label: t('library'), group: t('commandTools'), run: () => onNavigate({ view: 'library' }) },
    ]
    const savedItems: Item[] = saved.map((item) => ({
      id: `saved-${item.id}`,
      label: sanitizeText(item.title),
      group: t('commandLibrary'),
      hint: item.source,
      run: () => onNavigate({ view: 'library' }),
    }))
    return [...regionItems, ...toolItems, ...savedItems]
  }, [L, onNavigate, saved, t])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return items
    return items.filter((item) => `${item.label} ${item.group}`.toLowerCase().includes(needle))
  }, [items, query])

  useEffect(() => {
    setActive(0)
  }, [query])

  if (!open) return null

  const run = (item: Item | undefined) => {
    if (!item) return
    item.run()
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-3 pt-[10vh]"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('commandPalette')}
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <SearchIcon className="h-4 w-4 shrink-0 text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActive((current) => Math.min(current + 1, filtered.length - 1))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActive((current) => Math.max(current - 1, 0))
              } else if (event.key === 'Enter') {
                event.preventDefault()
                run(filtered[active])
              } else if (event.key === 'Escape') {
                onClose()
              }
            }}
            placeholder={t('commandPlaceholder')}
            aria-label={t('commandPlaceholder')}
            className="h-12 min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-muted focus:outline-none"
          />
          <kbd className="rounded border border-line bg-bg px-1.5 py-0.5 text-[10px] font-semibold text-muted">Esc</kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto scroll-area p-1.5">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-[12.5px] text-muted">{t('commandNoResults')}</p>
          ) : (
            filtered.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActive(index)}
                onClick={() => run(item)}
                className={cx(
                  'flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-start',
                  index === active ? 'bg-accentsoft text-accent' : 'text-inksoft hover:bg-bg',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">
                    <LockedText text={item.label} />
                  </span>
                  <span className="block text-[10.5px] text-muted">
                    {item.group}
                    {item.hint ? ` · ${item.hint}` : ''}
                  </span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
              </button>
            ))
          )}
        </div>

        <div className="border-t border-line px-3 py-1.5 text-[10px] text-muted">{t('commandHint')}</div>
      </div>
    </div>
  )
}
