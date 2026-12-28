/**
 * One way to write a date and a time.
 *
 * The site had three: Arabic-Indic digits with ص/م on the print sheet, US dates
 * with AM/PM in the sync row, and Latin times inside the pack. The reader is one
 * person reading one product, so the rule is one: Arabic interface, Egyptian
 * Arabic conventions and Arabic-Indic digits; English interface, British English
 * and Latin digits. Nothing picks the browser's own locale, because the browser's
 * locale is not the language he chose.
 */
const LOCALE = { ar: 'ar-EG', en: 'en-GB' } as const

function toDate(value: number | string | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** A date with its time, for a log line or a sync stamp. */
export function formatWhen(value: number | string | Date, lang: 'ar' | 'en'): string {
  const date = toDate(value)
  if (!date) return ''
  return new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

/** Just the day, for a pack's "generated on" line. */
export function formatDay(value: number | string | Date, lang: 'ar' | 'en'): string {
  const date = toDate(value)
  if (!date) return ''
  return new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: 'medium' }).format(date)
}
