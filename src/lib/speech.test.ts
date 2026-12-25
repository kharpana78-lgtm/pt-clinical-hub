import { describe, expect, it } from 'vitest'
import { buildSpeakPlan, pickArabicVoices, splitPhrases } from './speech'

const voice = (name: string, lang: string) => ({ name, lang, default: false, localService: true, voiceURI: name }) as SpeechSynthesisVoice

describe('voice picking', () => {
  it('puts Maged first when it is installed', () => {
    const voices = [voice('Ting-Ting', 'zh-CN'), voice('Sara', 'ar-EG'), voice('Maged', 'ar-SA')]
    expect(pickArabicVoices(voices)[0].name).toBe('Maged')
  })

  it('returns nothing when no Arabic voice is installed', () => {
    expect(pickArabicVoices([voice('Samantha', 'en-US')])).toEqual([])
  })
})

describe('splitPhrases', () => {
  it('keeps an English medical term in an English phrase', () => {
    const parts = splitPhrases('الـ Supraspinatus بيبدأ أول 15 degrees من abduction')
    expect(parts.filter((part) => part.lang === 'en').map((part) => part.text).join(' ')).toContain('Supraspinatus')
    expect(parts.some((part) => part.lang === 'ar')).toBe(true)
  })
})

describe('buildSpeakPlan', () => {
  it('opens with an intro and pauses between paragraphs', () => {
    const plan = buildSpeakPlan('Rotator cuff', 'الملخص الأول.\n\nالملخص التاني.', 'ملخص الجزء:')
    expect(plan.intro).toContain('Rotator cuff')
    expect(plan.phrases.some((phrase) => phrase.pauseAfterMs > 200)).toBe(true)
    expect(plan.phrases.map((phrase) => phrase.text).join(' ')).toContain('التاني')
  })
})
