import { animate, motion, useInView, useReducedMotion, type HTMLMotionProps } from 'motion/react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Porcelain & Cobalt motion language: one ease, three durations, springs for touch. */
export const EASE = [0.16, 1, 0.3, 1] as const
export const SPRING = { type: 'spring', stiffness: 380, damping: 30, mass: 0.7 } as const

/** Fade-and-rise when the element scrolls into view (once). */
export function Reveal({ children, delay = 0, y = 18, className, ...rest }: { children: ReactNode; delay?: number; y?: number; className?: string } & HTMLMotionProps<'div'>) {
  const reduce = useReducedMotion()
  return (
    <motion.div className={className} initial={reduce ? false : { opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }} transition={{ duration: 0.6, ease: EASE, delay }} {...rest}>
      {children}
    </motion.div>
  )
}

/** Words rise one after another (headings). Falls back to plain text for non-string children. */
export function RiseText({ text, className, delay = 0, accentLast = false }: { text: string; className?: string; delay?: number; accentLast?: boolean }) {
  const reduce = useReducedMotion()
  const words = text.split(' ')
  const accent = (i: number) => (accentLast && words.length > 1 && i === words.length - 1 ? 'serif pr-[0.06em] text-polaris' : '')
  if (reduce) return <span className={className}>{words.map((w, i) => <span key={i} className={accent(i)}>{w}{i < words.length - 1 ? ' ' : ''}</span>)}</span>
  return (
    <span className={className} aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.1em] align-bottom">
          <motion.span className={`inline-block ${accent(i)}`} initial={{ y: '105%' }} animate={{ y: 0 }} transition={{ duration: 0.75, ease: EASE, delay: delay + i * 0.06 }}>
            {w}{i < words.length - 1 ? '\u00a0' : ''}
          </motion.span>
        </span>
      ))}
    </span>
  )
}

const NUM = /-?\d[\d,]*(?:\.\d+)?/

/** Counts the first number inside a formatted string (₹4.2 Cr, 87%, 1,204) up from zero when seen. */
export function AnimatedValue({ value }: { value: ReactNode }) {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLSpanElement>(null)
  const seen = useInView(ref, { once: true })
  const str = typeof value === 'number' ? value.toLocaleString('en-IN') : typeof value === 'string' ? value : null
  const m = str?.match(NUM)
  const target = m ? parseFloat(m[0].replace(/,/g, '')) : 0
  const decimals = m?.[0].includes('.') ? m[0].split('.')[1].length : 0
  const commas = !!m?.[0].includes(',')
  const [v, setV] = useState(reduce || !m ? target : 0)
  useEffect(() => {
    if (!m || reduce || !seen) { if (m) setV(target); return }
    const c = animate(0, target, { duration: 1.1, ease: EASE, onUpdate: setV })
    return () => c.stop()
  }, [target, seen, reduce]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!str || !m) return <>{value}</>
  const fmt = commas ? v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : v.toFixed(decimals)
  return <span ref={ref}>{str.slice(0, m.index)}{fmt}{str.slice((m.index ?? 0) + m[0].length)}</span>
}

/** Wheel / pinch / drag zoom-and-pan for any diagram, map image or chart. Buttons for keyboard users. */
export function ZoomPan({ children, className = '', min = 1, max = 4, height }: { children: ReactNode; className?: string; min?: number; max?: number; height?: number | string }) {
  const [t, setT] = useState({ k: 1, x: 0, y: 0 })
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const clamp = (k: number) => Math.min(max, Math.max(min, k))
  useEffect(() => {
    const el = box.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey && t.k === 1) return // plain scroll passes through until zoomed
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const px = e.clientX - r.left, py = e.clientY - r.top
      setT((p) => {
        const k = clamp(p.k * Math.exp(-e.deltaY * 0.0022))
        if (k === 1) return { k: 1, x: 0, y: 0 }
        return { k, x: px - ((px - p.x) * k) / p.k, y: py - ((py - p.y) * k) / p.k }
      })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [t.k]) // eslint-disable-line react-hooks/exhaustive-deps
  const zoomBy = (f: number) => setT((p) => {
    const el = box.current!
    const cx = el.clientWidth / 2, cy = el.clientHeight / 2
    const k = clamp(p.k * f)
    if (k === 1) return { k: 1, x: 0, y: 0 }
    return { k, x: cx - ((cx - p.x) * k) / p.k, y: cy - ((cy - p.y) * k) / p.k }
  })
  return (
    <div ref={box} className={`group/zp relative overflow-hidden rounded-[18px] ${t.k > 1 ? 'cursor-grab active:cursor-grabbing' : ''} ${className}`} style={{ height, touchAction: t.k > 1 ? 'none' : 'pan-y' }}
      onPointerDown={(e) => { if (t.k > 1 && !(e.target as HTMLElement).closest('button')) { drag.current = { x: e.clientX, y: e.clientY, ox: t.x, oy: t.y }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } }}
      onPointerMove={(e) => { const d = drag.current; if (d) setT((p) => ({ ...p, x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y })) }}
      onPointerUp={() => { drag.current = null }} onDoubleClick={() => zoomBy(t.k > 1 ? 0 : 2)}>
      <motion.div className="h-full w-full origin-top-left" animate={{ x: t.x, y: t.y, scale: t.k }} transition={drag.current ? { duration: 0 } : { duration: 0.35, ease: EASE }}>
        {children}
      </motion.div>
      <div className="absolute bottom-2 right-2 flex items-center gap-0.5 rounded-full bg-dome-2/95 p-0.5 text-star shadow-lg ring-1 ring-star/10 opacity-70 transition-opacity group-hover/zp:opacity-100">
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.5)} className="grid size-7 place-items-center rounded-full hover:bg-polaris/15 hover:text-polaris"><Minus className="size-3.5" /></button>
        <span className="num w-9 text-center text-[10px] text-ink-soft">{Math.round(t.k * 100)}%</span>
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.5)} className="grid size-7 place-items-center rounded-full hover:bg-polaris/15 hover:text-polaris"><Plus className="size-3.5" /></button>
        <button type="button" aria-label="Reset zoom" onClick={() => setT({ k: 1, x: 0, y: 0 })} className="grid size-7 place-items-center rounded-full hover:bg-polaris/15 hover:text-polaris"><Maximize2 className="size-3" /></button>
      </div>
      {t.k === 1 && <span className="pointer-events-none absolute left-3 top-2 hidden rounded-full bg-dome-2/90 px-2 py-0.5 text-[10px] text-dust opacity-0 ring-1 ring-star/10 transition-opacity group-hover/zp:opacity-100 md:block">⌘ + scroll or double-click to zoom</span>}
    </div>
  )
}
