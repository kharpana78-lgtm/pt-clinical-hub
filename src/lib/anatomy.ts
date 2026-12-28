/**
 * 3D anatomy: open meshes, open licence.
 *
 * Geometry: Z-Anatomy-derived glTF exports (bones, muscles, ligaments), one node
 * per structure named `ta2-<TA2 id>.<side>`. Licence CC BY-SA 4.0, with the
 * BodyParts3D and NIH 3D notices kept in public/anatomy/credits.json and shown
 * in the viewer. Names come from Terminologia Anatomica 2.
 */
import names from '../data/anatomy-names.json'
import structures from '../data/structures.json'
import vesselNerves from '../data/vessels-nerves.json'

export type Layer = 'bones' | 'muscles' | 'ligaments' | 'nerves' | 'vessels'

export interface StructureInfo {
  id: string
  side: 'left' | 'right' | 'median'
  layer: Layer
  name: string
  latin: string
}

const NAMES = names as Record<string, { en: string; la: string }>

export function parseNodeName(nodeName: string, layer: Layer): StructureInfo | null {
  // The mesh set names nodes both "ta2-504.r" and "ta2-504r"; accept either,
  // because requiring the dot left every structure in the scene unidentified.
  const match = /^ta2-(.+?)\.?(m|l|r)$/.exec(nodeName)
  if (!match) return null
  const id = match[1]
  const side = match[2] === 'l' ? 'left' : match[2] === 'r' ? 'right' : 'median'
  const entry = NAMES[id]
  return {
    id,
    side,
    layer,
    name: entry?.en ?? `Structure ${id}`,
    latin: entry?.la ?? '',
  }
}

export function oppositeSide(side: StructureInfo['side']): StructureInfo['side'] {
  if (side === 'left') return 'right'
  if (side === 'right') return 'left'
  return 'median'
}

export interface MuscleDetail {
  origin: string[]
  insertion: string[]
  action: string[]
  nerve: string
  /** Where this row's anatomy came from, when it came from a published dataset. */
  source?: string
  /** Where the nerve line alone came from, when it is not the row's own source. */
  nerveSource?: string
}

/**
 * The atlas splits one muscle into separate meshes ("Lateral head of
 * gastrocnemius", "Ascending part of trapezius"). The detail table keys the
 * muscle a student would look up, so a leading head/part qualifier is dropped
 * before the second lookup.
 */
const QUALIFIER =
  /^(?:lateral|medial|long|short|superior|inferior|ascending|descending|transverse|oblique|abdominal|clavicular|sternocostal|anterior|posterior|deep|superficial|spinal|accessory|major|minor)\s+(?:head|part|portion|slip)\s+of\s+/

const NORMALISE = (value: string) =>
  value
    .toLowerCase()
    .replace(/[()]/g, ' ')
    .replace(/\bmuscles?\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * The atlas and the detail table do not always agree on a muscle's full name.
 * Each pair below is the same muscle under two names, checked by hand; a fuzzy
 * match is not good enough here (orbicularis oris is not orbicularis oculi).
 */
const MUSCLE_ALIASES: Record<string, string> = {
  'flexor digiti minimi of hand': 'flexor digiti minimi brevis of hand',
  bucinator: 'buccinator',
  'levator palpebrae superioris': 'levator palpabrae superioris',
  'internal intercostal': 'internal intercostals',
  'palmar interossei': 'palmar interossei of hand',
  'lumbrical of foot': 'lumbricals of foot',
  'flexor digiti minimi of foot': 'flexor digiti minimi brevis of foot',
  'innermost intercostal': 'innermost intercostals',
  subcostal: 'subcostalis',
}

let muscleTable: Record<string, MuscleDetail> | null = null

/** Keys the raw table by its normalised name, so lookups are shape-insensitive. */
export function buildMuscleTable(raw: Record<string, MuscleDetail>): Record<string, MuscleDetail> {
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [NORMALISE(key), value]))
}

export async function loadMuscleDetails(): Promise<Record<string, MuscleDetail>> {
  if (muscleTable) return muscleTable
  const module = await import('../data/muscles.json')
  muscleTable = buildMuscleTable(module.default as Record<string, MuscleDetail>)
  return muscleTable
}

export function lookupMuscle(table: Record<string, MuscleDetail>, name: string): MuscleDetail | null {
  const raw = NORMALISE(name)
  const key = MUSCLE_ALIASES[raw] ?? raw
  const direct = table[key] ?? table[key.replace(QUALIFIER, '')]
  if (direct) return direct
  // "Acromial part of deltoid muscle" and its relatives: strip any qualifier,
  // not only the ones in the list above, then fall back to the longest table key
  // the name contains. A part of a muscle inherits the muscle's anatomy.
  const generic = key.replace(/^.*?\s(?:head|part|portion|slip)\s+of\s+/, '')
  if (table[generic]) return table[generic]
  // Connective-tissue structures carry a muscle's name without having a belly:
  // the trochlea of the superior oblique is a pulley, not the muscle, and giving
  // it the muscle's origin reads as a mistake. They inherit nothing.
  if (/\b(trochlea|tendon|aponeurosis|tract|ring|arch|retinaculum|bursa|septum|raphe)\b/.test(key)) return null
  // The fallback matches whole words, in order, never a substring. Matching text
  // anywhere in the name handed "orbicularis oculi" the details of a different
  // muscle whose name happened to sit inside it, which reads as a confident wrong
  // answer about a muscle he is about to be examined on.
  const words = key.split(' ').filter(Boolean)
  const contained = Object.keys(table)
    .filter((candidate) => {
      const parts = candidate.split(' ').filter(Boolean)
      if (!parts.length || parts.some((part) => part.length < 3)) return false
      for (let start = 0; start + parts.length <= words.length; start += 1) {
        if (parts.every((part, index) => words[start + index] === part)) return true
      }
      return false
    })
    .sort((a, b) => b.length - a.length)[0]
  return contained ? table[contained] : null
}

export const ANATOMY_ATTRIBUTION = {
  licence: 'CC BY-SA 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  sources: [
    'Z-Anatomy, the libre 3D atlas of anatomy (Gauthier Kervyn, Marcin Zielinski), CC BY-SA 4.0. Models modified.',
    'BodyParts3D, Database Center for Life Science, CC BY-SA 2.1 Japan. Models modified.',
    'NIH 3D, Human Skeleton series by My Segmenter, CC BY 4.0. Meshes registered and modified.',
  ],
  names: 'Terminologia Anatomica 2',
} as const

export interface StructureRecord {
  id: string
  en: string
  la: string
  ar: string
  layer: Layer
  region: string
  site: string
  y: number
  side?: 'left' | 'right' | ''
  kind?: string
}

const BONE_MUSCLE = structures as StructureRecord[]
const VESSELS_NERVES = (vesselNerves as Array<Omit<StructureRecord, 'la' | 'ar'>>).map((row) => ({
  ...row,
  la: '',
  ar: '',
}))
const STRUCTURES: StructureRecord[] = [...BONE_MUSCLE, ...VESSELS_NERVES]

export const REGION_LABELS: Record<string, { en: string; ar: string }> = {
  ankle: { en: 'Ankle and foot', ar: 'الكاحل والقدم' },
  'lower-leg': { en: 'Lower leg', ar: 'الساق' },
  knee: { en: 'Knee', ar: 'الركبة' },
  thigh: { en: 'Thigh', ar: 'الفخذ' },
  hip: { en: 'Hip', ar: 'الورك' },
  lumbar: { en: 'Lumbar spine', ar: 'الفقرات القطنية' },
  shoulder: { en: 'Shoulder', ar: 'الكتف' },
  'upper-limb': { en: 'Arm and forearm', ar: 'الذراع والساعد' },
  cervical: { en: 'Cervical spine', ar: 'الفقرات العنقية' },
  head: { en: 'Head and neck', ar: 'الرأس والرقبة' },
  hand: { en: 'Hand and wrist', ar: 'اليد والرسغ' },
}

export function regionLabel(region: string, lang: 'en' | 'ar'): string {
  return REGION_LABELS[region]?.[lang] ?? region
}

/** Arabic search should not care about diacritics or the alef/ya/ta forms. */
const FOLD_ARABIC = (value: string) =>
  value
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')

const SEARCH_KEY = (value: string) =>
  FOLD_ARABIC(value.toLowerCase())
    .replace(/[()]/g, ' ')
    .replace(/\bmuscles?\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const INDEXED = STRUCTURES.map((structure) => ({
  structure,
  en: SEARCH_KEY(structure.en),
  la: SEARCH_KEY(structure.la),
  ar: SEARCH_KEY(structure.ar),
}))

/**
 * Precision lookup over every structure in the model.
 *
 * Matches English, Latin and Arabic names and partial words, ranking a name that
 * starts with the query above one that merely contains it, and a word start
 * above a match inside a word. Short names win ties, so "femur" finds the femur
 * before "ligament of the head of femur".
 */
export function searchStructures(query: string, limit = 10): StructureRecord[] {
  const needle = SEARCH_KEY(query)
  if (needle.length < 2) return []
  const scored: Array<{ structure: StructureRecord; rank: number }> = []
  for (const row of INDEXED) {
    let rank = -1
    for (const field of [row.en, row.ar, row.la]) {
      if (!field) continue
      if (field.startsWith(needle)) rank = rank === -1 ? 0 : Math.min(rank, 0)
      else if (field.includes(` ${needle}`)) rank = rank === -1 ? 1 : Math.min(rank, 1)
      else if (field.includes(needle)) rank = rank === -1 ? 2 : Math.min(rank, 2)
    }
    if (rank >= 0) scored.push({ structure: row.structure, rank })
  }
  scored.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.structure.en.length - b.structure.en.length ||
      a.structure.en.localeCompare(b.structure.en),
  )
  return scored.slice(0, limit).map((row) => row.structure)
}

const BY_ID = new Map(STRUCTURES.map((structure) => [structure.id, structure]))

export function structureById(id: string): StructureRecord | null {
  return BY_ID.get(id) ?? null
}

/** Node names in the nerve and vessel files carry their identity in extras. */
export function parseExtraNode(
  name: string,
  extras: { id?: string; name?: string } | undefined,
  layer: Layer,
): StructureInfo | null {
  if (!extras?.id) return null
  const side: StructureInfo['side'] = name.endsWith('.l') ? 'left' : name.endsWith('.r') ? 'right' : 'median'
  return {
    id: extras.id,
    side,
    layer,
    name: (extras.name ?? name).replace(/\.(l|r)$/, ''),
    latin: '',
  }
}
