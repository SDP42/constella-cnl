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
    <div className="mx-auto w-full max-w-[1920px] px-4 pb-20 pt-5 md:px-8 md:pt-7">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          {kicker && (
            <motion.p initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: EASE }}
              className="mb-3 flex items-center gap-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-dust">
              <span className="size-1.5 rotate-45 bg-polaris shadow-[0_0_8px_#f6c66b]" />{kicker}
            </motion.p>
          )}
          <h1 className="display text-[clamp(2.1rem,3.8vw,3.4rem)] text-star">
            {typeof title === 'string' ? <RiseText text={title} accentLast /> : title}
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

export function Card({ title, sub, right, children, className = '', pad = true, pitch }: {
  title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean; pitch?: string
}) {
  const reduce = useReducedMotion()
  return (
    <motion.section initial={reduce ? false : { opacity: 0, y: 18, filter: 'blur(6px)' }} whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, margin: '0px 0px -6% 0px' }} transition={{ duration: 0.7, ease: EASE }}
      data-pitch={pitch} className={`pane overflow-hidden transition-[border-color] duration-300 hover:border-polaris/20 ${className}`}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-3 px-5 pb-1 pt-4">
          <div className="min-w-0">
            {title && <h2 className="font-display text-[15.5px] font-semibold tracking-[-0.02em] text-star">{title}</h2>}
            {sub && <p className="mt-0.5 text-[12.5px] leading-snug text-dust">{sub}</p>}
          </div>
          {right}
        </header>
      )}
      <div className={pad ? 'p-5 pt-3' : ''}>{children}</div>
    </motion.section>
  )
}

/** Magnitude readout: a figure that counts up when it comes into view, with its star colour. */
export function Stat({ label, value, sub, tone, icon, pitch }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; icon?: ReactNode; pitch?: string }) {
  const c = tone ?? '#f6c66b'
  const reduce = useReducedMotion()
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 14, filter: 'blur(6px)' }} whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }} viewport={{ once: true }}
      transition={{ duration: 0.6, ease: EASE }} data-pitch={pitch} className="pane lift group relative overflow-hidden p-4 md:p-5">
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-28 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-25" style={{ background: c }} />
      <div className="flex items-center justify-between gap-2">
        <p className="label flex min-w-0 items-center gap-2"><span className="size-1.5 shrink-0 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}` }} /><span className="truncate">{label}</span></p>
        {icon && <span className="text-dust transition-colors duration-300 group-hover:text-star">{icon}</span>}
      </div>
      <div className="num mt-3 whitespace-nowrap text-[clamp(1.3rem,1.75vw,1.75rem)] font-medium leading-none tracking-[-0.04em] text-star"><AnimatedValue value={value} /></div>
      {sub && <div className="mt-2 text-xs leading-snug text-dust">{sub}</div>}
    </motion.div>
  )
}

export function KindPill({ kind }: { kind: string }) {
  const k = KIND[kind] ?? { label: kind, color: '#aba6bc' }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
      style={{ background: `${k.color}14`, color: k.color }}>
      <span className="size-1.5 rounded-full" style={{ background: k.color }} />{k.label}
    </span>
  )
}

export function DivDot({ div, label = false }: { div: string; label?: boolean }) {
  const c = DIV_COLORS_MAP[div] ?? '#aba6bc'
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
      <span className="size-2 rotate-45" style={{ background: c, boxShadow: `0 0 6px ${c}` }} />
      {label && div}
    </span>
  )
}

const STATUS_TONE: Record<string, string> = {
  assigned: '#8fb8ff', accepted: '#c39bff', contacted: '#67d4f0', proposal: '#f6c66b', negotiation: '#ff8a65',
  won: '#5fddb8', lost: '#8a869e', nurture: '#8a869e', new: '#8fb8ff',
}
export function StatusPill({ status }: { status: string }) {
  const c = STATUS_TONE[status] ?? '#aba6bc'
  return <span className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize" style={{ background: `${c}14`, color: c }}>{status}</span>
}

export function Bar({ value, color = '#f6c66b', max = 1 }: { value: number; color?: string; max?: number }) {
  const w = Math.min(100, (value / max) * 100)
  return (
    <div className="relative h-2 w-full rounded-full bg-star/[0.06] shadow-[inset_0_0_0_1px_rgb(236_228_214/0.05)]">
      {/* quarter ticks */}
      <div aria-hidden className="pointer-events-none absolute inset-0 flex justify-between px-[25%]">{[0, 1, 2].map((i) => <span key={i} className="h-full w-px bg-star/[0.08]" />)}</div>
      <motion.div className="relative h-full overflow-hidden rounded-full" initial={{ width: 0 }} whileInView={{ width: `${w}%` }} viewport={{ once: true }}
        transition={{ duration: 1, ease: EASE }} style={{ background: `linear-gradient(90deg, ${color}33, ${color}cc 70%, ${color})`, boxShadow: `0 0 12px -2px ${color}aa` }}>
        <span aria-hidden className="absolute inset-y-0 w-10 animate-[cn-shimmer_2.8s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/35 to-transparent" />
      </motion.div>
      {w > 0 && <motion.span aria-hidden className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#05061a]" initial={{ left: 0, opacity: 0 }} whileInView={{ left: `${w}%`, opacity: 1 }} viewport={{ once: true }}
        transition={{ duration: 1, ease: EASE }} style={{ background: color, boxShadow: `0 0 10px ${color}, 0 0 2px #fff` }} />}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 rounded-[16px] border border-dashed border-star/12 p-10 text-center text-sm text-dust">
      <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" className="opacity-60"><path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z" fill="none" stroke="#aba6bc" strokeWidth="1.2" /></svg>
      {children}
    </div>
  )
}

export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-busy>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="relative h-12 overflow-hidden rounded-xl bg-star/[0.04]">
          <span className="absolute inset-y-0 -left-1/3 w-1/3 animate-[shimmer_1.4s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-star/[0.06] to-transparent" style={{ animationDelay: `${i * 0.08}s` }} />
        </div>
      ))}
    </div>
  )
}

/** "How this is calculated / why it matters" — every number on screen carries its reasoning. */
export function Reasoning({ how, why, source }: { how: ReactNode; why?: ReactNode; source?: ReactNode }) {
  return (
    <details className="group mt-4 rounded-xl border border-star/[0.07] bg-star/[0.025] px-3.5 py-2.5 text-xs text-dust transition-colors open:border-polaris/20 open:bg-polaris/[0.04]">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-star/80 hover:text-polaris">
        <span className="grid size-5 place-items-center rounded-full border border-polaris/40 font-mono text-[10px] text-polaris">i</span>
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
      {edge.left && <button onClick={() => go(-1)} aria-label="Scroll left" className="absolute left-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-md ring-1 ring-ink/10 hover:bg-polaris hover:text-void">‹</button>}
      {edge.right && <button onClick={() => go(1)} aria-label="Scroll right" className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-md ring-1 ring-ink/10 hover:bg-polaris hover:text-void">›</button>}
    </div>
  )
}

/** Where a number comes from. Every screen that shows non-measured data must carry one (brief §7). */
const DATA_KIND: Record<string, { label: string; cls: string; hint: string }> = {
  illustrative: { label: 'Illustrative', cls: 'bg-caution/10 text-caution ring-caution/30', hint: 'Seeded placeholder numbers, not from any record' },
  synthetic: { label: 'Synthetic demo data', cls: 'bg-ice/10 text-ice ring-ice/25', hint: 'Computed from the synthetic demo world, not CNL data' },
  measured: { label: 'Measured', cls: 'bg-good/10 text-good ring-good/25', hint: 'Computed from connected source records' },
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
