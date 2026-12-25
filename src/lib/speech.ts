/*
Voice picking and mixed-language delivery for the spoken summary.

The text is the summary the model already produced, so audio never costs an
extra call. The device voice does the speaking; this module only chooses the
best installed Arabic voice, splits Arabic from English terms so each phrase is
spoken with the right language hint, and inserts pauses.
*/


export interface VoiceChoice {
  name: string
  lang: string
}

/** iOS ships Maged for Arabic; prefer it, then any ar voice by quality order. */
const PREFERRED = ['maged', 'laila', 'tarik', 'majed', 'ar-eg', 'ar-sa', 'ar-xa', 'ar']

export function pickArabicVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const arabic = voices.filter((voice) => voice.lang.toLowerCase().startsWith('ar'))
  return arabic.sort((a, b) => {
    const rank = (voice: SpeechSynthesisVoice) => {
      const name = `${voice.name} ${voice.lang}`.toLowerCase()
      const index = PREFERRED.findIndex((token) => name.includes(token))
      return index === -1 ? PREFERRED.length : index
    }
    return rank(a) - rank(b)
  })
}

export function bestArabicVoice(voices: SpeechSynthesisVoice[], chosenName?: string): SpeechSynthesisVoice | null {
  const arabic = pickArabicVoices(voices)
  if (!arabic.length) return null
  if (chosenName) {
    const chosen = arabic.find((voice) => voice.name === chosenName)
    if (chosen) return chosen
  }
  return arabic[0]
}

const LATIN = /[A-Za-z][A-Za-z0-9'’\-/. ]*[A-Za-z0-9.]/

/**
 * Splits a mixed Arabic/English line into phrases, so the English medical terms
 * are spoken by an English voice rather than mangled by the Arabic one.
 */
export function splitPhrases(text: string): Array<{ text: string; lang: 'ar' | 'en' }> {
  const parts: Array<{ text: string; lang: 'ar' | 'en' }> = []
  let buffer = ''
  let bufferLang: 'ar' | 'en' = 'ar'
  const push = () => {
    const trimmed = buffer.trim()
    if (trimmed) parts.push({ text: trimmed, lang: bufferLang })
    buffer = ''
  }
  for (const chunk of text.split(/(\s+)/)) {
    const isLatin = LATIN.test(chunk)
    const chunkLang: 'ar' | 'en' = isLatin ? 'en' : 'ar'
    if (chunkLang !== bufferLang) {
      push()
      bufferLang = chunkLang
    }
    buffer += chunk
  }
  push()
  return parts
}

export interface SpeakPlan {
  intro: string
  phrases: Array<{ text: string; lang: 'ar' | 'en'; pauseAfterMs: number }>
}

/** Builds the delivery: a short intro, the summary in phrases, a pause between paragraphs. */
export function buildSpeakPlan(title: string, summary: string, introTemplate: string): SpeakPlan {
  const paragraphs = summary.split(/\n{2,}|(?<=[.!?])\s+(?=[A-Za-z\u0600-\u06FF])/).filter((line) => line.trim())
  const phrases: SpeakPlan['phrases'] = []
  paragraphs.forEach((paragraph, index) => {
    const parts = splitPhrases(paragraph)
    parts.forEach((part, position) => {
      const last = position === parts.length - 1
      phrases.push({ ...part, pauseAfterMs: last ? 420 : 120 })
    })
    if (index < paragraphs.length - 1) phrases.push({ text: '', lang: 'ar', pauseAfterMs: 260 })
  })
  return { intro: `${introTemplate} ${title}`, phrases }
}
