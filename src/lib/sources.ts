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
  // A PubMed search is not a paper. It used to be numbered among the page's
  // references and chipped onto the statement beside it, so a reader saw a citation
  // that was really a query - and the same query sat under a lumbar block and an
  // ankle block. Searches are kept out of the reference list entirely and offered
  // as a search action instead.
  const items = ids
    .map((id) => sourceById(id, lang))
    .filter((item): item is SourceItem => item !== null && item.kind !== 'search')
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

/**
 * The evidence search for a region, as a search and not as a citation.
 *
 * It is built from the region's own name, so the query matches the page it sits on
 * rather than the four fixed queries that were reused everywhere.
 */
export function regionSearchUrl(region: RegionRecord): string {
  const term = `${region.name.en} physiotherapy evidence`.replace(/\s+/g, '+')
  return `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(term).replace(/%2B/g, '+')}`
}

export function citationIndex(sources: SourceItem[], sourceId: string): number {
  const index = sources.findIndex((source) => source.id === sourceId)
  return index >= 0 ? index + 1 : 0
}


/** The region catalogue, for pages that list them without a current region. */
export const regions = catalogRegions
