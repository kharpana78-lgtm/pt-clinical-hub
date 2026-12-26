import { useEffect, useMemo, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import {
  ANATOMY_ATTRIBUTION,
  loadMuscleDetails,
  lookupMuscle,
  oppositeSide,
  parseExtraNode,
  parseNodeName,
  regionLabel,
  searchStructures,
  structureById,
  type Layer,
  type MuscleDetail,
  type StructureInfo,
  type StructureRecord,
} from '../lib/anatomy'
import { SecondaryButton, cx } from './ui'
import { StructureDetail } from './StructureDetail'

const LAYERS: Array<{ id: Layer; en: string; ar: string; file: string; lazy?: boolean }> = [
  { id: 'bones', en: 'Bones', ar: 'العظام', file: 'anatomy/bones.glb' },
  { id: 'muscles', en: 'Muscles', ar: 'العضلات', file: 'anatomy/muscles.glb', lazy: true },
  { id: 'ligaments', en: 'Ligaments', ar: 'الأربطة', file: 'anatomy/ligaments.glb', lazy: true },
  { id: 'nerves', en: 'Nerves', ar: 'الأعصاب', file: 'anatomy/nerves.glb', lazy: true },
  { id: 'vessels', en: 'Vessels', ar: 'الأوعية', file: 'anatomy/vessels.glb', lazy: true },
]

const DEFAULT_VISIBLE: Record<Layer, boolean> = {
  bones: true,
  muscles: true,
  ligaments: false,
  nerves: false,
  vessels: false,
}

interface Props {
  onClose?: () => void
  /** 'hero' renders the canvas alone, for the landing stage. */
  variant?: 'stage' | 'hero'
  /** A layer chosen elsewhere (the landing rail) to show in place. */
  layerOverride?: Layer | null
  /** Frame this region when the stage opens, so the 3D view starts where the reader came from. */
  regionSite?: string | null
  onLayerApplied?: (layer: Layer) => void
}

// One side at a time is the right default on a tablet in portrait: a shoulder
// muscle is wider than it is tall, so framing both halves in a narrow canvas
// leaves two slivers with a canyon between them. The student's own choice wins
// for the rest of the session, and landscape and desktop keep both sides.
// Distance multipliers for structures whose drawn geometry is far smaller than
// the box the fit measures. Tuned by eye at 1024 with the detail card open.
const FRAME_HINT: Record<string, number> = {
  '2042': 1, // superior rectus
  '2043': 1, // inferior rectus
  '2044': 1, // medial rectus
  '2045': 1, // lateral rectus
  '2048': 1, // superior oblique
  '2051': 1, // inferior oblique
  '2052': 1, // levator palpebrae superioris
}
let pendingIsolateId: string | null = null
// The search page finds a structure and offers to isolate it; the stage picks
// the id up when it mounts, because the two are different routes.
export function requestIsolate(id: string) {
  pendingIsolateId = id
}
let sessionSideValue: 'both' | 'left' | 'right' | null = null
const sideLog: string[] = []
function noteSide(what: string) {
  sideLog.push(`${what}@${typeof window === 'undefined' ? 0 : window.innerWidth}`)
}
function sessionSide(): 'both' | 'left' | 'right' | null {
  return sessionSideValue
}
function portraitSide(): 'both' | 'left' | 'right' {
  if (typeof window === 'undefined') return 'both'
  return window.matchMedia('(max-width: 1023px)').matches ? 'left' : 'both'
}

export function Anatomy3D({ onClose, variant = 'stage', layerOverride = null, onLayerApplied, regionSite = null }: Props) {
  const { lang, t } = useLang()
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [error, setError] = useState('')
  const [visible, setVisible] = useState<Record<Layer, boolean>>(DEFAULT_VISIBLE)
  const [selection, setSelection] = useState<StructureInfo | null>(null)
  const [detail, setDetail] = useState<MuscleDetail | null>(null)
  const [sideFilter, setSideFilter] = useState<'both' | 'left' | 'right'>(() => sessionSide() ?? portraitSide())
  const [query, setQuery] = useState('')
  const [isolated, setIsolated] = useState<StructureRecord | null>(null)
  const visibleRef = useRef<Record<Layer, boolean>>(DEFAULT_VISIBLE)
  const applied = useRef<Layer | null>(null)

  useEffect(() => {
    if (!layerOverride || status !== 'ready' || applied.current === layerOverride) return
    applied.current = layerOverride
    const next: Record<Layer, boolean> = { bones: false, muscles: false, ligaments: false, nerves: false, vessels: false }
    next[layerOverride] = true
    setVisible(next)
    visibleRef.current = next
    for (const layer of Object.keys(next) as Layer[]) api.current?.setLayer(layer, next[layer])
    onLayerApplied?.(layerOverride)
  }, [layerOverride, status, onLayerApplied])
  const presetApplied = useRef<string | null>(null)
  useEffect(() => {
    if (status !== 'ready' || !regionSite || presetApplied.current === regionSite) return
    presetApplied.current = regionSite
    window.setTimeout(() => api.current?.preset(regionSite), 120)
  }, [regionSite, status])
  const sideRef = useRef<'both' | 'left' | 'right'>(sessionSide() ?? portraitSide())
  const api = useRef<{
    setLayer: (layer: Layer, on: boolean) => void
    setSide: (side: 'both' | 'left' | 'right') => void
    reset: () => void
    isolate: (id: string, layer?: Layer) => Promise<number>
    probe: (id: string) => Array<Record<string, unknown>>
    clearIsolation: () => void
    preset: (site: string) => number
    debug: () => Record<string, unknown>
  } | null>(null)

  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | null = null
    const start = async () => {
      if (!hostRef.current) return
      setStatus('loading')
      try {
        const THREE = await import('three')
        const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
        const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js')
        if (disposed || !hostRef.current) return

        const host = hostRef.current
        const scene = new THREE.Scene()
        scene.background = new THREE.Color(0x0b0d0f)

        const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100)
        camera.position.set(0, 1.15, 2.6)

        const renderer = new THREE.WebGLRenderer({ antialias: true })
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
        renderer.setSize(host.clientWidth, host.clientHeight)
        host.appendChild(renderer.domElement)

        const controls = new OrbitControls(camera, renderer.domElement)
        controls.enableDamping = true
        controls.target.set(0, 1.0, 0)
        controls.minDistance = 0.35
        controls.maxDistance = 6

        scene.add(new THREE.HemisphereLight(0xffffff, 0x1a2228, variant === 'hero' ? 0.45 : 1.4))
        // Key from the upper left, rim from behind the right shoulder, fill at 15%:
        // flat light is what makes a good mesh read like a model viewer.
        const key = new THREE.DirectionalLight(0xffffff, variant === 'hero' ? 2.9 : 1.6)
        key.position.set(-2.4, 3.2, 1.8)
        scene.add(key)
        const rim = new THREE.DirectionalLight(0xbfd4e6, variant === 'hero' ? 1.5 : 0.7)
        rim.position.set(2.6, 1.6, -2.2)
        scene.add(rim)
        const fill = new THREE.DirectionalLight(0xffffff, variant === 'hero' ? 0.15 : 0)
        fill.position.set(0.6, 0.4, 2.6)
        scene.add(fill)
        if (variant === 'hero') {
          renderer.toneMapping = THREE.ACESFilmicToneMapping
          renderer.toneMappingExposure = 1.08
          renderer.shadowMap.enabled = true
        }

        const loader = new GLTFLoader()
        loader.setMeshoptDecoder(MeshoptDecoder)
        const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js')
        const draco = new DRACOLoader()
        draco.setDecoderPath(new URL('draco/', document.baseURI).href)
        loader.setDRACOLoader(draco)
        const groups: Record<Layer, import('three').Group> = {
          bones: new THREE.Group(),
          muscles: new THREE.Group(),
          ligaments: new THREE.Group(),
          nerves: new THREE.Group(),
          vessels: new THREE.Group(),
        }
        for (const group of Object.values(groups)) scene.add(group)

        const structureOf = new WeakMap<object, StructureInfo>()
        const meshesById = new Map<string, import('three').Mesh[]>()
        const loaded: Record<string, boolean> = {}
        const loadLayer = async (layer: Layer, file: string) => {
          if (loaded[layer]) return
          loaded[layer] = true
          const url = new URL(file, document.baseURI).href
          const gltf = await loader.loadAsync(url)
          gltf.scene.traverse((child) => {
            const mesh = child as import('three').Mesh
            if (!mesh.isMesh) return
            // GLTFLoader keeps the TA2 name on the node, not always on the mesh
            // itself, so a mesh named "Mesh_0" inside a node "ta2-504.r" carries no
            // identity of its own. Walk up to the nearest named ancestor before
            // giving up: without this, nothing in the scene is selectable and
            // isolation has nothing to isolate.
            let nodeName = mesh.name
            let cursor: import('three').Object3D | null = mesh
            while (cursor && !/^ta2-/.test(nodeName)) {
              nodeName = cursor.name ?? ''
              cursor = cursor.parent
            }
            if (!nodeName) nodeName = mesh.name
            const info =
              parseNodeName(nodeName, layer) ??
              parseExtraNode(nodeName, (mesh.userData ?? {}) as { id?: string; name?: string }, layer)
            if (info) {
              structureOf.set(mesh, info)
              const list = meshesById.get(info.id) ?? []
              list.push(mesh)
              meshesById.set(info.id, list)
            }
            mesh.castShadow = false
            mesh.receiveShadow = false
            const material = mesh.material as import('three').MeshStandardMaterial
            if (material && 'roughness' in material) {
              material.roughness = 0.85
              material.metalness = 0
              // Bone is warm ivory, not white: on a black stage pure white reads as
              // a plastic model, and the warmth is most of what sells the material.
              if (variant === 'hero') {
                // Hero materials are chosen to read as anatomy, not plasticine:
                // warm ivory bone, and muscle in a desaturated flesh tone rather
                // than the flat clay red of the source asset.
                if (layer === 'bones') material.color = new THREE.Color(0xf2e8d5)
                if (layer === 'muscles') material.color = new THREE.Color(0xb46a5c)
                if (layer === 'vessels') material.color = new THREE.Color(0xc2564f)
                if (layer === 'nerves') material.color = new THREE.Color(0xd8c07a)
              }
              // Ligaments ship almost the same ivory as bone, so on the stage they
              // read as bone and the layer looks empty. A cool tone, in every
              // variant, keeps them distinct inside the joint.
              if (layer === 'ligaments') {
                material.color = new THREE.Color(0x8fb8cc)
                material.emissive = new THREE.Color(0x101c24)
                material.roughness = 0.5
              }
            }
          })
          groups[layer].add(gltf.scene)
        }

        // Bones, muscles and ligaments on first paint. Nerves and vessels are
        // 6-9 MB each and load the first time someone asks for them.
        await Promise.all(LAYERS.filter((layer) => !layer.lazy).map((layer) => loadLayer(layer.id, layer.file)))
        const ensureLayer = async (layer: Layer) => {
          const entry = LAYERS.find((item) => item.id === layer)
          if (!entry) return
          await loadLayer(entry.id, entry.file)
        }
        if (disposed) {
          renderer.dispose()
          return
        }
        groups.ligaments.visible = false

        // Frame the whole body once, so nothing is cropped at the feet or the head.
        const box = new THREE.Box3()
        for (const group of Object.values(groups)) box.expandByObject(group)
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        const lift = variant === 'hero' ? size.y * 0.02 : 0
        let fitDistance = 1
        // The stage crops at the feet, never at the head: aim above centre and come
        // in closer, so the skull keeps a margin and the body runs past the bottom.
        // The hero shows the whole body: feet on the floor, a little air above the
        // skull. The crop is the stage's business, not the camera's.
        const margin = variant === 'hero' ? 1.04 : 1.14
        // Fit both axes. The old fit used height alone, so on a narrow viewport
        // (820 portrait) the body spilled past the sides and read as a close-up.
        const frameAll = () => {
          const vertical = (camera.fov * Math.PI) / 360
          const aspect = Math.max(camera.aspect, 0.2)
          const byHeight = size.y / 2 / Math.tan(vertical)
          const byWidth = size.x / 2 / (Math.tan(vertical) * aspect)
          fitDistance = Math.max(byHeight, byWidth) * margin
          camera.position.set(center.x, center.y + lift, center.z + fitDistance)
          camera.near = Math.max(0.01, fitDistance / 100)
          camera.far = fitDistance * 10
          camera.updateProjectionMatrix()
          controls.target.set(center.x, center.y + lift, center.z)
          controls.minDistance = fitDistance * 0.12
          controls.maxDistance = fitDistance * 2.4
          controls.update()
        }
        let userMoved = false
        // Diagnostics for the screen-space fit: what the probe actually measured.
        let lastFit: Record<string, unknown> | null = null
        let lastCheck: Record<string, unknown> | null = null
        controls.addEventListener('start', () => {
          userMoved = true
        })
        frameAll()
        setStatus('ready')

        const raycaster = new THREE.Raycaster()
        const pointer = new THREE.Vector2()
        let highlighted: import('three').Mesh | null = null

        const clearHighlight = () => {
          if (!highlighted) return
          const material = highlighted.material as import('three').MeshStandardMaterial
          if (material && material.emissive) material.emissive.setHex(0x000000)
          highlighted = null
        }

        const onClick = (event: MouseEvent) => {
          const rect = renderer.domElement.getBoundingClientRect()
          pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
          pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
          raycaster.setFromCamera(pointer, camera)
          const targets: import('three').Object3D[] = []
          for (const layer of LAYERS) if (groups[layer.id].visible) targets.push(groups[layer.id])
          const hits = raycaster.intersectObjects(targets, true)
          // Muscles sit over bone, so a click on the chest is a click on the
          // pectoralis even though the clavicle is under it. Prefer the nearest
          // muscle hit when the muscle layer is on, and fall back to the nearest
          // identified mesh otherwise.
          const muscleHit = groups.muscles.visible
            ? hits.find((item) => structureOf.get(item.object)?.layer === 'muscles')
            : undefined
          const hit = muscleHit ?? hits.find((item) => structureOf.has(item.object))
          clearHighlight()
          if (!hit) {
            setSelection(null)
            setDetail(null)
            return
          }
          const info = structureOf.get(hit.object) ?? null
          // A new pick replaces any isolation from an earlier one: leaving it set
          // showed the old structure's Arabic name beside the new one's English.
          setIsolated(null)
          setSelection(info)
          const mesh = hit.object as import('three').Mesh
          const material = mesh.material as import('three').MeshStandardMaterial
          if (material && material.emissive) material.emissive.setHex(0x552028)
          highlighted = mesh
        }
        renderer.domElement.addEventListener('click', onClick)

        const applyVisibility = (nextVisible: Record<Layer, boolean>, isolatedId: string | null, side: 'both' | 'left' | 'right') => {
          for (const layer of LAYERS) {
            const group = groups[layer.id]
            group.visible = nextVisible[layer.id]
            if (!group.visible) continue
            group.traverse((child) => {
              const mesh = child as import('three').Mesh
              if (!mesh.isMesh) return
              const info = structureOf.get(mesh)
              const sideOk = side === 'both' || !info || info.side === 'median' || info.side === side
              const isolateOk = !isolatedId || Boolean(info && info.id === isolatedId)
              mesh.visible = sideOk && isolateOk
            })
          }
        }

        api.current = {
          setLayer: (layer, on) => {
            const next = { ...visibleRef.current, [layer]: on }
            visibleRef.current = next
            // A 240ms cross-fade instead of a hard swap: the camera and the
            // selection stay where they were, so the layer change reads as the
            // same body undressing, not as a different scene loading.
            const group = groups[layer]
            const fade = (from: number, to: number, done?: () => void) => {
              const started = performance.now()
              const step = () => {
                const t = Math.min(1, (performance.now() - started) / 240)
                const value = from + (to - from) * t
                group.traverse((child) => {
                  const mesh = child as import('three').Mesh
                  const material = mesh.material as import('three').MeshStandardMaterial
                  if (!material || !('opacity' in material)) return
                  material.transparent = value < 1
                  material.opacity = value
                })
                if (t < 1) requestAnimationFrame(step)
                else done?.()
              }
              step()
            }
            if (on) {
              void ensureLayer(layer)
              group.visible = true
              applyVisibility(next, null, sideRef.current)
              fade(0, 1)
            } else {
              fade(1, 0, () => {
                applyVisibility(next, null, sideRef.current)
                group.traverse((child) => {
                  const mesh = child as import('three').Mesh
                  const material = mesh.material as import('three').MeshStandardMaterial
                  if (material && 'opacity' in material) {
                    material.transparent = false
                    material.opacity = 1
                  }
                })
              })
            }
          },
          setSide: (side) => {
            noteSide(`setSide:${side}`)
            sideRef.current = side
            applyVisibility(visibleRef.current, null, side)
          },
          reset: () => {
            userMoved = false
            frameAll()
          },
          isolate: (id, wanted) => {
            const run = async (): Promise<number> => {
              userMoved = true
              if (wanted && !meshesById.has(id)) await ensureLayer(wanted)
              const meshes = meshesById.get(id) ?? []
              if (!meshes.length) return 0
            const targetInfo = structureOf.get(meshes[0])
            const layer = targetInfo?.layer ?? 'muscles'
            for (const item of LAYERS) {
              const group = groups[item.id]
              group.visible = item.id === layer
              group.traverse((child) => {
                const mesh = child as import('three').Mesh
                if (!mesh.isMesh) return
                const info = structureOf.get(mesh)
                // A sided structure can be indexed as two records that share a
                // name, so matching the id alone isolated one half of the muscle.
                const sameStructure = Boolean(
                  info && (info.id === id || Boolean(targetInfo && info.name === targetInfo.name && info.layer === targetInfo.layer)),
                )
                // A negative-determinant world matrix is a mirrored copy: its
                // winding is flipped, it never draws, and framing around it pushed
                // the real mesh off centre. Keep it out of the picture entirely.
                const mirrored = mesh.matrixWorld.determinant() < 0
                // The side chips have to reach the isolate too: isolating a
                // shoulder muscle on a tablet in portrait should show one half,
                // not two slivers with the body between them.
                const sideNow = sideRef.current
                const sideOk = sideNow === 'both' || !info || info.side === 'median' || info.side === sideNow
                mesh.visible = sameStructure && !mirrored && sideOk
              })
            }
            // Frame what is left on screen. World matrices are refreshed first:
            // a mesh that was just made visible can still carry a stale matrix,
            // and a stale matrix gives a box in the wrong units, which is how an
            // isolated muscle ended up as two specks in an empty room.
            scene.updateMatrixWorld(true)
            // Frame everything that is actually on screen, not the id's own list:
            // a sided structure is two meshes, and framing one of them cropped the
            // other half out of shot.
            const bounds = new THREE.Box3()
            for (const item of LAYERS) {
              const group = groups[item.id]
              if (!group.visible) continue
              group.traverse((child) => {
                const mesh = child as import('three').Mesh
                if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return
                // Only the structure being isolated: a leftover visible mesh from
                // another record drags the fit's centre off the thing on screen,
                // which is what parked the deltoid in a corner at 820.
                if (structureOf.get(mesh)?.id !== id) return
                if (mesh.matrixWorld.determinant() < 0) return
                if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
                const box = mesh.geometry.boundingBox?.clone()
                if (!box) return
                box.applyMatrix4(mesh.matrixWorld)
                bounds.union(box)
              })
            }
            if (bounds.isEmpty()) return 0
            const size = bounds.getSize(new THREE.Vector3())
            const centre = bounds.getCenter(new THREE.Vector3())
            const radius = Math.max(size.length() / 2, 0.01)
            const vertical = (camera.fov * Math.PI) / 360
            const fromPos = camera.position.clone()
            const fromTarget = controls.target.clone()
            // Contain, never cover. An analytic fit goes wrong on skinned meshes
            // (the geometry box is the bind pose, not the drawn pose), so the
            // distance is solved by projecting the box corners and pulling back
            // until every corner sits inside the canvas with a 12% margin.
            // Framing waits two frames: the panel that the fit measures is a React
            // child of this state change and is not in the DOM yet.
            const frame = () => {
            const hostRect = hostRef.current?.getBoundingClientRect()
            if (!hostRect || hostRect.width < 2 || hostRect.height < 2) return
            // The canvas can have been resized by the layout since the last frame
            // (the stage fills the height and the panel overlays it), so the aspect
            // is refreshed before fitting.
            camera.aspect = hostRect.width / hostRect.height
            camera.updateProjectionMatrix()
            // The panel is an overlay card, not a column: subtract its real
            // rectangle where it actually covers the canvas, then centre in what
            // is left. A fixed 320px column was pushing the fit down and sideways.
            let freeLeft = 0
            let freeRight = hostRect.width
            let freeTop = 0
            let freeBottom = hostRect.height
            // Two detail cards can exist in the stage, one at each corner; the
            // fit cares about the one that is actually showing.
            let panelRect: DOMRect | undefined
            let panelArea = 0
            for (const el of Array.from(document.querySelectorAll('[data-anatomy-panel]'))) {
              const box = el.getBoundingClientRect()
              const area = box.width * box.height
              if (box.width > 1 && area > panelArea) {
                panelArea = area
                panelRect = box
              }
            }
            if (panelRect && panelRect.width > 1) {
              const overlapY = Math.min(hostRect.bottom, panelRect.bottom) - Math.max(hostRect.top, panelRect.top)
              if (overlapY > hostRect.height * 0.3) {
                const cutLeft = Math.min(Math.max(0, panelRect.right - hostRect.left), hostRect.width)
                const cutRight = Math.min(Math.max(0, hostRect.right - panelRect.left), hostRect.width)
                if (cutLeft <= cutRight) freeLeft = cutLeft
                else freeRight = hostRect.width - cutRight
              }
            }
            const freeWidth = Math.max(freeRight - freeLeft, 60)
            const freeHeight = Math.max(freeBottom - freeTop, 60)
            const ndcCx = ((freeLeft + freeWidth / 2) / hostRect.width) * 2 - 1
            const ndcCy = 1 - ((freeTop + freeHeight / 2) / hostRect.height) * 2
            // Contain inside the free area, with margin on every side. The corner
            // projection is the fit; the pixel measurement below is only a check.
            const ndcHalfW = freeWidth / hostRect.width
            const ndcHalfH = freeHeight / hostRect.height
            const corners: import('three').Vector3[] = []
            for (const x of [bounds.min.x, bounds.max.x]) {
              for (const y of [bounds.min.y, bounds.max.y]) {
                for (const z of [bounds.min.z, bounds.max.z]) corners.push(new THREE.Vector3(x, y, z))
              }
            }
            const pad = 0.9
            const aspect = Math.max(camera.aspect, 0.2)
            let distance = Math.max(size.y, size.x / aspect) * 1.4 + radius
            let aimX = centre.x
            let aimY = centre.y
            for (let pass = 0; pass < 8; pass += 1) {
              const halfHeight = Math.tan(vertical) * distance
              const halfWidth = halfHeight * aspect
              aimX = centre.x - ndcCx * halfWidth
              aimY = centre.y - ndcCy * halfHeight
              camera.position.set(aimX, aimY, centre.z + distance)
              camera.lookAt(aimX, aimY, centre.z)
              camera.updateMatrixWorld(true)
              camera.updateProjectionMatrix()
              let worst = 0
              for (const corner of corners) {
                const p = corner.clone().project(camera)
                worst = Math.max(
                  worst,
                  Math.abs(p.x - ndcCx) / Math.max(ndcHalfW, 0.05),
                  Math.abs(p.y - ndcCy) / Math.max(ndcHalfH, 0.05),
                )
              }
              // Both directions. Breaking as soon as the model was inside the frame
              // meant the fit could only ever pull back, never move closer, so a
              // small structure sat at whatever distance the first guess gave it.
              if (Math.abs(worst - pad) < 0.02) break
              distance *= worst / pad
            }
            // Screen-space correction. A box built from geometry vertices is the
            // bind pose, not the drawn pose, so the fit is checked against the
            // pixels that actually render: measure the drawn silhouette on a small
            // offscreen target and scale/shift the camera until it sits centred in
            // the free area with the margin. Three passes converge.
            const probeSize = 160
            const probeTarget = new THREE.WebGLRenderTarget(probeSize, probeSize)
            const pixels = new Uint8Array(probeSize * probeSize * 4)
            const measure = () => {
              renderer.setRenderTarget(probeTarget)
              renderer.render(scene, camera)
              renderer.readRenderTargetPixels(probeTarget, 0, 0, probeSize, probeSize, pixels)
              renderer.setRenderTarget(null)
              let minX = probeSize
              let maxX = -1
              let minY = probeSize
              let maxY = -1
              // Only the pixels the panel does not cover count. A paired muscle
              // draws both halves, and framing the half hidden behind the panel
              // is what made the visible one shrink to half the stage height.
              const minProbeX = Math.max(0, Math.floor((freeLeft / hostRect.width) * probeSize))
              const maxProbeX = Math.min(probeSize - 1, Math.ceil((freeRight / hostRect.width) * probeSize) - 1)
              for (let y = 0; y < probeSize; y += 1) {
                for (let x = minProbeX; x <= maxProbeX; x += 1) {
                  const i = (y * probeSize + x) * 4
                  if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 36) {
                    if (x < minX) minX = x
                    if (x > maxX) maxX = x
                    if (y < minY) minY = y
                    if (y > maxY) maxY = y
                  }
                }
              }
              return maxX < 0 ? null : { minX, maxX, minY, maxY }
            }
            // Approach from outside. A fit that starts clipped cannot measure the
            // silhouette and therefore cannot recover; starting far enough that the
            // whole structure is inside the probe makes the first measurement true,
            // and the need ratio then lands the frame in one or two passes.
            distance = Math.max(distance, radius * 0.9)
            for (let pass = 0; pass < 1; pass += 1) {
              const seen = measure()
              if (!seen) break
              const cxNdc = ((seen.minX + seen.maxX) / 2 / probeSize) * 2 - 1
              const cyNdc = ((seen.minY + seen.maxY) / 2 / probeSize) * 2 - 1
              const halfXNdc = Math.max(((seen.maxX - seen.minX) / 2 / probeSize) * 2, 0.02)
              const halfYNdc = Math.max(((seen.maxY - seen.minY) / 2 / probeSize) * 2, 0.02)
              const halfHeight = Math.tan(vertical) * distance
              const halfWidth = halfHeight * aspect
              aimX += (cxNdc - ndcCx) * halfWidth
              aimY += (cyNdc - ndcCy) * halfHeight
              const need = Math.max(halfXNdc / Math.max(ndcHalfW * pad, 0.05), halfYNdc / Math.max(ndcHalfH * pad, 0.05))
              const clipped0 = false
              lastFit = {
                pass,
                probeSize,
                aspect: Number(aspect.toFixed(3)),
                ndcCx: Number(ndcCx.toFixed(3)),
                ndcCy: Number(ndcCy.toFixed(3)),
                ndcHalfW: Number(ndcHalfW.toFixed(3)),
                ndcHalfH: Number(ndcHalfH.toFixed(3)),
                cxNdc: Number(cxNdc.toFixed(3)),
                cyNdc: Number(cyNdc.toFixed(3)),
                halfXNdc: Number(halfXNdc.toFixed(3)),
                halfYNdc: Number(halfYNdc.toFixed(3)),
                need: Number(need.toFixed(3)),
                distance: Number(distance.toFixed(3)),
                box: { x: Number(seen.minX), y: Number(seen.minY), mx: Number(seen.maxX), my: Number(seen.maxY) },
              }
              // Reported, never acted on: this pass is the check that the corner
              // fit put the drawn silhouette inside the free area with margin.
              const px = (v: number) => Math.round((v / probeSize) * 1000) / 1000
              lastCheck = {
                boxPx: { x: seen.minX, y: seen.minY, right: seen.maxX, bottom: seen.maxY },
                boxNdc: { left: px(seen.minX) * 2 - 1, right: px(seen.maxX) * 2 - 1, top: px(seen.minY) * 2 - 1, bottom: px(seen.maxY) * 2 - 1 },
                freePx: {
                  left: Math.round((freeLeft / hostRect.width) * probeSize),
                  right: Math.round((freeRight / hostRect.width) * probeSize),
                  top: Math.round((freeTop / hostRect.height) * probeSize),
                  bottom: Math.round((freeBottom / hostRect.height) * probeSize),
                },
                canvas: { w: Math.round(hostRect.width), h: Math.round(hostRect.height) },
                need: Number(need.toFixed(3)),
                clipped: seen.minX <= 0 || seen.minY <= 0 || seen.maxX >= probeSize - 1 || seen.maxY >= probeSize - 1,
              }
              void clipped0
              camera.position.set(aimX, aimY, centre.z + distance)
              camera.lookAt(aimX, aimY, centre.z)
              camera.updateMatrixWorld(true)
              camera.updateProjectionMatrix()
            }
            probeTarget.dispose()
            // Hand-set framing for the structures the automatic fit cannot size.
            // The extraocular muscles are a few millimetres across and the fit
            // leaves them as slivers; a fixed distance multiplier for those few
            // records renders them at a size a student can actually look at. This
            // is data, not a special case in the solver: any structure can carry
            // one, and the automatic fit still does the work for everything else.
            const hint = FRAME_HINT[id]
            if (hint) {
              distance *= hint
              // OrbitControls clamps the camera to minDistance on every update,
              // so a hand-set distance below the default floor was being pulled
              // straight back out again.
              controls.minDistance = Math.min(controls.minDistance, distance * 0.8)
            }
            const target = new THREE.Vector3(aimX, aimY, centre.z + distance)
            const lookAt = new THREE.Vector3(aimX, aimY, centre.z)
            camera.near = Math.max(0.002, radius / 200)
            camera.far = Math.max(distance * 40, radius * 200)
            camera.updateProjectionMatrix()
            controls.minDistance = radius * 0.35
            controls.maxDistance = Math.max(radius * 60, fitDistance * 2.4)
            const started = performance.now()
            const glide = () => {
              const p = Math.min(1, (performance.now() - started) / 420)
              const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
              camera.position.lerpVectors(fromPos, target, e)
              controls.target.lerpVectors(fromTarget, lookAt, e)
              controls.update()
              if (p < 1) requestAnimationFrame(glide)
            }
            glide()
            }
            requestAnimationFrame(() => requestAnimationFrame(frame))
            // The detail card grows when the muscle text finishes loading, and a
            // card that was 90px tall when the fit ran is 460px a moment later.
            // Watch it for a couple of seconds and re-fit when its size changes, so
            // the model is never framed against a panel that no longer exists.
            const card = document.querySelector('[data-anatomy-panel]')
            if (card && typeof ResizeObserver !== 'undefined') {
              let lastHeight = card.getBoundingClientRect().height
              const watcher = new ResizeObserver(() => {
                const height = card.getBoundingClientRect().height
                if (Math.abs(height - lastHeight) < 4) return
                lastHeight = height
                frame()
              })
              watcher.observe(card)
              window.setTimeout(() => watcher.disconnect(), 3000)
            }
            let drawn = 0
            for (const item of LAYERS) {
              groups[item.id].traverse((child) => {
                const mesh = child as import('three').Mesh
                if (mesh.isMesh && mesh.visible) drawn += 1
              })
            }
            return drawn
            }
            return run()
          },
          preset: (site) => {
            userMoved = true
            // Hand-tuned views, one region at a time: the joint fills about 70% of
            // the frame height and sits a little above centre, because the control
            // row occupies the bottom. Distances are in metres on the standing body.
            // Same rule for every region: the joint sits a little above centre with
            // about a bone-length of context above and below. Targets are the bottom
            // of each region's structure extent; distances scale with its span.
            // az is the orbit around the vertical axis in degrees: 0 is the front
            // view, 180 looks at the back. The lumbar spine and the erector spinae
            // sit behind the abdominal wall, so that region is framed from behind;
            // every other region reads from the front.
            const VIEW: Record<string, { y: number; distance: number; az?: number }> = {
              knee: { y: 0.42, distance: 0.8 },
              shoulder: { y: 1.32, distance: 0.55 },
              hip: { y: 0.68, distance: 1.15 },
              lumbar: { y: 1.06, distance: 1.15, az: 180 },
              cervical: { y: 1.32, distance: 0.70, az: 180 },
              // The ankle sits on the floor, so the frame is biased upward: the foot
              // stays fully in shot and the tibia carries the context above it.
              ankle: { y: 0.2, distance: 0.95 },
            }
            const tuned = VIEW[site]
            if (tuned) {
              const az = ((tuned.az ?? 0) * Math.PI) / 180
              camera.position.set(
                Math.sin(az) * tuned.distance,
                tuned.y,
                Math.cos(az) * tuned.distance,
              )
              camera.near = 0.01
              camera.far = 20
              camera.updateProjectionMatrix()
              controls.target.set(0, tuned.y, 0)
              controls.minDistance = 0.12
              controls.maxDistance = 4
              // The tuned distances assume a wide canvas. On a portrait iPad the
              // same distance crops the joint at the sides, so pull back as the
              // canvas narrows and leave the desktop framing untouched.
              const pull = Math.max(1, Math.pow(1.55 / Math.max(camera.aspect, 0.2), 0.8))
              if (pull > 1) {
                const offset = camera.position.clone().sub(controls.target).multiplyScalar(pull)
                camera.position.copy(controls.target).add(offset)
                controls.maxDistance = Math.max(controls.maxDistance, pull * 4)
              }
              controls.update()
              return 1
            }
            // Frame one region: everything whose structure record sits in that
            // site, across the layers that are on. This is what gives a region a
            // real view instead of the whole body from the front.
            const box = new THREE.Box3()
            let counted = 0
            for (const layer of LAYERS) {
              const group = groups[layer.id]
              if (!group.visible) continue
              group.traverse((child) => {
                const mesh = child as import('three').Mesh
                if (!mesh.isMesh || !mesh.visible) return
                const info = structureOf.get(mesh)
                if (!info) return
                const record = structureById(info.id)
                if (!record || (record.site !== site && record.region !== site)) return
                box.expandByObject(mesh)
                counted += 1
              })
            }
            if (!counted) return 0
            const sphere = box.getBoundingSphere(new THREE.Sphere())
            const radius = Math.max(sphere.radius, 0.02)
            const distance = (radius / Math.sin((camera.fov * Math.PI) / 360)) * 1.5
            camera.position.set(sphere.center.x, sphere.center.y, sphere.center.z + distance)
            camera.near = Math.max(0.004, radius / 60)
            camera.far = Math.max(distance * 20, radius * 60)
            camera.updateProjectionMatrix()
            controls.target.copy(sphere.center)
            controls.minDistance = radius * 0.6
            controls.maxDistance = radius * 12
            controls.update()
            return counted
          },
          probe: (id) => {
            const out: Array<Record<string, unknown>> = []
            for (const item of LAYERS) {
              groups[item.id].traverse((child) => {
                const mesh = child as import('three').Mesh
                if (!mesh.isMesh || !mesh.geometry) return
                const info = structureOf.get(mesh)
                if (info?.id !== id) return
                if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
                const bb = mesh.geometry.boundingBox
                const wp = mesh.getWorldPosition(new THREE.Vector3())
                const boxCentre = bb ? bb.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld) : null
                out.push({
                  name: mesh.name,
                  visible: mesh.visible,
                  skinned: (mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh === true,
                  world: wp.toArray().map((v) => Number(v.toFixed(2))),
                  boxCentre: boxCentre ? boxCentre.toArray().map((v) => Number(v.toFixed(2))) : null,
                })
              })
            }
            return out
          },
          debug: () => {
            const groupsInfo: Record<string, number> = {}
            let visible = 0
            for (const layer of LAYERS) {
              const group = groups[layer.id]
              let shown = 0
              group.traverse((child) => {
                const mesh = child as import('three').Mesh
                if (mesh.isMesh && mesh.visible) shown += 1
              })
              groupsInfo[layer.id] = shown
              if (group.visible) visible += shown
            }
            const samples: string[] = []
            groups.bones.traverse((child) => {
              const mesh = child as import('three').Mesh
              if (mesh.isMesh && samples.length < 5) samples.push(`${mesh.name}|${mesh.parent?.name ?? ''}|${mesh.parent?.parent?.name ?? ''}`)
            })
            return {
              groups: groupsInfo,
              visibleMeshes: visible,
              known: meshesById.size,
              samples,
              camera: camera.position.toArray().map((v) => Number(v.toFixed(2))),
              side: sideRef.current,
              sideLog: sideLog.slice(-12),
              fit: lastFit,
              check: lastCheck,
            }
          },
          clearIsolation: () => {
            applyVisibility(visibleRef.current, null, sideRef.current)
            userMoved = false
            frameAll()
          },
        }

        ;(window as unknown as { __anatomy?: unknown }).__anatomy = api.current
        // Rendering stops when the stage is off screen: on the landing the hero
        // canvas and the three depth panels would otherwise burn a GPU each while
        // the student reads something else.
        let onScreen = true
        const visibility = new IntersectionObserver(
          (entries) => {
            onScreen = entries.some((entry) => entry.isIntersecting)
          },
          { rootMargin: '120px' },
        )
        visibility.observe(host)

        let frame = 0
        const animate = () => {
          frame = requestAnimationFrame(animate)
          if (!onScreen || document.hidden) return
          controls.update()
          renderer.render(scene, camera)
        }
        animate()

        const resize = () => {
          if (!hostRef.current) return
          const width = hostRef.current.clientWidth
          const height = hostRef.current.clientHeight
          if (!width || !height) return
          camera.aspect = width / height
          camera.updateProjectionMatrix()
          renderer.setSize(width, height)
          // A fresh stage must be whole-body at any width, and a rotation on an
          // iPad should not leave the reader staring at a chest close-up.
          if (!userMoved) frameAll()
        }
        const observer = new ResizeObserver(resize)
        observer.observe(host)
        resize()

        cleanup = () => {
          cancelAnimationFrame(frame)
          observer.disconnect()
          renderer.domElement.removeEventListener('click', onClick)
          controls.dispose()
          renderer.dispose()
          host.replaceChildren()
        }
      } catch (err) {
        setStatus('failed')
        setError(err instanceof Error ? err.message : 'failed to load the model')
      }
    }

    void start()
    return () => {
      disposed = true
      cleanup?.()
      api.current = null
    }
  }, [])

  useEffect(() => {
    void loadMuscleDetails().then((table) => {
      if (!selection) {
        setDetail(null)
        return
      }
      setDetail(selection.layer === 'muscles' ? lookupMuscle(table, selection.name) : null)
    })
  }, [selection])

  const results = useMemo(() => (query.trim().length >= 2 ? searchStructures(query, 8) : []), [query])

  const pick = (record: StructureRecord) => {
    setIsolated(record)
    setSelection({ id: record.id, side: 'median', layer: record.layer, name: record.en, latin: record.la })
    // Label the side from what the isolate actually draws: a paired muscle draws
    // two halves and is not a midline structure, whatever the record says.
    void api.current?.isolate(record.id, record.layer).then((drawn) => {
      setSelection((prev) =>
        prev && prev.id === record.id ? ({ ...prev, side: drawn > 1 ? 'both' : 'median' } as StructureInfo) : prev,
      )
    })
    setQuery('')
  }

  // The default side is a function of the viewport at the moment the stage
  // opens, so it is applied once the component is mounted rather than trusted
  // to the state initialiser alone.
  useEffect(() => {
    const id = pendingIsolateId
    if (!id) return
    const record = structureById(id)
    if (!record) return
    pendingIsolateId = null
    let tries = 0
    const timer = window.setInterval(() => {
      tries += 1
      if (api.current) {
        window.clearInterval(timer)
        pick(record)
      } else if (tries > 40) {
        window.clearInterval(timer)
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (sessionSideValue) {
      noteSide(`effect-skip:${sessionSideValue}`)
      return
    }
    const preferred = portraitSide()
    noteSide(`effect:${preferred}`)
    setSideFilter(preferred)
    sideRef.current = preferred
    api.current?.setSide(preferred)
  }, [])

  const showAll = () => {
    setIsolated(null)
    setSelection(null)
    setQuery('')
    api.current?.clearIsolation()
  }

  // إعادة العرض must put the stage back to how it opened: nothing selected,
  // nothing isolated, every layer at its default, whole body in frame.
  const resetView = () => {
    setIsolated(null)
    setSelection(null)
    setDetail(null)
    setQuery('')
    noteSide('reset')
    sessionSideValue = 'both'
    setSideFilter('both')
    sideRef.current = 'both'
    setVisible(DEFAULT_VISIBLE)
    visibleRef.current = DEFAULT_VISIBLE
    for (const layer of Object.keys(DEFAULT_VISIBLE) as Layer[]) api.current?.setLayer(layer, DEFAULT_VISIBLE[layer])
    api.current?.clearIsolation()
  }

  const toggleLayer = (layer: Layer) => {
    const next = { ...visible, [layer]: !visible[layer] }
    setVisible(next)
    api.current?.setLayer(layer, next[layer])
  }

  if (variant === 'hero') {
    return (
      <div className="relative h-full w-full">
        <div ref={hostRef} className="absolute inset-0" />
        {status === 'loading' || status === 'idle' ? (
          <div className="absolute inset-0 grid place-items-center text-[11px] tracking-wide text-white/40">
            {t('threeDLoading')}
          </div>
        ) : null}
        {status === 'failed' ? (
          <div className="absolute inset-0 grid place-items-center px-6 text-center text-[11px] text-white/50">
            {t('threeDFailed')}
          </div>
        ) : null}
        {status === 'ready' ? (
          <div className="absolute bottom-4 left-4 z-30 w-[min(320px,60%)]">
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const q = query.trim()
                if (!q) return
                setQuery('')
                window.location.hash = `#/search?q=${encodeURIComponent(q)}`
              }}
            >
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('threeDSearch')}
                aria-label={t('threeDSearch')}
                className="h-9 w-full rounded-full border border-white/30 bg-black/70 px-4 text-[12.5px] text-white shadow-lg backdrop-blur placeholder:text-white/70 focus:border-white/60 focus:outline-none"
              />
            </form>
            {query.trim().length >= 2 ? (
              <div className="mt-1 max-h-[240px] overflow-auto rounded-xl border border-white/15 bg-[#11151a] shadow-xl">
                {results.length ? (
                  results.map((record) => (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() => pick(record)}
                      className="flex w-full items-start gap-2 border-b border-white/10 px-3 py-1.5 text-start last:border-b-0 hover:bg-white/5"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[12.5px] text-white">
                          {lang === 'ar' && record.ar ? record.ar : record.en}
                        </span>
                        {lang === 'ar' && record.ar && record.ar !== record.en ? (
                          <span className="block truncate text-[10.5px] text-white/45" dir="ltr">
                            {record.en}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-2 text-[11.5px] text-white/50">{t('threeDNoMatch')}</p>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
        {selection ? (
          <div data-anatomy-panel className="absolute bottom-2 start-2 z-20 max-h-[56%] overflow-y-auto">
            <StructureDetail
              info={selection}
              record={isolated ?? structureById(selection.id)}
              detail={detail}
              isolated={Boolean(isolated)}
              tone="dark"
              onIsolate={() => {
                const record = isolated ?? structureById(selection.id)
                if (record) pick(record)
              }}
              onShowAll={showAll}
              onClose={() => {
                setSelection(null)
                setDetail(null)
              }}
            />
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 border-b border-line px-3 py-2 xl:flex-nowrap">
        <span className="text-[12px] font-semibold text-ink">{t('threeDTitle')}</span>
        {LAYERS.map((layer) => (
          <button
            key={layer.id}
            type="button"
            onClick={() => toggleLayer(layer.id)}
            className={cx(
              'min-h-[44px] rounded-full border px-3 text-[11.5px] font-medium',
              visible[layer.id] ? 'border-accent bg-accentsoft text-accent' : 'border-line text-inksoft hover:border-accent',
            )}
          >
            {lang === 'ar' ? layer.ar : layer.en}
          </button>
        ))}
        <span className="w-full basis-full xl:hidden" aria-hidden="true" />
        <span className="mx-1 hidden h-4 w-px bg-line lg:block" />
        {(['both', 'left', 'right'] as const).map((side) => (
          <button
            key={side}
            type="button"
            onClick={() => {
              noteSide(`chip:${side}`)
              sessionSideValue = side
              setSideFilter(side)
              api.current?.setSide(side)
            }}
            className={cx(
              'min-h-[44px] rounded-full border px-3 text-[11.5px]',
              sideFilter === side ? 'border-accent bg-accentsoft text-accent' : 'border-line text-inksoft hover:border-accent',
            )}
          >
            {side === 'both' ? t('threeDBoth') : side === 'left' ? t('threeDLeft') : t('threeDRight')}
          </button>
        ))}
        <div className="relative min-w-[190px] flex-1 xl:flex-none">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('threeDSearchHint')}
            aria-label={t('threeDSearch')}
            className="h-11 w-full rounded-full border border-line bg-surface px-3 text-[11.5px] text-ink placeholder:text-muted focus:border-accent focus:outline-none xl:w-[230px]"
          />
          {query.trim().length >= 2 ? (
            <div className="absolute start-0 top-8 z-20 max-h-[300px] w-[320px] overflow-auto rounded-xl border border-line bg-surface shadow-lg">
              {results.length ? (
                results.map((record) => (
                  <button
                    key={record.id}
                    type="button"
                    onClick={() => pick(record)}
                    className="flex w-full items-start gap-2 border-b border-line/60 px-3 py-1.5 text-start last:border-b-0 hover:bg-panel"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12.5px] text-ink">
                        {lang === 'ar' && record.ar ? record.ar : record.en}
                      </span>
                      <span className="block truncate text-[10.5px] text-muted" dir="ltr">
                        {record.en}
                        {record.la ? ` · ${record.la}` : ''}
                      </span>
                    </span>
                    <span className="ms-auto shrink-0 text-[10px] text-muted">
                      {lang === 'ar' ? LAYERS.find((item) => item.id === record.layer)?.ar : LAYERS.find((item) => item.id === record.layer)?.en}
                    </span>
                  </button>
                ))
              ) : (
                <p className="px-3 py-2 text-[11.5px] text-muted">{t('threeDNoMatch')}</p>
              )}
            </div>
          ) : null}
        </div>
        <div className="ms-auto flex items-center gap-2">
          <SecondaryButton className="!min-h-[44px] text-[11px]" onClick={resetView}>
            {t('threeDReset')}
          </SecondaryButton>
          {onClose ? (
            <SecondaryButton className="!min-h-[44px] text-[11px]" onClick={onClose}>
              {t('threeDClose')}
            </SecondaryButton>
          ) : null}
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div ref={hostRef} className="absolute inset-0" />
        {status === 'loading' ? (
          <div className="absolute inset-0 grid place-items-center text-[12px] text-muted">{t('threeDLoading')}</div>
        ) : null}
        {status === 'failed' ? (
          <div className="absolute inset-0 grid place-items-center px-6 text-center text-[12px] text-bad">
            {t('threeDFailed')} {error}
          </div>
        ) : null}
        {status === 'ready' && !selection ? (
          <p className="pointer-events-none absolute bottom-2 start-3 text-[11px] text-muted">{t('threeDHint')}</p>
        ) : null}

        {selection ? (
          <div data-anatomy-panel className="absolute end-2 top-2 max-h-[56%] overflow-y-auto">
            <StructureDetail
              info={selection}
              record={isolated ?? structureById(selection.id)}
              detail={detail}
              isolated={Boolean(isolated)}
              onIsolate={() => {
                const record = isolated ?? structureById(selection.id)
                if (record) pick(record)
              }}
              onShowAll={showAll}
              onClose={() => {
                setSelection(null)
                setDetail(null)
              }}
            />
          </div>
        ) : null}
      </div>

      <p className="border-t border-line px-3 py-1.5 text-[10.5px] leading-4 text-muted">
        {t('threeDAttribution')}{' '}
        <span dir="ltr" className="inline-block">
          Z-Anatomy · BodyParts3D ·{' '}
          <a className="inline-flex min-h-[44px] items-center underline" href={ANATOMY_ATTRIBUTION.licenceUrl} target="_blank" rel="noreferrer">
            {ANATOMY_ATTRIBUTION.licence}
          </a>
        </span>
      </p>
    </div>
  )
}
