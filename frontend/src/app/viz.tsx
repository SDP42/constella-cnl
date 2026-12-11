import { animate, motion, useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useState } from 'react'
import { inr, pct } from '@/lib/format'

/** Small, data-honest visuals shared by the Phase 2b pages (stone & gold palette). */

export const TONES = {
  gold: '#7C9BFF', goldFill: '#FF8A65', sage: '#5FDDB8', slate: '#7C9BFF', terracotta: '#FF8A65', plum: '#C39BFF',
  danger: '#FF6B7A', warn: '#FFB45E', stone: '#2A2F52', ink: '#ECE4D6',
}

/** Radial gauge. `value` is a share 0..1 (or of `max`). */
export function Ring({ value, max = 1, size = 76, stroke = 8, color = TONES.gold, label, sub, children }: {
  value: number; max?: number; size?: number; stroke?: number; color?: string; label?: ReactNode; sub?: ReactNode; children?: ReactNode
}) {
  const reduce = useReducedMotion()
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const share = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <div className="flex items-center gap-3">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${Math.round(share * 100)} percent`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(236,228,214,0.07)" strokeWidth={stroke} />
          <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={c} initial={{ strokeDashoffset: reduce ? c * (1 - share) : c }} animate={{ strokeDashoffset: c * (1 - share) }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
        </svg>
        <div className="num absolute inset-0 grid place-items-center text-sm font-semibold">{children ?? `${Math.round(share * 100)}%`}</div>
      </div>
      {(label || sub) && <div className="min-w-0">{label && <p className="text-sm font-medium leading-tight">{label}</p>}{sub && <p className="mt-0.5 text-xs text-ink-soft">{sub}</p>}</div>}
    </div>
  )
}

/** 100% stacked bar with an optional legend. */
export function StackBar({ parts, height = 10, legend = false }: { parts: { label: string; value: number; color: string }[]; height?: number; legend?: boolean }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1
  return (
    <div>
      <div className="flex w-full overflow-hidden rounded-full bg-ink/5" style={{ height }}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <motion.div key={p.label} title={`${p.label}: ${p.value}`} style={{ background: p.color }} initial={{ width: 0 }} animate={{ width: `${(p.value / total) * 100}%` }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }} />
        ))}
      </div>
      {legend && (
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-soft">
          {parts.map((p) => <li key={p.label} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: p.color }} />{p.label} <span className="num">{p.value}</span></li>)}
        </ul>
      )}
    </div>
  )
}

/** Slab ladder: where turnover sits against each slab threshold of a rebate scheme. */
export function SlabMeter({ turnover, slabs, compact = false }: { turnover: number; slabs: number[][]; compact?: boolean }) {
  if (!slabs?.length) return null
  const top = slabs[slabs.length - 1][0] * 1.15
  const pos = (v: number) => `${Math.min(100, (v / top) * 100)}%`
  const reached = slabs.filter((s) => turnover >= s[0]).length
  return (
    <div className={compact ? 'w-40' : 'w-full'}>
      <div className="relative h-2.5 rounded-full bg-ink/5">
        <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: `linear-gradient(90deg, ${TONES.goldFill}, ${TONES.gold})` }}
          initial={{ width: 0 }} animate={{ width: pos(turnover) }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
        {slabs.map((s, i) => (
          <span key={s[0]} title={`${inr(s[0])} → ${pct(s[1], 1)}`} className={`absolute -top-1 h-4.5 w-0.5 rounded ${i < reached ? 'bg-ink' : 'bg-ink/25'}`} style={{ left: pos(s[0]) }} />
        ))}
      </div>
      {!compact && (
        <div className="relative mt-1 h-4 text-[10px] text-ink-soft">
          {slabs.map((s, i) => <span key={s[0]} className={`num absolute -translate-x-1/2 ${i < reached ? 'font-semibold text-ink' : ''}`} style={{ left: pos(s[0]) }}>{pct(s[1], 1)}</span>)}
        </div>
      )}
    </div>
  )
}

/** Horizontal weighted bar for one explainable signal (score 0..1, weight shown as the track length). */
export function SignalBar({ label, score, weight, detail }: { label: string; score: number; weight?: number | null; detail?: string }) {
  const color = score >= 0.85 ? TONES.danger : score >= 0.5 ? TONES.warn : TONES.sage
  return (
    <div title={detail} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-2 text-xs">
      <span className="truncate text-ink-soft">{label}{weight ? <span className="text-ink-soft/70"> ×{weight}</span> : ''}</span>
      <span className="h-1.5 rounded-full bg-ink/5"><motion.span className="block h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${score * 100}%` }} transition={{ duration: 0.6 }} /></span>
      <span className="num text-right">{Math.round(score * 100)}%</span>
    </div>
  )
}

/** Number that counts up to `value` (formatted by `fmt`); static under reduced motion. */
export function CountUp({ value, fmt = (v: number) => inr(v), duration = 1.1 }: { value: number; fmt?: (v: number) => string; duration?: number }) {
  const reduce = useReducedMotion()
  const [v, setV] = useState(reduce ? value : 0)
  useEffect(() => {
    if (reduce) { setV(value); return }
    const c = animate(0, value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: setV })
    return () => c.stop()
  }, [value, reduce, duration])
  return <span className="num">{fmt(v)}</span>
}
