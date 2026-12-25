import { useEffect, useRef, useState } from 'react'
import { Anatomy3D } from './Anatomy3D'
import { useLang } from '../i18n/LanguageProvider'
import type { Layer } from '../lib/anatomy'

const PANELS: Array<{ layer: Layer; en: string; ar: string }> = [
  { layer: 'bones', en: 'Bone', ar: 'العظم' },
  { layer: 'muscles', en: 'Muscle', ar: 'العضلة' },
  { layer: 'vessels', en: 'Vessels', ar: 'الأوعية' },
]

/**
 * The same body, one layer at a time, from the same camera. Each panel is a live
 * canvas, and the panels after the first only mount when the section is on
 * screen, so the landing does not pay for three scenes at load.
 */
export function DepthSection() {
  const { lang } = useLang()
  const ref = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '200px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <section ref={ref} className="border-t border-white/10 bg-[#0a0b0d] pb-24 pt-24 text-white">
      <p className="mx-auto max-w-[1180px] px-6 text-center text-[28px] font-medium leading-tight lg:px-[72px]">
        {lang === 'ar' ? 'تركيب واحد، ثلاث طبقات.' : 'One structure, three layers.'}
      </p>
      <div className="mt-10 grid grid-cols-1 gap-0 sm:grid-cols-3">
        {PANELS.map((panel, index) => (
          <figure key={panel.layer} className="relative aspect-[4/5] overflow-hidden bg-[#07080a]">
            {visible && (index === 0 || visible) ? <Anatomy3D variant="hero" layerOverride={panel.layer} /> : null}
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-5 pb-5 pt-12 text-[13px] uppercase tracking-[0.08em] text-white/70">
              {lang === 'ar' ? panel.ar : panel.en}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mx-auto mt-6 max-w-[1180px] px-6 text-center text-[13px] text-white/60 lg:px-[72px]">
        {lang === 'ar' ? 'كل طبقة تنفصل لوحدها.' : 'Every layer isolates on its own.'}
      </p>
    </section>
  )
}
