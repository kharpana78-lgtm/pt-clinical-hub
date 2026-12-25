/**
 * 3D anatomy: open meshes, open licence.
 *
 * Geometry: Z-Anatomy-derived glTF exports (bones, muscles, ligaments), one node
 * per structure named `ta2-<TA2 id>.<side>`. Licence CC BY-SA 4.0, with the
 * BodyParts3D and NIH 3D notices kept in public/anatomy/credits.json and shown
 * in the viewer. Names come from Terminologia Anatomica 2.
 */
import names from '../data/anatomy-names.json'

export type Layer = 'bones' | 'muscles' | 'ligaments'

export interface StructureInfo {
  id: string
  side: 'left' | 'right' | 'median'
  layer: Layer
  name: string
  latin: string
}

const NAMES = names as Record<string, { en: string; la: string }>

export function parseNodeName(nodeName: string, layer: Layer): StructureInfo | null {
  const match = /^ta2-(.+)\.(m|l|r)$/.exec(nodeName)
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
  const key = NORMALISE(name)
  return table[key] ?? table[key.replace(QUALIFIER, '')] ?? null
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
