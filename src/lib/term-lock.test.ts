import { describe, expect, it } from 'vitest'
import { countLockedTerms, splitLocked } from './term-lock'

describe('term lock', () => {
  it('leaves English text untouched', () => {
    const segments = splitLocked('The Neer test loads the cuff.', 'en')
    expect(segments).toHaveLength(1)
    expect(segments[0].locked).toBe(false)
  })

  it('locks a medical term inside Arabic text', () => {
    const segments = splitLocked('اختبار Neer test مفيد للاستبعاد.', 'ar')
    const locked = segments.filter((segment) => segment.locked).map((segment) => segment.text)
    expect(locked).toContain('Neer test')
  })

  it('preserves the original casing of the matched term', () => {
    const segments = splitLocked('يُستخدم mri في التقييم.', 'ar')
    const locked = segments.find((segment) => segment.locked)
    expect(locked?.text).toBe('mri')
  })

  it('prefers the longest term', () => {
    const segments = splitLocked('Rotator cuff tear شائع.', 'ar')
    const locked = segments.filter((segment) => segment.locked).map((segment) => segment.text)
    expect(locked).toEqual(['Rotator cuff tear'])
  })

  it('counts locked terms', () => {
    expect(countLockedTerms('MRI و Ultrasound ثم Neer test')).toBe(3)
    expect(countLockedTerms('لا مصطلحات هنا')).toBe(0)
  })

  it('handles empty input', () => {
    expect(splitLocked('', 'ar')).toEqual([{ text: '', locked: false }])
  })
})
