import { describe, expect, it } from 'vitest'
import { summaryParts } from './lectureSummary'
import type { SavedLecture } from './lectures'

function lecture(packs: Record<string, { summary?: string }>, titles: string[]): SavedLecture {
  return {
    id: 'l1',
    title: 'Lecture',
    fileName: 'file.pdf',
    sizeBytes: 1,
    pageCount: 2,
    charCount: 900,
    sectionCount: titles.length,
    partCount: titles.length,
    createdAt: 0,
    updatedAt: 0,
    openedAt: 0,
    sections: titles.map((title, index) => ({ id: `s${index}`, title, text: 'text '.repeat(120), pages: [index + 1] })),
    packs: Object.fromEntries(
      Object.entries(packs).map(([id, value]) => [id, { study: { summary: value.summary ?? '' } }]),
    ) as unknown as SavedLecture['packs'],
    attempts: {},
  }
}

describe('summaryParts', () => {
  it('lists the parts it can use and the parts still missing', () => {
    const { ready, missing } = summaryParts(lecture({ s0: { summary: 'a' }, s1: { summary: '' } }, ['One', 'Two']))
    expect(ready.map((part) => part.title)).toEqual(['One'])
    expect(missing).toEqual(['Two'])
  })

  it('never treats an empty summary as material', () => {
    const { ready, missing } = summaryParts(lecture({ s0: { summary: '   ' } }, ['One']))
    expect(ready).toEqual([])
    expect(missing).toEqual(['One'])
  })

  it('counts a part with no pack at all as missing', () => {
    const { ready, missing } = summaryParts(lecture({ s0: { summary: 'a' } }, ['One', 'Two']))
    expect(ready).toHaveLength(1)
    expect(missing).toEqual(['Two'])
  })
})
