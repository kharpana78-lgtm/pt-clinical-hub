/**
 * The one layer the 3D stage is showing.
 *
 * The landing hero and the full stage are the same scene, so the choice has to
 * survive the jump between them: pick Vessels on the landing, open a region and
 * it is still Vessels. Kept in local storage rather than React state because the
 * two views do not share a tree.
 */
import type { Layer } from './anatomy'

const KEY = 'scene.layer.v2'

export const SCENE_LAYERS: Layer[] = ['bones', 'muscles', 'ligaments', 'vessels', 'nerves']

export function readSceneLayer(): Layer {
  try {
    const stored = window.localStorage.getItem(KEY) as Layer | null
    if (stored && SCENE_LAYERS.includes(stored)) return stored
  } catch {
    /* storage can be blocked; the default is fine */
  }
  return 'bones'
}

export function writeSceneLayer(layer: Layer): void {
  try {
    window.localStorage.setItem(KEY, layer)
  } catch {
    /* ignore */
  }
}
