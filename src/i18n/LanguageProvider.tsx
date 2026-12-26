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
    (value: LocalizedText) => {
      const text = lang === 'ar' ? value.ar || value.en : value.en || value.ar
      return lang === 'ar' ? isolateLatin(text) : text
    },
    [lang],
  )

  const value = useMemo<LangContextValue>(() => ({ lang, setLang, toggleLang, t, L }), [lang, setLang, toggleLang, t, L])

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}


/**
 * Latin words inside an Arabic sentence are laid out as separate right-to-left
 * units, so "Medial meniscal tear" came out as "meniscal tear Medial" and the
 * Arabic page looked machine-made even where the translation was right. A
 * Unicode isolate around each Latin run tells the bidi algorithm to lay that run
 * out left to right as one unit. It is a character, not markup, so it survives
 * sanitising and works in every place a string is rendered.
 */
export function isolateLatin(text: string): string {
  if (!text) return text
  return text.replace(/[A-Za-z][A-Za-z0-9]*(?:[ \u00A0/'\u2019-][A-Za-z0-9]+)*/g, (run) => `\u2066${run}\u2069`)
}

export function useLang(): LangContextValue {
  const ctx = useContext(LangContext)
  if (!ctx) throw new Error('useLang must be used inside LanguageProvider')
  return ctx
}
