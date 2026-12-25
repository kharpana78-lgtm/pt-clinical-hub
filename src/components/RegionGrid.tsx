import { useLang } from '../i18n/LanguageProvider'
import regions from '../data/regions.json'
import library from '../data/library.json'
import type { Route } from '../lib/router'
import type { RegionRecord } from '../types'

/**
 * The way into the site. Counts are read from the region records themselves, and
 * the source wordmarks in the search band come from the library file.
 */
export function RegionGrid({ onNavigate }: { onNavigate: (route: Route) => void }) {
  const { lang } = useLang()
  const records = regions as RegionRecord[]
  const papers = (library as { sources: Array<{ journal?: string }> }).sources
  const journals = Array.from(new Set(papers.map((paper) => paper.journal).filter(Boolean))).slice(0, 8) as string[]

  return (
    <section className="border-t border-white/10 bg-[#0a0b0d] pb-24 pt-24 text-white">
      <div className="mx-auto w-full max-w-[1180px] px-6 lg:px-[72px]">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {records.map((region) => {
            const sections = Object.values(region.tabs).reduce((total, blocks) => total + (blocks?.length ?? 0), 0)
            return (
              <button
                key={region.id}
                type="button"
                onClick={() => onNavigate({ ...({} as Route), view: 'region', region: region.id, tab: 'anatomy' })}
                className="group relative flex h-[172px] flex-col justify-between overflow-hidden rounded-2xl border border-white/12 bg-[#0d0f12] p-6 text-start transition-colors hover:border-white/35"
              >
                <span className="block text-[17px] font-medium">{region.name[lang]}</span>
                <span className="mt-1 block text-[13px] text-white/55">
                  {sections} {lang === 'ar' ? 'قسمًا' : 'sections'} · {region.redFlags.length} {lang === 'ar' ? 'علامة خطر' : 'red flags'}
                </span>
                <span className="text-[13px] text-white/40 transition-colors group-hover:text-white/80">
                  {lang === 'ar' ? 'افتح' : 'Open'} <span className="inline-block transition-transform group-hover:-translate-x-1">←</span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-16 flex flex-col items-center">
          <input
            type="search"
            placeholder={
              lang === 'ar'
                ? `ابحث في ${papers.length.toLocaleString('ar-EG')} بحثًا مفتوحًا`
                : `Search ${papers.length} open papers`
            }
            className="h-14 w-full max-w-[640px] rounded-xl border border-white/20 bg-transparent px-5 text-[15px] text-white placeholder:text-white/40 focus:border-white/50 focus:outline-none"
          />
          <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[13px] text-white/40">
            {journals.map((journal) => (
              <span key={journal}>{journal}</span>
            ))}
          </p>
        </div>
      </div>
    </section>
  )
}
