import { translate, type StringKey } from '../i18n/strings'
import type { Lang } from '../types'

// A message that already reads as a sentence for the reader is written in Arabic
// on purpose (the summary and whiteboard libs do this). Anything else is a
// machine string from fetch, the proxy or a parser, and it is never shown.
const ARABIC = /[\u0600-\u06FF]/

/**
 * The one place a failure becomes words the reader sees. Every view that used to
 * print `err.message` calls this instead, so an English diagnostic cannot leak
 * into the Arabic page: "The answer was cut off before it finished" sat above
 * the Arabic sentence in the parts banner on 1 January.
 */
export function readerError(err: unknown, lang: Lang): string {
  const raw =
    err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  if (ARABIC.test(raw)) return raw
  const t = (key: StringKey) => translate(key, lang)
  if (/cut off|truncat/i.test(raw)) return t('studyCutOff')
  if (/empty answer|returned nothing/i.test(raw)) return t('studyEmptyAnswer')
  if (/JSON/i.test(raw)) return t('studyBadAnswer')
  if (/abort|timeout|timed out|did not answer in time/i.test(raw)) return t('studyTimeout')
  if (/connection dropped|could not be reached|load failed|failed to fetch|network/i.test(raw))
    return t('studyConnectionLost')
  if (/HTTP 546|WORKER_RESOURCE_LIMIT|no model answered|HTTP 502|HTTP 503|rate.?limit|busy/i.test(raw))
    return t('studyServerBusy')
  return t('studyFailedGeneric')
}
