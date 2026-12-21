import { describe, expect, it } from 'vitest'
import { parseRoute, routeToHash } from './router'

describe('route parsing', () => {
  it('defaults the chip to all when the URL has none', () => {
    expect(parseRoute('#/search?q=rotator%20cuff').chip).toBe('all')
  })

  it('keeps a known chip and ignores an unknown one', () => {
    expect(parseRoute('#/search?chip=books').chip).toBe('books')
    expect(parseRoute('#/search?chip=bogus').chip).toBe('all')
  })

  it('parses region, tab and case routes', () => {
    expect(parseRoute('#/region/shoulder/tests')).toMatchObject({ view: 'region', region: 'shoulder', tab: 'tests' })
    expect(parseRoute('#/case/case-rc-tear')).toMatchObject({ view: 'case', caseId: 'case-rc-tear' })
    expect(parseRoute('#/flashcards').view).toBe('flashcards')
  })

  it('round-trips the search query and chip', () => {
    const route = parseRoute('#/search')
    const hash = routeToHash({ ...route, q: 'neer test', chip: 'research' })
    const parsed = parseRoute(hash)
    expect(parsed.q).toBe('neer test')
    expect(parsed.chip).toBe('research')
  })
})
