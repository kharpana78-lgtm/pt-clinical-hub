import { useEffect, useState } from 'react'
import { Anatomy3D } from './Anatomy3D'
import { readSceneLayer, writeSceneLayer, SCENE_LAYERS } from '../lib/scene'
import type { Layer } from '../lib/anatomy'
import { useLang } from '../i18n/LanguageProvider'
import type { Route } from '../lib/router'
import { cx } from './ui'
import library from '../data/library.json'
import anatomyIndex from '../data/structures.json'

const LABEL: Record<Layer, { en: string; ar: string }> = {
  bones: { en: 'Bone', ar: 'العظم' },
  muscles: { en: 'Muscle', ar: 'العضلة' },
  ligaments: { en: 'Ligaments', ar: 'الأربطة' },
  vessels: { en: 'Vessels', ar: 'الأوعية' },
  nerves: { en: 'Nerves', ar: 'الأعصاب' },
}

/**
 * The landing stage: words on the left, the real model bleeding off the right and
 * the bottom. The layer rail is a live control, and the choice is the same state
 * the full stage reads, so it does not reset when he opens a region.
 */
export function LandingHero({ onNavigate }: { onNavigate: (route: Route) => void }) {
  const { lang } = useLang()
  const [layer, setLayer] = useState<Layer>(() => readSceneLayer())
  // Proof numbers come from the real data files, never typed in.
  const structureRows = Array.isArray(anatomyIndex) ? (anatomyIndex as Array<{ layer: string }>) : []
  const structures = structureRows.length
  const layerCount = (layer: string) => structureRows.filter((row) => row.layer === layer).length
  const derivation =
    lang === 'ar'
      ? `${structures} = ${layerCount('bones')} عظمًا + ${layerCount('muscles')} عضلة + ${layerCount('ligaments')} رباطًا`
      : `${structures} = ${layerCount('bones')} bones + ${layerCount('muscles')} muscles + ${layerCount('ligaments')} ligaments`
  const sources = (library as { sources?: unknown[] }).sources?.length ?? 0

  useEffect(() => {
    writeSceneLayer(layer)
  }, [layer])

  const copy =
    lang === 'ar'
      ? {
          eyebrow: `${structures.toLocaleString('ar-EG')} تركيبًا · ${sources.toLocaleString('ar-EG')} بحثًا مفتوحًا`,
          headline: ['شوف الجسم', 'افتح المرجع', 'ذاكر الحالة.'],
          sub: 'تشريح 3D، مراجع مفتوحة بمصادرها، وحزم مذاكرة من محاضراتك — في منصة واحدة.',
          primary: 'ابدأ بالتشريح',
          secondary: 'شوف حزمة مذاكرة',
          caption: 'اسحب للدوران · اضغط أي تركيب لعزله',
        }
      : {
          eyebrow: `${structures.toLocaleString('en')} structures · ${sources} open papers`,
          headline: ['See the body', 'Open the source', 'Study the case.'],
          sub: '3D anatomy, open references with their sources, and study packs from your own lectures, in one place.',
          primary: 'Start with anatomy',
          secondary: 'See a study pack',
          caption: 'Drag to rotate · tap a structure to isolate it',
        }

  return (
    <section className="relative isolate flex min-h-[calc(100vh-64px)] flex-col overflow-hidden bg-[#0a0b0d] text-white">
      <div className="mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-12 lg:pe-[72px]">
        <div className="order-2 flex flex-col justify-center px-5 pb-8 pt-2 sm:px-8 lg:order-1 lg:col-span-5 lg:pb-24 lg:pt-0 lg:ps-0">
          <span className="mb-4 block h-[2px] w-10 bg-[#d14343]" aria-hidden="true" />
          <p className="text-[12px] uppercase tracking-[0.08em] text-white/60"><span title={derivation}>{copy.eyebrow}</span></p>
          <h1 className="mt-4 text-[36px] font-medium leading-[1.28] tracking-tight sm:text-[46px] lg:text-[60px]">
            {copy.headline.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </h1>
          <p className="mt-5 max-w-[30ch] text-[17px] leading-8 text-white/70 sm:text-[19px]">{copy.sub}</p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'region', region: 'knee', tab: 'anatomy' } as Route)}
              className="h-[52px] rounded-xl bg-white px-6 text-[18px] font-medium text-[#0a0b0d] transition-colors hover:bg-white/90"
            >
              {copy.primary}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'study' } as Route)}
              className="text-[16px] text-white/80 underline-offset-4 hover:text-white hover:underline"
            >
              {copy.secondary}
            </button>
          </div>
        </div>

        <div className="order-1 relative min-h-[46vh] lg:order-2 lg:col-span-7 lg:min-h-0">
          <div className="absolute inset-x-0 top-16 bottom-[76px] overflow-hidden lg:top-0">
            {/* A floor glow so the figure is standing on something, not floating. */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-[radial-gradient(ellipse_at_bottom,rgba(0,0,0,0.85),rgba(0,0,0,0.35)_45%,transparent_75%)]" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[26%] bg-[radial-gradient(ellipse_60%_40%_at_50%_100%,rgba(255,255,255,0.10),transparent_70%)]" />
            <div className="absolute inset-0">
              <Anatomy3D variant="hero" layerOverride={layer} />
            </div>
          </div>
        </div>
      </div>

      <div className="pointer-events-none relative z-10 mt-2 flex flex-col gap-2 bg-[#0a0b0d] px-5 pb-4 pt-3 sm:px-8 lg:absolute lg:inset-x-0 lg:bottom-0 lg:right-auto lg:w-[58.333%] lg:ps-[72px]">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {SCENE_LAYERS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setLayer(item)}
              className={cx(
                'relative h-11 rounded-full px-4 text-[13px] transition-colors',
                layer === item
                  ? 'bg-white font-medium text-[#0a0b0d]'
                  : 'border border-white/40 text-white/80 hover:border-white/70 hover:text-white',
              )}
            >
              {LABEL[item][lang]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-white/70">{copy.caption}</p>
      </div>
    </section>
  )
}
