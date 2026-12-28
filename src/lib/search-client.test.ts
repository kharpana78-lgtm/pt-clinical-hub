import { describe, expect, it } from 'vitest'
import {
  demoResults,
  mergeResults,
  parseEuropePmcResponse,
  parsePubMedSearchResponse,
  parsePubMedXml,
  rankByQuery,
  searchLiterature,
} from './search-client'

const europePmcPayload = {
  resultList: {
    result: [
      {
        id: '12345',
        source: 'MED',
        title: '<i>Rotator cuff</i> exercise: a trial',
        authorString: 'Sample A, Example B',
        journalTitle: 'Sample Journal',
        pubYear: '2021',
        abstractText: 'Adults with shoulder pain improved with exercise.',
        doi: '10.1000/sample',
      },
    ],
  },
}

const pubMedXml = `<?xml version="1.0"?>
<PubmedArticleSet>
  <PubmedArticle>
    <MedlineCitation>
      <PMID Version="1">998877</PMID>
      <Article>
        <Journal>
          <JournalIssue><PubDate><Year>2019</Year></PubDate></JournalIssue>
          <Title>Sample Journal of Manual Therapy</Title>
        </Journal>
        <ArticleTitle>Diagnostic accuracy of the <i>Neer test</i></ArticleTitle>
        <Abstract>
          <AbstractText Label="BACKGROUND">Shoulder pain is common.</AbstractText>
          <AbstractText Label="RESULTS">Sensitivity was 0.79.</AbstractText>
        </Abstract>
        <AuthorList>
          <Author><LastName>Sample</LastName><Initials>AB</Initials></Author>
        </AuthorList>
      </Article>
    </MedlineCitation>
  </PubmedArticle>
</PubmedArticleSet>`

function jsonResponse(payload: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  } as unknown as Response
}

function textResponse(body: string): Response {
  return {
    ok: true,
    status: 200,
    json: async () => ({}),
    text: async () => body,
  } as unknown as Response
}

function failingResponse(status = 500): Response {
  return {
    ok: false,
    status,
    json: async () => ({}),
    text: async () => '',
  } as unknown as Response
}

describe('Europe PMC parsing', () => {
  it('maps records and strips markup', () => {
    const results = parseEuropePmcResponse(europePmcPayload)
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      source: 'Europe PMC',
      year: '2021',
      title: 'Rotator cuff exercise: a trial',
      url: 'https://doi.org/10.1000/sample',
    })
  })

  it('returns an empty array for junk payloads', () => {
    expect(parseEuropePmcResponse(null)).toEqual([])
    expect(parseEuropePmcResponse({ resultList: { result: 'nope' } })).toEqual([])
  })
})

describe('PubMed parsing', () => {
  it('reads the id list', () => {
    expect(parsePubMedSearchResponse({ esearchresult: { idlist: ['1', '2'] } })).toEqual(['1', '2'])
    expect(parsePubMedSearchResponse({})).toEqual([])
  })

  it('reads article fields from efetch XML', () => {
    const [article] = parsePubMedXml(pubMedXml)
    expect(article.title).toBe('Diagnostic accuracy of the Neer test')
    expect(article.year).toBe('2019')
    expect(article.authors).toBe('Sample AB')
    expect(article.abstract).toContain('Sensitivity was 0.79.')
    expect(article.url).toBe('https://pubmed.ncbi.nlm.nih.gov/998877/')
  })
})

describe('merging and ranking', () => {
  it('dedupes by normalized title', () => {
    const a = [{ id: '1', kind: 'article' as const, title: 'Neer test accuracy', source: 'PubMed' }]
    const b = [{ id: '2', kind: 'article' as const, title: 'neer TEST accuracy!', source: 'Europe PMC' }]
    expect(mergeResults([a, b])).toHaveLength(1)
  })

  it('ranks results that match the query first', () => {
    const results = [
      { id: '1', kind: 'article' as const, title: 'Knee osteoarthritis', source: 'PubMed' },
      { id: '2', kind: 'article' as const, title: 'Rotator cuff tear repair', source: 'PubMed' },
    ]
    expect(rankByQuery(results, 'rotator cuff')[0].id).toBe('2')
  })
})

describe('searchLiterature', () => {
  it('says it is offline instead of inventing results', async () => {
    // This test used to require demo rows here. There are none on purpose: a made-up
    // citation on a clinical site is worse than an empty list, and the page has no
    // way to tell him which rows it invented. Offline the answer is the reason plus
    // whatever the last real search cached on this device.
    const response = await searchLiterature('rotator cuff', { online: false })
    expect(response.status).toBe('demo')
    if (response.status === 'demo') {
      expect(response.reason).toBe('offline')
      expect(response.results).toEqual([])
      expect(response.results.some((result) => result.isDemo)).toBe(false)
    }
  })

  it('returns an empty-query demo response without calling the network', async () => {
    const response = await searchLiterature('   ')
    expect(response).toMatchObject({ status: 'demo', reason: 'empty-query', results: [] })
  })

  it('falls back to demo data when both sources fail', async () => {
    const fetchImpl = (async () => failingResponse(503)) as unknown as typeof fetch
    const response = await searchLiterature('neer test', { fetchImpl, online: true })
    expect(response.status).toBe('demo')
    if (response.status === 'demo') expect(response.reason).toBe('unreachable')
    expect(response.results.every((result) => result.isDemo)).toBe(true)
  })

  it('reports a partial result when one source fails', async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('ebi.ac.uk')) return jsonResponse(europePmcPayload)
      return failingResponse(500)
    }) as unknown as typeof fetch

    const response = await searchLiterature('rotator cuff', { fetchImpl, online: true })
    expect(response.status).toBe('partial')
    if (response.status === 'partial') {
      expect(response.failed).toEqual(['pubmed'])
      expect(response.results[0].source).toBe('Europe PMC')
    }
  })

  it('returns ok when both sources respond, even with zero results', async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('ebi.ac.uk')) return jsonResponse({ resultList: { result: [] } })
      if (url.includes('esearch')) return jsonResponse({ esearchresult: { idlist: [] } })
      return textResponse('')
    }) as unknown as typeof fetch

    const response = await searchLiterature('nothing here', { fetchImpl, online: true })
    expect(response.status).toBe('ok')
    expect(response.results).toEqual([])
  })

  it('keeps the bundled demo records available for fallback', () => {
    expect(demoResults().every((record) => record.isDemo)).toBe(true)
  })
})
