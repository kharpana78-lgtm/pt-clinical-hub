import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Lang, LocalizedText } from '../types'
import { translate, type StringKey } from './strings'

interface LangContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  toggleLang: () => void
  t: (key: StringKey) => string
  L: (value: LocalizedText) => string
}

const LangContext = createContext<LangContextValue | null>(null)

function initialLang(): Lang {
  try {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = params.get('lang')
    if (fromUrl === 'ar' || fromUrl === 'en') return fromUrl
    const stored = localStorage.getItem('hub.lang')
    if (stored === 'ar' || stored === 'en') return stored
  } catch {
    /* ignore */
  }
  // Arabic is the product's language. A blank profile opens in Arabic whatever
  // the browser locale says; English is the toggle, and a choice is remembered.
  return 'ar'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem('hub.lang', lang)
    } catch {
      /* ignore */
    }
  }, [lang])

  const setLang = useCallback((next: Lang) => setLangState(next), [])
  const toggleLang = useCallback(() => setLangState((current) => (current === 'en' ? 'ar' : 'en')), [])
  const t = useCallback((key: StringKey) => translate(key, lang), [lang])
  // A field missing in the current language falls back to the other one rather
  // than rendering an empty heading, which is what a bare number on a card was.
  const L = useCallback(
    (value: LocalizedText) => (lang === 'ar' ? value.ar || value.en : value.en || value.ar),
    [lang],
  )

  const value = useMemo<LangContextValue>(() => ({ lang, setLang, toggleLang, t, L }), [lang, setLang, toggleLang, t, L])

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export function useLang(): LangContextValue {
  const ctx = useContext(LangContext)
  if (!ctx) throw new Error('useLang must be used inside LanguageProvider')
  return ctx
}
