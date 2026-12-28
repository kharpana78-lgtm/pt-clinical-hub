import { useLang } from '../i18n/LanguageProvider'
import { usePanel } from '../lib/panel'
import { citationIndex } from '../lib/sources'
import type { SourceItem } from '../types'

/**
 * Inline citation chip. Opens the source in the right panel.
 * The number matches the source rail for the page.
 */
export function CitationChip({ sources, sourceId, label }: { sources: SourceItem[]; sourceId: string; label?: string }) {
  const { openSource } = usePanel()
  const { lang } = useLang()
  const index = citationIndex(sources, sourceId)
  if (!index) return null
  const source = sources[index - 1]
  // A search is not a source: it never takes a citation number.
  if (source?.kind === 'search') return null
  return (
    <button
      type="button"
      onClick={() => openSource(sourceId)}
      title={source?.title ?? 'Source'}
      aria-label={`Source ${index}: ${source?.title ?? ''}`}
      className="mx-1 inline-flex h-[17px] min-w-[17px] translate-y-[-1px] items-center justify-center rounded-full border border-accent bg-accentsoft px-1 align-middle text-[10px] font-bold leading-none text-accent hover:bg-accent hover:text-accentink"
    >
      {label ?? (lang === 'ar' ? String(index).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : index)}
    </button>
  )
}
