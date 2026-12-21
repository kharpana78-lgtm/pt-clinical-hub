import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { SourceItem } from '../types'

export type PanelTab = 'assistant' | 'sources'

interface PanelContextValue {
  open: boolean
  tab: PanelTab
  focusSourceId: string | null
  pageSources: SourceItem[]
  openAssistant: () => void
  openSources: (focusSourceId?: string) => void
  openSource: (sourceId: string) => void
  close: () => void
  setTab: (tab: PanelTab) => void
  setPageSources: (sources: SourceItem[]) => void
}

const PanelContext = createContext<PanelContextValue | null>(null)

function initialPanel(): { open: boolean; tab: PanelTab } {
  try {
    const value = new URLSearchParams(window.location.search).get('panel')
    if (value === 'assistant' || value === 'sources') return { open: true, tab: value }
  } catch {
    /* ignore */
  }
  return { open: false, tab: 'assistant' }
}

export function PanelProvider({ children }: { children: ReactNode }) {
  const initial = initialPanel()
  const [open, setOpen] = useState(initial.open)
  const [tab, setTabState] = useState<PanelTab>(initial.tab)
  const [focusSourceId, setFocusSourceId] = useState<string | null>(null)
  const [pageSources, setPageSourcesState] = useState<SourceItem[]>([])

  const openAssistant = useCallback(() => {
    setTabState('assistant')
    setOpen(true)
  }, [])

  const openSources = useCallback((focus?: string) => {
    setFocusSourceId(focus ?? null)
    setTabState('sources')
    setOpen(true)
  }, [])

  const openSource = useCallback((sourceId: string) => {
    setFocusSourceId(sourceId)
    setTabState('sources')
    setOpen(true)
  }, [])

  const close = useCallback(() => setOpen(false), [])
  const setTab = useCallback((next: PanelTab) => setTabState(next), [])
  const setPageSources = useCallback((sources: SourceItem[]) => setPageSourcesState(sources), [])

  const value = useMemo<PanelContextValue>(
    () => ({ open, tab, focusSourceId, pageSources, openAssistant, openSources, openSource, close, setTab, setPageSources }),
    [open, tab, focusSourceId, pageSources, openAssistant, openSources, openSource, close, setTab, setPageSources],
  )

  return <PanelContext.Provider value={value}>{children}</PanelContext.Provider>
}

export function usePanel(): PanelContextValue {
  const ctx = useContext(PanelContext)
  if (!ctx) throw new Error('usePanel must be used inside PanelProvider')
  return ctx
}
