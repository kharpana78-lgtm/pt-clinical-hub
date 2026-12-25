import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/LanguageProvider'
import {
  ANATOMY_ATTRIBUTION,
  loadMuscleDetails,
  lookupMuscle,
  oppositeSide,
  parseNodeName,
  type Layer,
  type MuscleDetail,
  type StructureInfo,
} from '../lib/anatomy'
import { Badge, SecondaryButton, cx } from './ui'

const LAYERS: Array<{ id: Layer; en: string; ar: string; file: string }> = [
  { id: 'bones', en: 'Bones', ar: 'العظام', file: 'anatomy/bones.glb' },
  { id: 'muscles', en: 'Muscles', ar: 'العضلات', file: 'anatomy/muscles.glb' },
  { id: 'ligaments', en: 'Ligaments', ar: 'الأربطة', file: 'anatomy/ligaments.glb' },
]

interface Props {
  onClose?: () => void
}

export function Anatomy3D({ onClose }: Props) {
  const { lang, t } = useLang()
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const [error, setError] = useState('')
  const [visible, setVisible] = useState<Record<Layer, boolean>>({ bones: true, muscles: true, ligaments: false })
  const [selection, setSelection] = useState<StructureInfo | null>(null)
  const [detail, setDetail] = useState<MuscleDetail | null>(null)
  const [sideFilter, setSideFilter] = useState<'both' | 'left' | 'right'>('both')
  const visibleRef = useRef<Record<Layer, boolean>>({ bones: true, muscles: true, ligaments: false })
  const sideRef = useRef<'both' | 'left' | 'right'>('both')
  const api = useRef<{
    setLayer: (layer: Layer, on: boolean) => void
    setSide: (side: 'both' | 'left' | 'right') => void
    reset: () => void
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

        scene.add(new THREE.HemisphereLight(0xffffff, 0x33404a, 1.4))
        const key = new THREE.DirectionalLight(0xffffff, 1.6)
        key.position.set(1.6, 2.4, 1.8)
        scene.add(key)
        const rim = new THREE.DirectionalLight(0x8899aa, 0.7)
        rim.position.set(-1.8, 1.2, -1.6)
        scene.add(rim)

        const loader = new GLTFLoader()
        loader.setMeshoptDecoder(MeshoptDecoder)
        const groups: Record<Layer, import('three').Group> = {
          bones: new THREE.Group(),
          muscles: new THREE.Group(),
          ligaments: new THREE.Group(),
        }
        for (const group of Object.values(groups)) scene.add(group)

        const structureOf = new WeakMap<object, StructureInfo>()
        const loadLayer = async (layer: Layer, file: string) => {
          const url = new URL(file, document.baseURI).href
          const gltf = await loader.loadAsync(url)
          gltf.scene.traverse((child) => {
            const mesh = child as import('three').Mesh
            if (!mesh.isMesh) return
            const info = parseNodeName(mesh.name, layer)
            if (info) structureOf.set(mesh, info)
            mesh.castShadow = false
            mesh.receiveShadow = false
            const material = mesh.material as import('three').MeshStandardMaterial
            if (material && 'roughness' in material) {
              material.roughness = 0.85
              material.metalness = 0
            }
          })
          groups[layer].add(gltf.scene)
        }

        await Promise.all(LAYERS.map((layer) => loadLayer(layer.id, layer.file)))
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
        const fitDistance = Math.max(size.y, size.x) / (2 * Math.tan((camera.fov * Math.PI) / 360))
        camera.position.set(center.x, center.y, center.z + fitDistance * 1.15)
        camera.near = Math.max(0.01, fitDistance / 100)
        camera.far = fitDistance * 10
        camera.updateProjectionMatrix()
        controls.target.copy(center)
        controls.minDistance = fitDistance * 0.12
        controls.maxDistance = fitDistance * 2.4
        controls.update()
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
          const hit = hits.find((item) => structureOf.has(item.object))
          clearHighlight()
          if (!hit) {
            setSelection(null)
            setDetail(null)
            return
          }
          const info = structureOf.get(hit.object) ?? null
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
            applyVisibility(next, null, sideRef.current)
          },
          setSide: (side) => {
            sideRef.current = side
            applyVisibility(visibleRef.current, null, side)
          },
          reset: () => {
            camera.position.set(center.x, center.y, center.z + fitDistance * 1.15)
            controls.target.copy(center)
            controls.update()
          },
        }

        let frame = 0
        const animate = () => {
          frame = requestAnimationFrame(animate)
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

  const toggleLayer = (layer: Layer) => {
    const next = { ...visible, [layer]: !visible[layer] }
    setVisible(next)
    api.current?.setLayer(layer, next[layer])
  }

  return (
    <div className="flex h-full min-h-[520px] flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="text-[12px] font-semibold text-ink">{t('threeDTitle')}</span>
        {LAYERS.map((layer) => (
          <button
            key={layer.id}
            type="button"
            onClick={() => toggleLayer(layer.id)}
            className={cx(
              'rounded-full border px-2.5 py-1 text-[11.5px] font-medium',
              visible[layer.id] ? 'border-accent bg-accentsoft text-accent' : 'border-line text-inksoft hover:border-accent',
            )}
          >
            {lang === 'ar' ? layer.ar : layer.en}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-line" />
        {(['both', 'left', 'right'] as const).map((side) => (
          <button
            key={side}
            type="button"
            onClick={() => {
              setSideFilter(side)
              api.current?.setSide(side)
            }}
            className={cx(
              'rounded-full border px-2.5 py-1 text-[11.5px]',
              sideFilter === side ? 'border-accent bg-accentsoft text-accent' : 'border-line text-inksoft hover:border-accent',
            )}
          >
            {side === 'both' ? t('threeDBoth') : side === 'left' ? t('threeDLeft') : t('threeDRight')}
          </button>
        ))}
        <div className="ms-auto flex items-center gap-2">
          <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={() => api.current?.reset()}>
            {t('threeDReset')}
          </SecondaryButton>
          {onClose ? (
            <SecondaryButton className="!min-h-0 !py-1 text-[11px]" onClick={onClose}>
              {t('threeDClose')}
            </SecondaryButton>
          ) : null}
        </div>
      </div>

      <div className="relative flex-1">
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
          <div className="absolute end-2 top-2 w-[280px] max-w-[80%] rounded-xl border border-line bg-surface/95 p-3 text-[12.5px] shadow-lg backdrop-blur">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{selection.name}</p>
                {selection.latin ? <p className="text-[11px] italic text-muted">{selection.latin}</p> : null}
              </div>
              <Badge tone="neutral">{selection.side}</Badge>
            </div>
            {detail ? (
              <dl className="mt-2 space-y-1.5">
                <div>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('threeDOrigin')}</dt>
                  <dd className="text-inksoft">{detail.origin.join(' · ')}</dd>
                </div>
                <div>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('threeDInsertion')}</dt>
                  <dd className="text-inksoft">{detail.insertion.join(' · ')}</dd>
                </div>
                <div>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('threeDAction')}</dt>
                  <dd className="text-inksoft">{detail.action.join(' · ')}</dd>
                </div>
                <div>
                  <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{t('threeDNerve')}</dt>
                  <dd className="text-inksoft">{detail.nerve}</dd>
                </div>
              </dl>
            ) : selection.layer === 'muscles' ? (
              <p className="mt-2 text-[11.5px] text-muted">{t('threeDNoDetail')}</p>
            ) : null}
            <p className="mt-2 text-[10.5px] text-muted">
              {t('threeDSideNote')} {oppositeSide(selection.side)}
            </p>
          </div>
        ) : null}
      </div>

      <p className="border-t border-line px-3 py-1.5 text-[10.5px] leading-4 text-muted">
        {t('threeDAttribution')}{' '}
        <span dir="ltr" className="inline-block">
          Z-Anatomy · BodyParts3D ·{' '}
          <a className="underline" href={ANATOMY_ATTRIBUTION.licenceUrl} target="_blank" rel="noreferrer">
            {ANATOMY_ATTRIBUTION.licence}
          </a>
        </span>
      </p>
    </div>
  )
}
