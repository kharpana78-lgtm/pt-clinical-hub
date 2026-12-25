import type { Lang, RegionRecord, SourceItem, SourceRecord } from '../types'
import sourcesData from '../data/sources.json'
import regionsData from '../data/regions.json'

const catalog = sourcesData as SourceRecord[]
const catalogRegions = regionsData as RegionRecord[]

export function sourceById(id: string, lang: Lang): SourceItem | null {
  const record = catalog.find((entry) => entry.id === id)
  if (!record) return null
  return {
    id: record.id,
    title: record.title[lang],
    publisher: record.publisher,
    year: record.year,
    url: record.url,
    note: record.note[lang],
    kind: record.kind,
  }
}

/** Sources used by the region currently on screen, in page order. */
export function regionSources(region: RegionRecord, lang: Lang): SourceItem[] {
  const ids: string[] = []
  for (const blocks of Object.values(region.tabs)) {
    for (const block of blocks ?? []) {
      if (block.sourceId && !ids.includes(block.sourceId)) ids.push(block.sourceId)
    }
  }
  for (const row of region.testTable ?? []) {
    if (row.sourceId && !ids.includes(row.sourceId)) ids.push(row.sourceId)
  }
  return ids.map((id) => sourceById(id, lang)).filter((item): item is SourceItem => item !== null)
}

export function citationIndex(sources: SourceItem[], sourceId: string): number {
  const index = sources.findIndex((source) => source.id === sourceId)
  return index >= 0 ? index + 1 : 0
}


/** The region catalogue, for pages that list them without a current region. */
export const regions = catalogRegions
