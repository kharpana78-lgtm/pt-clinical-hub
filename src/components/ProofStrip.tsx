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
  // The structure count is the one number a reader cannot check by eye, so its
  // derivation travels with it instead of living in a commit message.
  const rows = Array.isArray(structures) ? (structures as Array<{ layer: string }>) : []
  const countLayer = (layer: string) => rows.filter((row) => row.layer === layer).length
  const derivation =
    lang === 'ar'
      ? `${rows.length} = ${countLayer('bones')} عظمًا + ${countLayer('muscles')} عضلة + ${countLayer('ligaments')} رباطًا`
      : `${rows.length} = ${countLayer('bones')} bones + ${countLayer('muscles')} muscles + ${countLayer('ligaments')} ligaments`
  const items = [
    { value: rows.length, label: lang === 'ar' ? 'تركيب تشريحي' : 'anatomy structures', title: derivation },
    { value: (library as { sources: unknown[] }).sources.length, label: lang === 'ar' ? 'بحث مفتوح' : 'open papers', title: lang === 'ar' ? 'من src/data/library.json' : 'from src/data/library.json' },
    { value: (regions as unknown[]).length, label: lang === 'ar' ? 'قسم' : 'sections', title: lang === 'ar' ? 'ست مناطق وواحد للجهاز العصبي' : 'six regions and one for the nervous system' },
    { value: cards + questions, label: lang === 'ar' ? 'سؤال وبطاقة' : 'questions and cards', title: lang === 'ar' ? 'أسئلة الاختبار + بطاقات المراجعة' : 'quiz questions + flashcards' },
  ]

  return (
    <section className="border-t border-white/10 bg-[#0a0b0d] py-24 text-white">
      <dl className="mx-auto grid w-full max-w-[1180px] grid-cols-2 gap-10 px-6 lg:grid-cols-4 lg:px-[72px]">
        {items.map((item) => (
          <div key={item.label} className="text-center" title={item.title}>
            <dd className="text-[44px] font-medium leading-none tabular-nums">{item.value.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en')}</dd>
            <dt className="mt-3 text-[13px] uppercase tracking-[0.08em] text-white/60">{item.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  )
}
