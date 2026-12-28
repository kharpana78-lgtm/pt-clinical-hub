/**
 * What the model actually cost.
 *
 * NVIDIA's API catalog has no usage dashboard and no usage endpoint, so the only
 * honest record of what a lecture spent is the one kept here: one row per model
 * call, written when the call finishes, whether it answered or failed. A failed
 * attempt spends quota exactly like a good one, so failures are recorded too.
 *
 * The rows live in the same store as the saved lectures, which means they sync
 * between his devices the same way the lectures do.
 */
import { getKV, setKV } from './storage'

const KEY = 'usage.log'
const LIMIT = 1000

export interface UsageEntry {
  id: string
  at: number
  ok: boolean
  ms?: number
  model?: string
  provider?: string
  promptTokens?: number
  completionTokens?: number
  costUsd?: number | null
  lectureId?: string
  sectionId?: string
}

/**
 * Which lecture and section the next calls belong to. Set by the study page
 * before a section is generated, so a request row can be traced back to the
 * lecture that spent it.
 */
let context: { lectureId?: string; sectionId?: string } = {}

export function setUsageContext(next: { lectureId?: string; sectionId?: string }): void {
  context = next
}

/**
 * The tail of a usage row's id.
 *
 * It is an identifier, so it comes from the platform's random source rather than
 * Math.random: an id that can be predicted is an id that can collide with, or be
 * planted in place of, a row that is his own record of what a day cost.
 */
function randomSuffix(): string {
  const bytes = new Uint8Array(5)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 8)
  }
  counter += 1
  return `${counter.toString(36)}${Date.now().toString(36).slice(-4)}`
}

let counter = 0

export async function usageLog(): Promise<UsageEntry[]> {
  const rows = await getKV<UsageEntry[]>(KEY, [])
  return Array.isArray(rows) ? rows : []
}

export async function recordUsage(entry: Omit<UsageEntry, 'id' | 'at'> & { at?: number }): Promise<void> {
  const rows = await usageLog()
  rows.push({
    id: `u-${(entry.at ?? Date.now()).toString(36)}-${randomSuffix()}`,
    ...context,
    ...entry,
    at: entry.at ?? Date.now(),
  })
  await setKV(KEY, rows.slice(-LIMIT))
}

export interface UsageSummary {
  today: number
  week: number
  month: number
  total: number
  failed: number
  byModel: Array<{ model: string; count: number; tokens: number; costUsd: number }>
}

const startOfDay = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

export async function usageSummary(now = new Date()): Promise<UsageSummary> {
  const rows = await usageLog()
  const day = startOfDay(now)
  const week = day - 6 * 86_400_000
  const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const summary: UsageSummary = { today: 0, week: 0, month: 0, total: rows.length, failed: 0, byModel: [] }
  const models = new Map<string, { count: number; tokens: number; costUsd: number }>()
  for (const row of rows) {
    if (row.at >= day) summary.today += 1
    if (row.at >= week) summary.week += 1
    if (row.at >= month) summary.month += 1
    if (!row.ok) summary.failed += 1
    const name = row.model || row.provider || 'unknown'
    const bucket = models.get(name) ?? { count: 0, tokens: 0, costUsd: 0 }
    bucket.count += 1
    bucket.tokens += (row.promptTokens ?? 0) + (row.completionTokens ?? 0)
    bucket.costUsd += row.costUsd ?? 0
    models.set(name, bucket)
  }
  summary.byModel = [...models.entries()]
    .map(([model, value]) => ({ model, ...value }))
    .sort((a, b) => b.count - a.count)
  return summary
}
