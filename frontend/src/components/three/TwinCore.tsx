import { Billboard, Html, Line, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { Suspense, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useCanvasKick } from './useCanvasKick'
import type { TwinLayer } from './TwinStack'

/**
 * The account twin as a partner core: the partner at the centre, one orbit per CNL division.
 *   buys today  → a lit arc whose length is that division's share of spend, with spend particles flowing in
 *   whitespace  → a dashed holographic orbit with a beacon that pulses with the model's probability
 *   annuity     → a slow outer halo when the partner buys services
 */
export type CoreLayer = TwinLayer & { hint?: string }

const R0 = 1.0, DR = 0.36
const tilt = (i: number) => new THREE.Euler(Math.PI / 2 + (i - 2) * 0.3, (i - 2) * 0.12, i * 0.62)

function circle(r: number, n = 160, from = 0, to = Math.PI * 2) {
  return Array.from({ length: n + 1 }, (_, k) => { const a = from + ((to - from) * k) / n; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0) })
}

function Orbit({ l, i, hovered, onHover }: { l: CoreLayer; i: number; hovered: boolean; onHover: (c: string | null) => void }) {
  const g = useRef<THREE.Group>(null)
  const pts = useRef<THREE.Points>(null)
  const beacon = useRef<THREE.Mesh>(null)
  const pulse = useRef<THREE.Mesh>(null)
  const r = R0 + i * DR
  const arc = Math.max(0.45, l.share * Math.PI * 2 * 0.96)
  const N = 26
  const pos = useMemo(() => new Float32Array(N * 3), [])
  const beaconAt = 0.9 + i * 1.1
  const col = useMemo(() => new THREE.Color(l.color), [l.color])
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime
    if (g.current) g.current.rotation.z += dt * (0.05 + i * 0.018) * (i % 2 ? -1 : 1)
    if (pts.current && l.owned) {
      for (let k = 0; k < N; k++) {
        const u = (t * (0.12 + l.share * 0.25) + k / N) % 1
        const a = u * arc
        const rr = r - Math.max(0, (u - 0.82) / 0.18) * 0.18 // particles dip inward as they reach the end of the arc
        pos[k * 3] = Math.cos(a) * rr; pos[k * 3 + 1] = Math.sin(a) * rr; pos[k * 3 + 2] = 0
      }
      pts.current.geometry.attributes.position.needsUpdate = true
    }
    if (beacon.current) {
      const m = beacon.current.material as THREE.MeshStandardMaterial
      m.emissiveIntensity = 1.2 + Math.sin(t * (2 + l.p * 4)) * 0.8 * (0.4 + l.p)
    }
    if (pulse.current) {
      const k = (t * 0.6 + i * 0.2) % 1
      pulse.current.scale.setScalar(1 + k * (2 + l.p * 4))
      ;(pulse.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * (0.35 + l.p)
    }
  })
  const glow = hovered ? 1.6 : 1
  return (
    <group rotation={tilt(i)}>
      <group ref={g}>
        {/* hit area */}
        <mesh onPointerOver={(e) => { e.stopPropagation(); onHover(l.code) }} onPointerOut={() => onHover(null)}>
          <torusGeometry args={[r, 0.09, 8, 120]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {l.owned ? (
          <>
            <mesh><torusGeometry args={[r, 0.005, 6, 200]} /><meshBasicMaterial color={l.color} transparent opacity={0.22 * glow} /></mesh>
            <mesh>
              <torusGeometry args={[r, 0.03 + l.share * 0.03, 12, 200, arc]} />
              <meshStandardMaterial color={l.color} emissive={col} emissiveIntensity={1.6 * glow} toneMapped={false} />
            </mesh>
            <points ref={pts}>
              <bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry>
              <pointsMaterial color={l.color} size={0.055} sizeAttenuation transparent opacity={0.95} toneMapped={false} />
            </points>
            <Html position={[Math.cos(arc) * r, Math.sin(arc) * r, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
              <span className="whitespace-nowrap rounded-md border px-1.5 py-0.5 font-mono text-[10px] backdrop-blur" style={{ borderColor: `${l.color}66`, background: '#05061acc', color: l.color }}>{l.code} {Math.round(l.share * 100)}%</span>
            </Html>
          </>
        ) : (
          <>
            <Line points={circle(r)} color={l.color} lineWidth={1} dashed dashSize={0.08} gapSize={0.07} transparent opacity={0.55 * glow} />
            <group position={[Math.cos(beaconAt) * r, Math.sin(beaconAt) * r, 0]}>
              <mesh ref={beacon}><sphereGeometry args={[0.05 + l.p * 0.12, 24, 24]} /><meshStandardMaterial color={l.color} emissive={col} emissiveIntensity={1.4} toneMapped={false} /></mesh>
              <Billboard><mesh ref={pulse}><ringGeometry args={[0.07, 0.085, 48]} /><meshBasicMaterial color={l.color} transparent side={THREE.DoubleSide} toneMapped={false} /></mesh></Billboard>
              <Html position={[0, 0.2, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
                <span className="whitespace-nowrap rounded-md border border-dashed px-1.5 py-0.5 font-mono text-[10px] backdrop-blur" style={{ borderColor: `${l.color}88`, background: '#05061acc', color: l.color }}>{l.p >= 0.01 ? `+${Math.round(l.p * 100)}% ` : ''}{l.hint ?? l.code}</span>
              </Html>
            </group>
          </>
        )}
      </group>
    </group>
  )
}

function Core({ owned }: { owned: number }) {
  const shell = useRef<THREE.Mesh>(null)
  const inner = useRef<THREE.Mesh>(null)
  const halo = useRef<THREE.Mesh>(null)
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime
    if (shell.current) { shell.current.rotation.y += dt * 0.25; shell.current.rotation.x += dt * 0.1 }
    if (inner.current) inner.current.scale.setScalar(1 + Math.sin(t * 1.6) * 0.04)
    if (halo.current) { const k = (t * 0.35) % 1; halo.current.scale.setScalar(1 + k * 1.4); (halo.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.4 }
  })
  return (
    <group>
      <mesh ref={inner}><sphereGeometry args={[0.2 + owned * 0.02, 48, 48]} /><meshStandardMaterial color="#ffd58a" emissive="#f6a94b" emissiveIntensity={1.1} toneMapped={false} /></mesh>
      <mesh ref={shell}><icosahedronGeometry args={[0.5, 1]} /><meshBasicMaterial color="#f6c66b" wireframe transparent opacity={0.22} /></mesh>
      <Billboard><mesh ref={halo}><ringGeometry args={[0.5, 0.52, 64]} /><meshBasicMaterial color="#f6c66b" transparent side={THREE.DoubleSide} toneMapped={false} /></mesh></Billboard>
    </group>
  )
}

function Dust() {
  const geo = useMemo(() => {
    const p = new Float32Array(420 * 3)
    for (let k = 0; k < 420; k++) { const r = 3 + Math.random() * 5, a = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * 5; p[k * 3] = Math.cos(a) * r; p[k * 3 + 1] = y; p[k * 3 + 2] = Math.sin(a) * r }
    return p
  }, [])
  const ref = useRef<THREE.Points>(null)
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * 0.01 })
  return <points ref={ref}><bufferGeometry><bufferAttribute attach="attributes-position" args={[geo, 3]} /></bufferGeometry><pointsMaterial color="#cfd6ff" size={0.018} transparent opacity={0.55} /></points>
}

function Annuity() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.z += dt * 0.15 })
  const r = R0 + 5 * DR + 0.12
  return <group rotation={[Math.PI / 2.15, 0, 0]}><group ref={ref}><Line points={circle(r, 220)} color="#5fddb8" lineWidth={1.4} transparent opacity={0.7} dashed dashSize={0.5} gapSize={0.12} /></group></group>
}

export function TwinCore({ layers, annuity, share, className }: { layers: CoreLayer[]; annuity: boolean; share: number; className?: string }) {
  const [hovered, setHovered] = useState<string | null>(null)
  useCanvasKick()
  const h = layers.find((l) => l.code === hovered)
  const owned = layers.filter((l) => l.owned).length
  const best = [...layers].filter((l) => !l.owned).sort((a, b) => b.p - a.p)[0]
  const corner = 'absolute size-4 border-polaris/60'
  return (
    <div className={`relative overflow-hidden ${className ?? ''}`} style={{ background: 'radial-gradient(60% 60% at 50% 50%, #1a1d4a55, transparent 70%)' }}>
      <Canvas dpr={[1, 2]} camera={{ position: [0, 4.4, 5.2], fov: 42 }} gl={{ antialias: true, alpha: true }}>
        <Suspense fallback={null}>
          <ambientLight intensity={0.4} />
          <pointLight position={[0, 0, 0]} intensity={2.5} color="#f6c66b" distance={5} />
          <Dust />
          <Core owned={owned} />
          {layers.map((l, i) => <Orbit key={l.code} l={l} i={i} hovered={hovered === l.code} onHover={setHovered} />)}
          {annuity && <Annuity />}
          <EffectComposer>
            <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.35} luminanceSmoothing={0.25} />
            <Vignette offset={0.3} darkness={0.55} />
          </EffectComposer>
          <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={0.35} minPolarAngle={0.7} maxPolarAngle={1.75} />
        </Suspense>
      </Canvas>

      {/* HUD */}
      <div className="pointer-events-none absolute inset-3">
        <span className={`${corner} left-0 top-0 border-l border-t`} /><span className={`${corner} right-0 top-0 border-r border-t`} />
        <span className={`${corner} bottom-0 left-0 border-b border-l`} /><span className={`${corner} bottom-0 right-0 border-b border-r`} />
        <div className="absolute inset-x-0 h-16 animate-[hudscan_5s_linear_infinite] bg-gradient-to-b from-transparent via-polaris/[0.05] to-transparent" />
        <div className="absolute left-4 top-3 font-mono text-[10px] uppercase tracking-[0.22em] text-polaris/80">Partner core · live</div>
        <div className="absolute right-4 top-3 grid gap-0.5 text-right font-mono text-[10px] uppercase tracking-[0.14em] text-dust">
          <span><b className="text-star">{owned}</b>/5 divisions</span>
          <span>wallet <b className="text-polaris">{(share * 100).toFixed(1)}%</b></span>
          {best && <span>next <b style={{ color: best.color }}>{best.hint ?? best.name}</b></span>}
        </div>
        <div className="absolute bottom-3 left-4 max-w-[60%] rounded-lg border border-star/10 bg-[#05061acc] px-3 py-2 text-xs backdrop-blur" style={{ opacity: h ? 1 : 0.85 }}>
          {h ? (<>
            <div className="font-semibold" style={{ color: h.color }}>{h.name}</div>
            <div className="text-dust">{h.owned ? `${Math.round(h.share * 100)}% of their spend with CNL` : `Whitespace · ${Math.round(h.p * 100)}% likely to buy${h.hint ? ` ${h.hint}` : ''} in 120 days`}</div>
          </>) : <div className="text-dust">Lit arcs: divisions they buy from (length = share). Dashed orbits: whitespace. Hover an orbit.</div>}
        </div>
      </div>
    </div>
  )
}
