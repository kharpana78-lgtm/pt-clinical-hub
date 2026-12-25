import { useLang } from '../i18n/LanguageProvider'
import structures from '../data/structures.json'
import library from '../data/library.json'
import regions from '../data/regions.json'
import flashcards from '../data/flashcards.json'
import quiz from '../data/quiz.json'

/**
 * Four numbers, all read from the files that hold them. Nothing here is typed in
 * by hand and nothing is a projection: if a number is not real, the item is not
 * on the page.
 */
export function ProofStrip() {
  const { lang } = useLang()
  const cards = (flashcards as { decks: Array<{ cards: unknown[] }> }).decks.reduce((total, deck) => total + deck.cards.length, 0)
  const questions = (quiz as { quizzes: Array<{ questions: unknown[] }> }).quizzes.reduce((total, set) => total + set.questions.length, 0)
  const items = [
    { value: Array.isArray(structures) ? structures.length : 0, label: lang === 'ar' ? 'تركيب تشريحي' : 'anatomy structures' },
    { value: (library as { sources: unknown[] }).sources.length, label: lang === 'ar' ? 'بحث مفتوح' : 'open papers' },
    { value: (regions as unknown[]).length, label: lang === 'ar' ? 'قسم بمصادره' : 'sourced sections' },
    { value: cards + questions, label: lang === 'ar' ? 'سؤال وبطاقة' : 'questions and cards' },
  ]

  return (
    <section className="border-t border-white/10 bg-[#0a0b0d] py-24 text-white">
      <dl className="mx-auto grid w-full max-w-[1180px] grid-cols-2 gap-10 px-6 lg:grid-cols-4 lg:px-[72px]">
        {items.map((item) => (
          <div key={item.label} className="text-center">
            <dd className="text-[44px] font-medium leading-none tabular-nums">{item.value.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en')}</dd>
            <dt className="mt-3 text-[13px] uppercase tracking-[0.08em] text-white/60">{item.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  )
}
