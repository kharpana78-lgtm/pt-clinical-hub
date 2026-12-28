import { useEffect, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import {
  readRedactionOn,
  readTerms,
  writeRedactionOn,
  writeTerms,
  type RedactionTerm,
} from '../lib/redact'
import { Card, PrimaryButton, SecondaryButton, cx } from './ui'

/**
 * The list of words that never leave the device.
 *
 * It is here rather than buried in a settings page because it is only meaningful
 * next to the upload: the moment he adds a lecture is the moment the names in it
 * matter. On by default, and the sentence under it says exactly what it does and
 * does not cover.
 */
export function RedactionSettings() {
  const { lang } = useLang()
  const ar = lang === 'ar'
  const [on, setOn] = useState(true)
  const [terms, setTerms] = useState<RedactionTerm[]>([])
  const [draftFind, setDraftFind] = useState('')
  const [draftReplace, setDraftReplace] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    void (async () => {
      const [enabled, list] = await Promise.all([readRedactionOn(), readTerms()])
      if (!alive) return
      setOn(enabled)
      setTerms(list)
      setReady(true)
    })()
    return () => {
      alive = false
    }
  }, [])

  const toggle = async (next: boolean) => {
    setOn(next)
    await writeRedactionOn(next)
  }

  const add = async () => {
    const find = draftFind.trim()
    if (find.length < 2) return
    const next = [
      ...terms,
      { id: `t-${Date.now().toString(36)}`, find, replace: draftReplace.trim() || (ar ? 'اسم مخفي' : 'hidden name') },
    ]
    setTerms(next)
    setDraftFind('')
    setDraftReplace('')
    await writeTerms(next)
  }

  const remove = async (id: string) => {
    const next = terms.filter((term) => term.id !== id)
    setTerms(next)
    await writeTerms(next)
  }

  if (!ready) return null

  return (
    <Card className="mt-4 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] font-semibold text-ink">
          {ar ? 'إخفاء الأسماء قبل الإرسال' : 'Hide names before sending'}
        </p>
        <button
          type="button"
          onClick={() => void toggle(!on)}
          className={cx(
            'rounded-full border px-2.5 py-1 text-[11px]',
            on ? 'border-ok/50 bg-oksoft text-ok' : 'border-line text-muted',
          )}
        >
          {on ? (ar ? 'شغّال' : 'On') : ar ? 'مقفول' : 'Off'}
        </button>
      </div>
      <p className="mt-1 text-[11.5px] leading-5 text-inksoft">
        {ar
          ? 'الأسماء اللي تحت بتتبدل بكلمة محايدة على الجهاز ده قبل ما النص يتبعت للموديل، وبترجع زي ما هي في اللي انت بتقراه. القايمة دي مش بتتبعت لحد.'
          : 'The words below are replaced with a neutral word on this device before the text goes to the model, and put back in what you read. This list is never sent anywhere.'}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-warn">
        {ar
          ? 'ده بيخفي الأسماء بس، مش المحتوى. المحاضرة نفسها بتتبعت زي ما هي.'
          : 'This hides names only, not the content. The lecture itself is still sent as it is.'}
      </p>

      {on ? (
        <>
          <ul className="mt-2 space-y-1">
            {terms.map((term) => (
              <li key={term.id} className="flex items-center gap-2 rounded-lg border border-line px-2 py-1">
                <span dir="auto" className="min-w-0 flex-1 truncate text-[12px] text-ink">
                  {term.find}
                </span>
                <span className="shrink-0 text-[11px] text-muted">→ {term.replace}</span>
                <button
                  type="button"
                  onClick={() => void remove(term.id)}
                  className="shrink-0 text-[11px] text-bad"
                  aria-label={ar ? 'امسح' : 'Remove'}
                >
                  ×
                </button>
              </li>
            ))}
            {!terms.length ? (
              <li className="text-[11.5px] text-muted">
                {ar ? 'مفيش كلمات في القايمة. ضيف اللي عايز تخفيه.' : 'The list is empty. Add what you want hidden.'}
              </li>
            ) : null}
          </ul>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              dir="auto"
              value={draftFind}
              onChange={(event) => setDraftFind(event.target.value)}
              placeholder={ar ? 'الكلمة أو الاسم' : 'Word or name'}
              className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1 text-[12px] text-ink outline-none focus:border-accent"
            />
            <input
              dir="auto"
              value={draftReplace}
              onChange={(event) => setDraftReplace(event.target.value)}
              placeholder={ar ? 'بدالها (الجامعة)' : 'Replacement (the university)'}
              className="w-32 rounded-lg border border-line bg-surface px-2 py-1 text-[12px] text-ink outline-none focus:border-accent"
            />
            <PrimaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => void add()}>
              {ar ? 'ضيف' : 'Add'}
            </PrimaryButton>
          </div>
        </>
      ) : (
        <p className="mt-2 text-[11.5px] leading-5 text-inksoft">
          {ar
            ? 'وهو مقفول، النص بيتبعت زي ما هو بالأسماء. شغّله لو عايز الأسماء تفضل على الجهاز.'
            : 'While it is off, the text goes out with the names in it. Turn it on to keep names on this device.'}
        </p>
      )}
    </Card>
  )
}
