import { describe, expect, it } from 'vitest'
import { swapCheck, pairedReview } from '/workspace/pt-hub/src/lib/study'

const SOURCE = `The Landau reflex is tested with the infant prone, supported under the chest.
Positive response: Head, neck and legs extend.
Negative response: Spine and legs remain in flexed position.
Age 3-12 months.`

const base = {
  summary: '',
  keyPoints: [],
  practical: [],
  questions: [],
  examPrediction: [],
  tables: [],
  flashcards: [],
  mindMap: [],
  spokenSummary: '',
}

describe('swapCheck', () => {
  it('refuses the inverted Landau summary', () => {
    const study = {
      ...base,
      summary:
        'رد فعل Landau يُجرى على المريض في وضعية prone عبر رفع الرأس. الاستجابة الإيجابية هي بقاء العمود الفقري والساقين في وضعية flexed، بينما تُلاحظ الاستجابة السلبية عادةً بين 3 إلى 12 شهرًا.',
    }
    const found = swapCheck(study as never, SOURCE)
    expect(found.length).toBeGreaterThan(0)
    expect(found[0].part).toBe('summary')
  })

  it('passes the corrected summary', () => {
    const study = {
      ...base,
      summary:
        'الاستجابة الإيجابية هي امتداد الرأس والرقبة والساقين. الاستجابة السلبية هي بقاء العمود الفقري والساقين في وضعية flexed. الرد طبيعي من عمر 3 إلى 12 شهرًا.',
    }
    expect(swapCheck(study as never, SOURCE)).toEqual([])
  })

  it('refuses a range moved to the wrong side when the source gives it to one', () => {
    const source = 'Positive response: Head, neck and legs extend for 3 to 12 months.\nNegative response: Spine and legs remain in flexed position.'
    const study = {
      ...base,
      summary:
        'الاستجابة الإيجابية هي امتداد الرأس والرقبة والساقين. الاستجابة السلبية هي بقاء العمود الفقري والساقين في وضعية flexed من 3 إلى 12 شهرًا.',
    }
    expect(swapCheck(study as never, source).length).toBeGreaterThan(0)
  })

  it('leaves a plain opposition alone unless the line frames it as a contrast', () => {
    const plain = { ...base, summary: 'الفحص يقيس ثني وبسط الركبة.' }
    expect(pairedReview(plain as never)).toEqual([])
    const contrast = { ...base, summary: 'الاستجابة الطبيعية ثني، بينما بسط الركبة يظهر لاحقًا.' }
    expect(pairedReview(contrast as never).length).toBeGreaterThan(0)
  })

  it('names the pair lines for review', () => {
    const study = { ...base, summary: 'الاستجابة الإيجابية امتداد، والاستجابة السلبية ثني.' }
    expect(pairedReview(study as never).length).toBeGreaterThan(0)
  })
})
