import { Line, OrbitControls, QuadraticBezierLine } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Suspense, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { INDIA } from '@/lib/geo'
import { inr } from '@/lib/format'
import { useCanvasKick } from './useCanvasKick'

/**
 * Impact twin: India as a carved stone slab. Gold lights are partner cities, sized by the money a lever has found
 * there; beacons are the four stock hubs, ringed by stock health; arcs carry flow from each hub to its region's cities.
 * Geometry is real (lat/lng); values come from /api/impact.
 */

export interface TwinCity { city: string; region: string; lat: number; lng: number; total: number; by: Record<string, number> }
export interface TwinHub { code: string; city: string; region: string; lat: number; lng: number; healthy_share: number; short_share: number; free_units: number }

const K = 0.16
const LIFT = 0.16 // top surface of the slab
const xz = (lat: number, lng: number) => [(lng - 80) * K, -(lat - 22) * K] as const
const healthColor = (h: number) => (h > 0.45 ? '#5FA37C' : h > 0.35 ? '#F5B700' : '#D9694F')

function Land() {
  const geo = useMemo(() => {
    const shape = new THREE.Shape(INDIA.map(([lng, lat]) => new THREE.Vector2((lng - 80) * K, (lat - 22) * K)))
    const g = new THREE.ExtrudeGeometry(shape, { depth: LIFT, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 3 })
    g.rotateX(-Math.PI / 2)
    return g
  }, [])
  const outline = useMemo(() => INDIA.map(([lng, lat]) => [(lng - 80) * K, LIFT + 0.03, -(lat - 22) * K] as [number, number, number]), [])
  return (
    <group>
      <mesh geometry={geo} receiveShadow castShadow>
        <meshStandardMaterial color="#2B2420" roughness={0.78} metalness={0.15} />
      </mesh>
      <Line points={[...outline, outline[0]]} color="#C99A2E" lineWidth={1.4} transparent opacity={0.9} />
    </group>
  )
}

function City({ c, size, onHover, active, silo }: { c: TwinCity; size: number; onHover: (c: TwinCity | null) => void; active: boolean; silo: boolean }) {
  const ring = useRef<THREE.Mesh>(null)
  const [x, z] = xz(c.lat, c.lng)
  useFrame((s) => {
    if (!ring.current) return
    const k = (s.clock.elapsedTime * 0.6 + c.lat) % 1
    ring.current.scale.setScalar(1 + k * 2.2)
    ;(ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.55
  })
  const r = silo ? 0.035 : 0.03 + size * 0.11
  return (
    <group position={[x, LIFT + 0.04, z]}>
      <mesh onPointerOver={(e) => { e.stopPropagation(); onHover(c) }} onPointerOut={() => onHover(null)}>
        <sphereGeometry args={[r, 24, 24]} />
        <meshBasicMaterial color={silo ? '#5E554D' : active ? '#FFE08A' : '#F5B700'} toneMapped={false} />
      </mesh>
      {!silo && size > 0.25 && (
        <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[r * 1.1, r * 1.35, 40]} />
          <meshBasicMaterial color="#F5B700" transparent toneMapped={false} />
        </mesh>
      )}
      {/* soft light shaft, proportional to value: reads as glow, not a tower */}
      <mesh visible={!silo} position={[0, 0.25 * size + 0.02, 0]}>
        <cylinderGeometry args={[r * 0.35, r * 0.9, 0.5 * size + 0.04, 16, 1, true]} />
        <meshBasicMaterial color="#F5B700" transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Hub({ h, silo }: { h: TwinHub; silo: boolean }) {
  const gem = useRef<THREE.Mesh>(null)
  const halo = useRef<THREE.Mesh>(null)
  const [x, z] = xz(h.lat, h.lng)
  const col = silo ? '#6B625A' : healthColor(h.healthy_share)
  useFrame((s, dt) => {
    if (gem.current) {
      gem.current.rotation.y += dt * 0.8
      gem.current.position.y = 0.42 + Math.sin(s.clock.elapsedTime * 1.6 + x) * 0.04
    }
    if (halo.current) (halo.current.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(s.clock.elapsedTime * 2 + z) * 0.2
  })
  return (
    <group position={[x, LIFT, z]}>
      <mesh ref={gem} castShadow>
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color={silo ? '#8A8178' : '#E8C15A'} emissive={silo ? '#000000' : '#A16207'} emissiveIntensity={0.9} metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh ref={halo} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <ringGeometry args={[0.16, 0.16 + 0.1 * h.healthy_share + 0.03, 64, 1, 0, Math.PI * 2 * Math.max(0.08, h.healthy_share)]} />
        <meshBasicMaterial color={col} transparent toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[0.16, 0.29, 64]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.06} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

function Flow({ from, to, strength }: { from: TwinHub; to: TwinCity; strength: number }) {
  const ref = useRef<any>(null)
  const [x1, z1] = xz(from.lat, from.lng)
  const [x2, z2] = xz(to.lat, to.lng)
  const d = Math.hypot(x2 - x1, z2 - z1)
  useFrame((_, dt) => { if (ref.current?.material) ref.current.material.dashOffset -= dt * 0.6 })
  return (
    <QuadraticBezierLine ref={ref} start={[x1, LIFT + 0.42, z1]} end={[x2, LIFT + 0.06, z2]} mid={[(x1 + x2) / 2, LIFT + 0.42 + d * 0.35, (z1 + z2) / 2]}
      color="#F5B700" lineWidth={0.6 + strength * 1.6} dashed dashSize={0.08} gapSize={0.06} transparent opacity={0.35 + strength * 0.5} />
  )
}

/** Projects label anchors to screen space every frame and moves the plain-DOM labels (no per-label React roots). */
function Projector({ anchors, labels }: { anchors: { id: string; pos: THREE.Vector3 }[]; labels: React.MutableRefObject<Record<string, HTMLDivElement | null>> }) {
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, size }) => {
    for (const a of anchors) {
      const el = labels.current[a.id]
      if (!el) continue
      v.copy(a.pos).project(camera)
      el.style.transform = `translate(-50%, -100%) translate(${(v.x * 0.5 + 0.5) * size.width}px, ${(-v.y * 0.5 + 0.5) * size.height}px)`
      el.style.visibility = v.z < 1 ? 'visible' : 'hidden'
    }
  })
  return null
}

function Scene({ cities, hubs, lever, reduce, hover, setHover, labels, silo }: { cities: TwinCity[]; hubs: TwinHub[]; lever: string; reduce: boolean; silo: boolean
  hover: TwinCity | null; setHover: (c: TwinCity | null) => void; labels: React.MutableRefObject<Record<string, HTMLDivElement | null>> }) {
  const val = (c: TwinCity) => c.by[lever] ?? 0
  const max = Math.max(1, ...cities.map(val))
  const anchors = useMemo(() => [
    ...cities.map((c) => { const [x, z] = xz(c.lat, c.lng); const sz = Math.sqrt(val(c) / max); return { id: c.city, pos: new THREE.Vector3(x, LIFT + 0.12 + 0.5 * sz, z + 0.2) } }),
    ...hubs.map((h) => { const [x, z] = xz(h.lat, h.lng); return { id: h.code, pos: new THREE.Vector3(x, LIFT + 0.62, z + 0.2) } }),
  ], [cities, hubs, lever]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <color attach="background" args={['#100D0B']} />
      <fog attach="fog" args={['#100D0B', 9, 18]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 7, 3]} intensity={1.6} color="#FFE7C2" castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[-4, 3, -3]} intensity={12} color="#3E5C76" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow>
        <circleGeometry args={[7, 64]} />
        <meshStandardMaterial color="#17120F" roughness={1} />
      </mesh>
      <group position={[0, 0, 0.2]}>
        <Land />
        {hubs.map((h) => <Hub key={h.code} h={h} silo={silo} />)}
        {!silo && hubs.flatMap((h) => cities.filter((c) => c.region === h.region && val(c) > 0).map((c) => <Flow key={h.code + c.city} from={h} to={c} strength={Math.sqrt(val(c) / max)} />))}
        {cities.map((c) => {
          const v = val(c)
          return (
            <group key={c.city} visible={silo || v > 0}>
              <City c={{ ...c, total: v }} size={Math.sqrt(v / max)} onHover={setHover} active={!silo && v > 0 && hover?.city === c.city} silo={silo} />
            </group>
          )
        })}
      </group>
      <Projector anchors={anchors} labels={labels} />
      <OrbitControls enablePan={false} enableDamping dampingFactor={0.08} autoRotate={!reduce && !hover} autoRotateSpeed={0.45}
        minDistance={4} maxDistance={10} maxPolarAngle={1.15} minPolarAngle={0.35} target={[0, 0, 0.2]} />
      <EffectComposer>
        <Bloom luminanceThreshold={0.55} luminanceSmoothing={0.2} intensity={silo ? 0.2 : 0.9} mipmapBlur />
      </EffectComposer>
    </>
  )
}

export default function ImpactTwin({ cities, hubs, lever, silo = false, className = '' }: { cities: TwinCity[]; hubs: TwinHub[]; lever: string; silo?: boolean; className?: string }) {
  useCanvasKick(cities.length)
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [hover, setHover] = useState<TwinCity | null>(null)
  const labels = useRef<Record<string, HTMLDivElement | null>>({})
  const val = (c: TwinCity) => c.by[lever] ?? 0
  const top = new Set([...cities].filter((c) => val(c) > 0).sort((a, b) => val(b) - val(a)).slice(0, 4).map((c) => c.city))
  return (
    <div className={`relative ${className}`}>
      <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0.8, 5.2, 6.4], fov: 36 }} gl={{ antialias: true }}>
        <Suspense fallback={null}>
          <Scene cities={cities} hubs={hubs} lever={lever} reduce={!!reduce} hover={hover} setHover={setHover} labels={labels} silo={silo} />
        </Suspense>
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {cities.map((c) => {
          const on = !silo && val(c) > 0 && (top.has(c.city) || hover?.city === c.city)
          return (
            <div key={c.city} ref={(el) => { labels.current[c.city] = el }} className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-night/80 px-2 py-0.5 text-[10px] font-medium text-white ring-1 ring-gold-bright/40 backdrop-blur transition-opacity duration-300" style={{ opacity: on ? 1 : 0 }}>
              {c.city} <span className="num text-gold-bright">{inr(val(c))}</span>
            </div>
          )
        })}
        {hubs.map((h) => {
          const col = healthColor(h.healthy_share)
          return (
            <div key={h.code} ref={(el) => { labels.current[h.code] = el }} className="absolute left-0 top-0 whitespace-nowrap rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-ink shadow transition-opacity duration-300" style={{ opacity: silo ? 0 : 1 }}>
              {h.city} hub {silo ? <span className="font-normal text-ink-soft">own stock sheet</span> : <span style={{ color: col === '#F5B700' ? '#A16207' : col }}>{Math.round(h.healthy_share * 100)}% healthy</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
