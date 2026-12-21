import { useLang } from './LanguageProvider'
import { splitLocked } from '../lib/term-lock'

/** Renders text with locked medical terms as Latin-script isolates in Arabic. */
export function LockedText({ text, className }: { text: string; className?: string }) {
  const { lang } = useLang()
  if (lang === 'en') return <span className={className}>{text}</span>
  return (
    <span className={className}>
      {splitLocked(text, lang).map((segment, index) =>
        segment.locked ? (
          <bdi key={index} dir="ltr" lang="en" className="term-lock">
            {segment.text}
          </bdi>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  )
}
