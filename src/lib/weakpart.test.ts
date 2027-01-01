import { describe, expect, it } from 'vitest'
import { weakPart } from './study'

const ar = (n: number) => 'نص '.repeat(n)

describe('weakPart', () => {
  it('rejects an English mind map', () => {
    const study = { mindMap: [
      { label: 'Neuromuscular diseases', children: ['Definition', 'Classification'] },
      { label: 'Definition', children: ['Acquired', 'Inherited'] },
      { label: 'Classification', children: ['Anterior horn', 'Peripheral nerve'] },
    ] } as never
    expect(weakPart('map', study, 0)).toBe(true)
  })
  it('accepts an Arabic mind map', () => {
    const study = { mindMap: [
      { label: 'أمراض العضلات والأعصاب', children: ['التعريف', 'التصنيف'] },
      { label: 'التعريف', children: ['مكتسبة', 'وراثية'] },
      { label: 'التصنيف', children: ['القرن الأمامي', 'العصب المحيطي'] },
    ] } as never
    expect(weakPart('map', study, 0)).toBe(false)
  })
  it('rejects a card set thinner than the pack it replaces', () => {
    const study = { flashcards: Array.from({ length: 15 }, (_, i) => ({ front: 'q' + i, back: ar(3) })) } as never
    expect(weakPart('cards', study, 20)).toBe(true)
    expect(weakPart('cards', study, 10)).toBe(false)
  })
})
