import type { SearchResult } from '../types'

// Europe PMC answers 503 to a request that carries sort=RELEVANCE; its default
// ordering is relevance already, so the parameter only ever cost us the source.
const EUROPE_PMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search'
const EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils'

export type LiveSource = 'europepmc' | 'pubmed'

/** Discriminated result of a literature search. */
export interface SearchLive {
  status: 'ok'
  results: SearchResult[]
  sources: LiveSource[]
}
export interface SearchPartial {
  status: 'partial'
  results: SearchResult[]
  sources: LiveSource[]
  failed: LiveSource[]
}
export interface SearchDemo {
  status: 'demo'
  results: SearchResult[]
  reason: 'empty-query' | 'offline' | 'unreachable'
}
export type SearchResponse = SearchLive | SearchPartial | SearchDemo

export interface SearchDeps {
  fetchImpl?: typeof fetch
  online?: boolean
  limit?: number
  timeoutMs?: number
}

/* ------------------------------- helpers ------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function stripTags(value: string): string {
  return value.replace(/<[^>]+>/g, '')
}

function extractTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'))
  return match ? stripTags(match[1]).trim() : ''
}

function extractAll(block: string, tag: string): string[] {
  const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'gi')
  return [...block.matchAll(pattern)].map((match) => stripTags(match[1]).trim()).filter(Boolean)
}

/* ------------------------------- parsers ------------------------------- */

export function parseEuropePmcResponse(payload: unknown, limit = 6): SearchResult[] {
  if (!isRecord(payload)) return []
  const resultList = payload.resultList
  if (!isRecord(resultList) || !Array.isArray(resultList.result)) return []

  return resultList.result.slice(0, limit).map((raw, index): SearchResult => {
    const record = isRecord(raw) ? raw : {}
    const id = str(record.id) ?? String(index)
    const doi = str(record.doi)
    const source = str(record.source) ?? 'MED'
    return {
      id: `epmc-${id}`,
      kind: 'article',
      title: str(record.title)?.replace(/<[^>]+>/g, '') ?? 'Untitled record',
      source: 'Europe PMC',
      year: str(record.pubYear),
      authors: str(record.authorString),
      journal: str(record.journalTitle),
      abstract: str(record.abstractText)?.replace(/<[^>]+>/g, ''),
      url: doi ? `https://doi.org/${doi}` : `https://europepmc.org/article/${source}/${id}`,
    }
  })
}

export function parsePubMedSearchResponse(payload: unknown): string[] {
  if (!isRecord(payload)) return []
  const result = payload.esearchresult
  if (!isRecord(result) || !Array.isArray(result.idlist)) return []
  return result.idlist.filter((id): id is string => typeof id === 'string' && id.length > 0)
}

export function parsePubMedXml(xml: string): SearchResult[] {
  const articles = [...xml.matchAll(/<PubmedArticle(?:\s[^>]*)?>([\s\S]*?)<\/PubmedArticle>/g)].map((match) => match[1])

  return articles.map((article, index): SearchResult => {
    const pmid = extractTag(article, 'PMID')
    const authors = [...article.matchAll(/<Author(?:\s[^>]*)?>([\s\S]*?)<\/Author>/g)]
      .map((match) => `${extractTag(match[1], 'LastName')} ${extractTag(match[1], 'Initials')}`.trim())
      .filter(Boolean)
      .slice(0, 4)
      .join(', ')

    return {
      id: `pubmed-${pmid || index}`,
      kind: 'article',
      title: extractTag(article, 'ArticleTitle') || 'Untitled record',
      source: 'PubMed',
      year: extractTag(article, 'Year') || extractTag(article, 'MedlineDate').slice(0, 4) || undefined,
      authors: authors || undefined,
      journal: extractTag(article, 'Title') || undefined,
      abstract: extractAll(article, 'AbstractText').join(' ').trim() || undefined,
      url: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : undefined,
    }
  })
}

export function mergeResults(groups: SearchResult[][]): SearchResult[] {
  const merged: SearchResult[] = []
  const seen = new Set<string>()
  for (const group of groups) {
    for (const result of group) {
      const key = result.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 70)
      if (seen.has(key)) continue
      seen.add(key)
      merged.push(result)
    }
  }
  return merged
}

/** No stand-in records: a query with no real match returns nothing. */
export function demoResults(): SearchResult[] {
  return []
}

export function rankByQuery(results: SearchResult[], query: string): SearchResult[] {
  const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 2)
  const score = (result: SearchResult): number => {
    const haystack = `${result.title} ${result.abstract ?? ''}`.toLowerCase()
    return terms.reduce((total, term) => (haystack.includes(term) ? total + 1 : total), 0)
  }
  return [...results].sort((a, b) => score(b) - score(a))
}


/* ------------------------------- network ------------------------------- */

async function fetchWithTimeout(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { signal: controller.signal, headers: { Accept: 'application/json, application/xml, text/xml, */*' } })
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchEuropePmc(
  query: string,
  limit: number,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<SearchResult[]> {
  const url = `${EUROPE_PMC}?query=${encodeURIComponent(query)}&format=json&pageSize=${limit}&resultType=core`
  const response = await fetchWithTimeout(url, fetchImpl, timeoutMs)
  if (!response.ok) throw new Error(`Europe PMC ${response.status}`)
  return parseEuropePmcResponse(await response.json(), limit)
}

export async function fetchPubMed(
  query: string,
  limit: number,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<SearchResult[]> {
  const searchUrl = `${EUTILS}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmode=json&retmax=${limit}&sort=relevance`
  const searchResponse = await fetchWithTimeout(searchUrl, fetchImpl, timeoutMs)
  if (!searchResponse.ok) throw new Error(`PubMed esearch ${searchResponse.status}`)
  const ids = parsePubMedSearchResponse(await searchResponse.json())
  if (ids.length === 0) return []

  const fetchUrl = `${EUTILS}/efetch.fcgi?db=pubmed&id=${ids.join(',')}&retmode=xml`
  const fetchResponse = await fetchWithTimeout(fetchUrl, fetchImpl, timeoutMs)
  if (!fetchResponse.ok) throw new Error(`PubMed efetch ${fetchResponse.status}`)
  return parsePubMedXml(await fetchResponse.text())
}

/**
 * Search Europe PMC and PubMed in parallel.
 * - both reachable  -> 'ok' (results may legitimately be empty)
 * - one reachable   -> 'partial'
 * - neither         -> 'demo' with bundled sample records, so the UI can badge them
 */
export async function searchLiterature(query: string, deps: SearchDeps = {}): Promise<SearchResponse> {
  const trimmed = query.trim()
  if (!trimmed) return { status: 'demo', results: [], reason: 'empty-query' }

  const online = deps.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine)
  if (!online) return { status: 'demo', results: rankByQuery(demoResults(), trimmed), reason: 'offline' }

  const fetchImpl = deps.fetchImpl ?? fetch
  const limit = deps.limit ?? 6
  const timeoutMs = deps.timeoutMs ?? 9000

  const [epmc, pubmed] = await Promise.allSettled([
    fetchEuropePmc(trimmed, limit, fetchImpl, timeoutMs),
    fetchPubMed(trimmed, limit, fetchImpl, timeoutMs),
  ])

  const sources: LiveSource[] = []
  const failed: LiveSource[] = []
  const groups: SearchResult[][] = []

  if (epmc.status === 'fulfilled') {
    sources.push('europepmc')
    groups.push(epmc.value)
  } else {
    failed.push('europepmc')
  }
  if (pubmed.status === 'fulfilled') {
    sources.push('pubmed')
    groups.push(pubmed.value)
  } else {
    failed.push('pubmed')
  }

  if (sources.length === 0) {
    return { status: 'demo', results: rankByQuery(demoResults(), trimmed), reason: 'unreachable' }
  }

  const merged = mergeResults(groups)
  // A search for "deltoid" must not answer with a vaccine trial. Keep only the
  // records whose title or abstract actually contains every query term, and if
  // that leaves nothing, return nothing rather than a famous irrelevant paper.
  const terms = trimmed
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.replace(/[^a-z0-9-]/g, ''))
    .filter((term) => term.length > 2)
  const results = terms.length
    ? merged.filter((item) => {
        const haystack = `${item.title ?? ''} ${item.abstract ?? ''}`.toLowerCase()
        return terms.every((term) => haystack.includes(term))
      })
    : merged
  if (failed.length === 0) return { status: 'ok', results, sources }
  return { status: 'partial', results, sources, failed }
}
