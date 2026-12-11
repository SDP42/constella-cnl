import { useQuery, type UseQueryOptions } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { api } from '@/lib/api'
import { AnimatedValue, EASE, RiseText } from './motion'
import { DIV_COLORS_MAP, KIND } from './theme'

export function useApi<T = any>(key: unknown[], path: string | null, opts: Partial<UseQueryOptions<T>> = {}) {
  return useQuery<T>({ queryKey: key, queryFn: () => api<T>(path!), enabled: !!path, ...opts })
}

export function Page({ title, kicker, actions, children }: { title: ReactNode; kicker?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pb-20 pt-6 md:px-8 md:pt-8">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          {kicker && (
            <motion.p initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: EASE }}
              className="mb-3 inline-flex items-center gap-2 rounded-full bg-cobalt-soft px-3 py-1 font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] text-cobalt-deep">
              <span className="size-1.5 rounded-full bg-cobalt" />{kicker}
            </motion.p>
          )}
          <h1 className="display text-[clamp(2rem,3.6vw,3.25rem)] text-ink">
            {typeof title === 'string' ? <RiseText text={title} /> : title}
          </h1>
        </div>
        {actions && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE, delay: 0.15 }}
            className="flex flex-wrap items-center gap-2">{actions}</motion.div>
        )}
      </div>
      {children}
    </div>
  )
}

export function Card({ title, sub, right, children, className = '', pad = true }: {
  title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean
}) {
  const reduce = useReducedMotion()
  return (
    <motion.section initial={reduce ? false : { opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -6% 0px' }}
      transition={{ duration: 0.65, ease: EASE }}
      className={`pane overflow-hidden transition-[border-color,box-shadow] duration-300 hover:border-cobalt/15 ${className}`}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-3 px-5 pb-1 pt-5">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[16.5px] font-semibold tracking-[-0.02em] text-ink">{title}</h2>}
            {sub && <p className="mt-0.5 text-[12.5px] leading-snug text-ink-soft">{sub}</p>}
          </div>
          {right}
        </header>
      )}
      <div className={pad ? 'p-5 pt-3' : ''}>{children}</div>
    </motion.section>
  )
}

export function Stat({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; icon?: ReactNode }) {
  const c = tone ?? '#2b4bff'
  const reduce = useReducedMotion()
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 16, scale: 0.98 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true }}
      transition={{ duration: 0.55, ease: EASE }} className="pane lift group relative overflow-hidden p-5">
      <span aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b-full transition-[inset] duration-500 group-hover:inset-x-0" style={{ background: c }} />
      <div className="flex items-center justify-between gap-2">
        <p className="label truncate">{label}</p>
        {icon && <span className="grid size-8 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110" style={{ background: `${c}14`, color: c }}>{icon}</span>}
      </div>
      <div className="mt-3 font-display text-[1.95rem] tabular-nums font-semibold leading-none tracking-[-0.04em] text-ink"><AnimatedValue value={value} /></div>
      {sub && <div className="mt-2 text-xs leading-snug text-ink-soft">{sub}</div>}
    </motion.div>
  )
}

export function KindPill({ kind }: { kind: string }) {
  const k = KIND[kind] ?? { label: kind, color: '#6b7392' }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
      style={{ background: `${k.color}14`, color: k.color }}>
      <span className="size-1.5 rounded-full" style={{ background: k.color }} />{k.label}
    </span>
  )
}

export function DivDot({ div, label = false }: { div: string; label?: boolean }) {
  const c = DIV_COLORS_MAP[div] ?? '#6b7392'
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
      <span className="size-2.5 rounded-[4px] rotate-45" style={{ background: c }} />
      {label && div}
    </span>
  )
}

const STATUS_TONE: Record<string, string> = {
  assigned: '#2b4bff', accepted: '#7b5cff', contacted: '#0891b2', proposal: '#e59a00', negotiation: '#ff5a3c',
  won: '#0c8f7a', lost: '#9aa3bf', nurture: '#6b7392', new: '#2b4bff',
}
export function StatusPill({ status }: { status: string }) {
  const c = STATUS_TONE[status] ?? '#6b7392'
  return <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize" style={{ background: `${c}14`, color: c }}>{status}</span>
}

export function Bar({ value, color = '#2b4bff', max = 1 }: { value: number; color?: string; max?: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-mist">
      <motion.div className="h-full rounded-full" initial={{ width: 0 }} whileInView={{ width: `${Math.min(100, (value / max) * 100)}%` }} viewport={{ once: true }}
        transition={{ duration: 0.9, ease: EASE }} style={{ background: color }} />
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 rounded-[18px] border border-dashed border-cobalt/20 bg-cobalt-soft/30 p-10 text-center text-sm text-ink-soft">
      <span aria-hidden className="grid size-9 place-items-center rounded-full bg-white text-cobalt shadow-sm">○</span>
      {children}
    </div>
  )
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-busy>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="relative h-12 overflow-hidden rounded-2xl bg-mist">
          <span className="absolute inset-y-0 -left-1/3 w-1/3 animate-[shimmer_1.4s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/80 to-transparent" style={{ animationDelay: `${i * 0.08}s` }} />
        </div>
      ))}
    </div>
  )
}

/** "How this is calculated / why it matters" — every number on screen carries its reasoning. */
export function Reasoning({ how, why, source }: { how: ReactNode; why?: ReactNode; source?: ReactNode }) {
  return (
    <details className="group mt-4 rounded-2xl bg-mist/70 px-3.5 py-2.5 text-xs text-ink-soft transition-colors open:bg-cobalt-soft/50">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-ink/75 hover:text-cobalt-deep">
        <span className="grid size-5 place-items-center rounded-full bg-white font-mono text-[10px] text-cobalt shadow-sm">i</span>
        How this is calculated & why it matters
        <span className="ml-auto text-ink-soft transition-transform duration-300 group-open:rotate-180">⌄</span>
      </summary>
      <div className="mt-2.5 space-y-1.5 leading-relaxed">
        <p><b className="text-ink/80">How:</b> {how}</p>
        {why && <p><b className="text-ink/80">Why:</b> {why}</p>}
        {source && <p><b className="text-ink/80">Source:</b> {source}</p>}
      </div>
    </details>
  )
}

/** Horizontal scroller: snap points, faded edges, arrow buttons, and vertical wheel → sideways scroll. */
export function HScroll({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: true })
  const update = () => {
    const el = ref.current
    if (!el) return
    setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
  }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    update()
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      const atStart = el.scrollLeft <= 0 && e.deltaY < 0
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && e.deltaY > 0
      if (atStart || atEnd) return // let the page scroll when the row is exhausted
      e.preventDefault()
      e.stopPropagation()
      el.scrollBy({ left: e.deltaY, behavior: 'auto' })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    addEventListener('resize', update)
    return () => { el.removeEventListener('wheel', wheel); removeEventListener('resize', update) }
  }, [])
  const go = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <div className={`relative min-w-0 ${className}`}>
      <div ref={ref} onScroll={update} data-lenis-prevent
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:thin] [&>*]:snap-start">
        {children}
      </div>
      <div aria-hidden className={`pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-white to-transparent transition-opacity ${edge.left ? 'opacity-100' : 'opacity-0'}`} />
      <div aria-hidden className={`pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-white to-transparent transition-opacity ${edge.right ? 'opacity-100' : 'opacity-0'}`} />
      {edge.left && <button onClick={() => go(-1)} aria-label="Scroll left" className="absolute left-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-md ring-1 ring-ink/10 hover:bg-cobalt hover:text-white">‹</button>}
      {edge.right && <button onClick={() => go(1)} aria-label="Scroll right" className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-md ring-1 ring-ink/10 hover:bg-cobalt hover:text-white">›</button>}
    </div>
  )
}

/** Where a number comes from. Every screen that shows non-measured data must carry one (brief §7). */
const DATA_KIND: Record<string, { label: string; cls: string; hint: string }> = {
  illustrative: { label: 'Illustrative', cls: 'bg-amber-50 text-amber-900 ring-amber-200', hint: 'Seeded placeholder numbers, not from any record' },
  synthetic: { label: 'Synthetic demo data', cls: 'bg-cobalt-soft text-cobalt-deep ring-cobalt/20', hint: 'Computed from the synthetic demo world, not CNL data' },
  measured: { label: 'Measured', cls: 'bg-emerald-50 text-emerald-900 ring-emerald-200', hint: 'Computed from connected source records' },
}

export function DataBadge({ kind, source }: { kind: string; source?: string | null }) {
  const k = DATA_KIND[kind] ?? DATA_KIND.synthetic
  return (
    <span title={[k.hint, source].filter(Boolean).join(' · ')}
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${k.cls}`}>
      {k.label}
    </span>
  )
}
