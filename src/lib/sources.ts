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
  const items = ids.map((id) => sourceById(id, lang)).filter((item): item is SourceItem => item !== null)
  // Blocks can carry their own citation (open-access papers). Those belong in the
  // page's source list too, not only on the block.
  const seen = new Set(items.map((item) => item.url))
  for (const blocks of Object.values(region.tabs)) {
    for (const block of blocks ?? []) {
      for (const source of block.sources ?? []) {
        if (seen.has(source.url)) continue
        seen.add(source.url)
        items.push({
          id: source.url,
          title: source.title,
          publisher: source.journal || '',
          year: source.year || '',
          url: source.url,
          note: source.licence,
          kind: 'paper',
        })
      }
    }
  }
  return items
}

export function citationIndex(sources: SourceItem[], sourceId: string): number {
  const index = sources.findIndex((source) => source.id === sourceId)
  return index >= 0 ? index + 1 : 0
}


/** The region catalogue, for pages that list them without a current region. */
export const regions = catalogRegions
