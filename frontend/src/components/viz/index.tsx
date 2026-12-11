import { motion, useInView, useReducedMotion } from 'motion/react'
import { useId, useRef } from 'react'
import { EASE } from '@/app/motion'
import { DIV_COLORS_MAP, DIV_NAME } from '@/app/theme'
import { inr, pct } from '@/lib/format'

/**
 * Signature instruments for the pitch screens. All SVG, all data-driven, all animate in once when seen and respect
 * reduced motion. Colours follow MASTER v6: polaris for the thing you are looking at, division colours only for divisions.
 */

const SYSTEM: Record<string, string> = { sap_b1: 'SAP Business One', tally: 'Tally Prime', zoho: 'Zoho Books', excel: 'Excel sheets' }
const RULE: Record<string, { label: string; hint: string }> = {
  gstin_exact: { label: 'GSTIN exact', hint: 'check digit validated' },
  pan_match: { label: 'PAN link', hint: 'same entity, other state' },
  fuzzy_name_city: { label: 'Fuzzy name · city', hint: 'token-set + embeddings' },
}

function useSeen<T extends Element>() {
  const ref = useRef<T>(null)
  const seen = useInView(ref, { once: true, margin: '0px 0px -10% 0px' })
  return [ref, seen] as const
}

/** Five division ledgers flowing through the three matching rules into one golden record per partner. */
export function MergeFlow({ systems, rules, golden, collapsed }: {
  systems: { division: string; system: string; records: number }[]
  rules: Record<string, number>
  golden: number
  collapsed: number
}) {
  const uid = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const [ref, seen] = useSeen<SVGSVGElement>()
  const W = 1000, H = 360
  const total = systems.reduce((s, x) => s + x.records, 0) || 1
  const maxW = 30
  const srcH = 56, srcGap = (H - systems.length * srcH) / (systems.length + 1)
  const src = systems.map((s, i) => ({ ...s, y: srcGap + i * (srcH + srcGap), w: Math.max(3, (s.records / total) * maxW * systems.length * 0.55) }))
  const ruleKeys = ['gstin_exact', 'pan_match', 'fuzzy_name_city'].filter((k) => rules[k] != null)
  const ruleTotal = ruleKeys.reduce((s, k) => s + rules[k], 0) || 1
  const rH = 62, rGap = 26, rTop = (H - ruleKeys.length * rH - (ruleKeys.length - 1) * rGap) / 2 - 14
  const rs = ruleKeys.map((k, i) => ({ k, n: rules[k], y: rTop + i * (rH + rGap), w: Math.max(3, (rules[k] / ruleTotal) * 46) }))
  const ex = 400, rx = 400, rw = 210, gx = 790, gw = 210
  const inletY = (i: number) => rTop + 10 + ((i + 0.5) / systems.length) * (ruleKeys.length * rH + (ruleKeys.length - 1) * rGap - 20)
  const draw = (d: number) => (reduce ? {} : { initial: { pathLength: 0, opacity: 0 }, animate: seen ? { pathLength: 1, opacity: 1 } : {}, transition: { duration: 1.4, ease: EASE, delay: d } })
  const fade = (d: number) => (reduce ? {} : { initial: { opacity: 0, y: 8 }, animate: seen ? { opacity: 1, y: 0 } : {}, transition: { duration: 0.6, ease: EASE, delay: d } })
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${total} raw records from ${systems.length} division systems resolved into ${golden} golden partners`}>
      <defs>
        {src.map((s) => (
          <linearGradient key={s.division} id={`${uid}g${s.division}`} x1="0" x2="1">
            <stop offset="0" stopColor={DIV_COLORS_MAP[s.division]} stopOpacity="0.85" /><stop offset="1" stopColor="#f6c66b" stopOpacity="0.55" />
          </linearGradient>
        ))}
        <linearGradient id={`${uid}gold`} x1="0" x2="1"><stop offset="0" stopColor="#f6c66b" stopOpacity="0.55" /><stop offset="1" stopColor="#f6c66b" stopOpacity="0.95" /></linearGradient>
        <radialGradient id={`${uid}halo`}><stop offset="0" stopColor="#f6c66b" stopOpacity="0.35" /><stop offset="1" stopColor="#f6c66b" stopOpacity="0" /></radialGradient>
      </defs>

      {/* ribbons: source -> engine */}
      {src.map((s, i) => {
        const d = `M190,${s.y + srcH / 2} C300,${s.y + srcH / 2} 300,${inletY(i)} ${ex},${inletY(i)}`
        return (
          <g key={s.division}>
            <motion.path d={d} fill="none" stroke={`url(#${uid}g${s.division})`} strokeWidth={s.w} strokeLinecap="round" opacity={0.42} {...draw(0.15 + i * 0.08)} />
            {!reduce && <path d={d} fill="none" stroke="#fff6e0" strokeWidth={1.6} strokeLinecap="round" strokeDasharray="2 22" className="animate-[flowdash_1.6s_linear_infinite]" opacity={seen ? 0.7 : 0} />}
          </g>
        )
      })}
      {/* ribbons: rule -> golden */}
      {rs.map((r, i) => {
        const y1 = r.y + rH / 2, y2 = H / 2 - 40 + i * 40
        const d = `M${rx + rw},${y1} C${rx + rw + 90},${y1} ${gx - 90},${y2} ${gx},${y2}`
        return (
          <g key={r.k}>
            <motion.path d={d} fill="none" stroke={`url(#${uid}gold)`} strokeWidth={r.w} strokeLinecap="round" opacity={0.5} {...draw(0.9 + i * 0.1)} />
            {!reduce && <path d={d} fill="none" stroke="#fff6e0" strokeWidth={1.6} strokeLinecap="round" strokeDasharray="2 20" className="animate-[flowdash_1.3s_linear_infinite]" opacity={seen ? 0.8 : 0} />}
          </g>
        )
      })}

      {/* sources */}
      {src.map((s, i) => (
        <motion.g key={s.division} {...fade(0.05 * i)}>
          <rect x="0" y={s.y} width="190" height={srcH} rx="14" fill="#151a38" stroke="rgba(236,228,214,.08)" />
          <rect x="0" y={s.y + 10} width="3.5" height={srcH - 20} rx="2" fill={DIV_COLORS_MAP[s.division]} />
          <text x="16" y={s.y + 23} className="fill-star font-display text-[13px] font-semibold">{SYSTEM[s.system] ?? s.system}</text>
          <text x="16" y={s.y + 41} className="fill-dust text-[11px]">{DIV_NAME[s.division] ?? s.division}</text>
          <text x="178" y={s.y + 34} textAnchor="end" className="num fill-star text-[14px]">{s.records.toLocaleString('en-IN')}</text>
        </motion.g>
      ))}

      {/* matching engine */}
      <motion.g {...fade(0.5)}>
        <text x={rx + rw / 2} y={rTop - 14} textAnchor="middle" className="fill-polaris font-mono text-[10px] uppercase tracking-[0.2em]">Match engine</text>
        {rs.map((r) => (
          <g key={r.k}>
            <rect x={rx} y={r.y} width={rw} height={rH} rx="16" fill="#1c2246" stroke="rgba(246,198,107,.28)" />
            <text x={rx + 16} y={r.y + 25} className="fill-star font-display text-[13.5px] font-semibold">{RULE[r.k].label}</text>
            <text x={rx + 16} y={r.y + 44} className="fill-dust text-[11px]">{RULE[r.k].hint}</text>
            <text x={rx + rw - 14} y={r.y + 36} textAnchor="end" className="num fill-polaris text-[16px]">{r.n.toLocaleString('en-IN')}</text>
          </g>
        ))}
        <text x={rx + rw / 2} y={rs.at(-1)!.y + rH + 22} textAnchor="middle" className="fill-dust text-[11px]">
          {(rules.review_queue ?? 0)} to steward review · {(rules.unmatched ?? 0)} unmatched
        </text>
      </motion.g>

      {/* golden */}
      <motion.g {...fade(1.1)}>
        <circle cx={gx + gw / 2} cy={H / 2} r="150" fill={`url(#${uid}halo)`} />
        <rect x={gx} y={H / 2 - 86} width={gw} height="172" rx="24" fill="#151a38" stroke="#f6c66b" strokeOpacity="0.6" />
        <text x={gx + gw / 2} y={H / 2 - 48} textAnchor="middle" className="fill-polaris font-mono text-[10px] uppercase tracking-[0.2em]">Golden records</text>
        <text x={gx + gw / 2} y={H / 2 + 12} textAnchor="middle" className="num fill-star text-[54px]" style={{ letterSpacing: '-0.04em' }}>{golden}</text>
        <text x={gx + gw / 2} y={H / 2 + 40} textAnchor="middle" className="fill-dust text-[12px]">one per partner</text>
        <text x={gx + gw / 2} y={H / 2 + 62} textAnchor="middle" className="fill-good text-[11.5px]">{collapsed.toLocaleString('en-IN')} duplicates collapsed</text>
      </motion.g>
    </svg>
  )
}

/** A ring that fills to a value: precision, recall, completion. */
export function RingGauge({ value, label, sub, color = '#f6c66b', size = 132, digits = 1 }: { value: number; label: string; sub?: string; color?: string; size?: number; digits?: number }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  const reduce = useReducedMotion()
  const r = 52, c = 2 * Math.PI * r
  return (
    <div ref={ref} className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 120 120" className="size-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(236,228,214,.07)" strokeWidth="9" />
          <motion.circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={c}
            initial={reduce ? false : { strokeDashoffset: c }} animate={seen ? { strokeDashoffset: c * (1 - Math.min(1, value)) } : {}} transition={{ duration: 1.4, ease: EASE }}
            style={{ filter: `drop-shadow(0 0 6px ${color}88)` }} />
        </svg>
        <div className="absolute inset-0 grid place-items-center"><span className="num text-[22px] tracking-[-0.04em] text-star">{pct(value, digits)}</span></div>
      </div>
      <div className="min-w-0"><p className="label">{label}</p>{sub && <p className="mt-1 text-xs leading-snug text-dust">{sub}</p>}</div>
    </div>
  )
}

/** Wallet arc: the partner's whole technology budget, with CNL's slice and what leaks to other distributors. */
export function WalletArc({ share, budget, spend }: { share: number; budget: number; spend: number }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  const reduce = useReducedMotion()
  const R = 120, cx = 150, cy = 150, len = Math.PI * R
  const s = Math.max(0.012, Math.min(1, share)) // keep a visible sliver
  const arc = `M${cx - R},${cy} A${R},${R} 0 0 1 ${cx + R},${cy}`
  const ang = Math.PI * (1 - s)
  const mx = cx + R * Math.cos(ang), my = cy - R * Math.sin(ang)
  return (
    <div ref={ref} className="relative">
      <svg viewBox="0 0 300 180" className="mx-auto w-full max-w-[360px]">
        <path d={arc} fill="none" stroke="rgba(236,228,214,.07)" strokeWidth="22" strokeLinecap="round" />
        <motion.path d={arc} fill="none" stroke="#ff8a65" strokeWidth="22" strokeLinecap="round" strokeDasharray={len}
          initial={reduce ? false : { strokeDashoffset: len }} animate={seen ? { strokeDashoffset: 0 } : {}} transition={{ duration: 1.3, ease: EASE }} opacity={0.55} />
        <motion.path d={arc} fill="none" stroke="#f6c66b" strokeWidth="22" strokeLinecap="round" strokeDasharray={len}
          initial={reduce ? false : { strokeDashoffset: len }} animate={seen ? { strokeDashoffset: len * (1 - s) } : {}} transition={{ duration: 1.3, ease: EASE, delay: 0.5 }}
          style={{ filter: 'drop-shadow(0 0 10px #f6c66b)' }} />
        <motion.g initial={reduce ? false : { opacity: 0 }} animate={seen ? { opacity: 1 } : {}} transition={{ delay: 1.4 }}>
          <line x1={mx} y1={my} x2={mx - 6} y2={my - 26} stroke="#f6c66b" strokeWidth="1" />
          <text x={mx - 8} y={my - 30} textAnchor="end" className="fill-polaris font-mono text-[10px] uppercase tracking-wider">CNL today</text>
        </motion.g>
        <text x={cx} y={cy - 34} textAnchor="middle" className="fill-dust font-mono text-[10px] uppercase tracking-[0.18em]">Wallet share</text>
        <text x={cx} y={cy + 4} textAnchor="middle" className="num fill-star text-[40px]" style={{ letterSpacing: '-0.04em' }}>{pct(share, 1)}</text>
        <text x={cx - R} y={cy + 24} textAnchor="middle" className="fill-dust text-[10px]">0</text>
        <text x={cx + R} y={cy + 24} textAnchor="middle" className="fill-dust text-[10px]">{inr(budget, 1)}</text>
      </svg>
      <div className="mt-1 grid grid-cols-2 gap-2 text-center text-xs">
        <div className="rounded-xl bg-polaris/[0.07] px-2 py-2"><span className="block font-mono text-[10px] uppercase tracking-wider text-polaris">With CNL</span><b className="num text-base text-star">{inr(spend)}</b></div>
        <div className="rounded-xl bg-[#ff8a65]/[0.08] px-2 py-2"><span className="block font-mono text-[10px] uppercase tracking-wider text-[#ff8a65]">Leaks elsewhere</span><b className="num text-base text-star">{inr(Math.max(0, budget - spend))}</b></div>
      </div>
    </div>
  )
}

/** A tapered funnel: each stage's width is its count, with the stage-to-stage conversion between them. */
export function FunnelViz({ stages }: { stages: { stage: string; count: number }[] }) {
  const uid = useId().replace(/:/g, '')
  const [ref, seen] = useSeen<SVGSVGElement>()
  const reduce = useReducedMotion()
  const W = 420, rowH = 44, gap = 8, max = Math.max(1, stages[0]?.count ?? 1)
  const H = stages.length * (rowH + gap)
  const wOf = (n: number) => 120 + (n / max) * (W - 200)
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Signal to revenue funnel">
      <defs>
        <linearGradient id={`${uid}f`} x1="0" x2="1"><stop offset="0" stopColor="#7c9bff" /><stop offset="0.55" stopColor="#f6c66b" /><stop offset="1" stopColor="#5fddb8" /></linearGradient>
      </defs>
      {stages.map((s, i) => {
        const w = wOf(s.count), wn = wOf(stages[i + 1]?.count ?? s.count * 0.9)
        const y = i * (rowH + gap), x = (W - w) / 2, xn = (W - wn) / 2
        const conv = i > 0 ? s.count / Math.max(1, stages[i - 1].count) : null
        const last = i === stages.length - 1
        return (
          <motion.g key={s.stage} initial={reduce ? false : { opacity: 0, scaleX: 0.6 }} animate={seen ? { opacity: 1, scaleX: 1 } : {}} style={{ transformOrigin: `${W / 2}px ${y}px` }} transition={{ duration: 0.7, ease: EASE, delay: i * 0.09 }}>
            <path d={`M${x},${y} L${x + w},${y} L${xn + wn},${y + rowH} L${xn},${y + rowH} Z`} fill={last ? '#5fddb8' : `url(#${uid}f)`} opacity={last ? 0.9 : 0.22 + 0.1 * (stages.length - i) / stages.length} />
            <path d={`M${x},${y} L${x + w},${y}`} stroke={last ? '#5fddb8' : '#f6c66b'} strokeOpacity="0.6" />
            <text x={W / 2} y={y + rowH / 2 + 5} textAnchor="middle" className={`text-[13px] capitalize ${last ? 'fill-void font-semibold' : 'fill-star'}`}>{s.stage} · <tspan className="num">{s.count.toLocaleString('en-IN')}</tspan></text>
            {conv != null && <text x={W - 4} y={y + rowH / 2 + 4} textAnchor="end" className="num fill-dust text-[11px]">{pct(conv)}</text>}
          </motion.g>
        )
      })}
    </svg>
  )
}

const RUNGS = [
  { l: 0, label: 'On track', note: 'owner acting', c: '#5fddb8' },
  { l: 1, label: 'Nudge', note: 'WhatsApp + email at 48 h', c: '#8fb8ff' },
  { l: 2, label: 'Reassign', note: 'next-best rep', c: '#f6c66b' },
  { l: 3, label: 'Head review', note: 'national sales head', c: '#ffb45e' },
  { l: 4, label: 'Digital nurture', note: 'automated, zero headcount', c: '#c39bff' },
]

/** The SLA escalation ladder as rising steps, with how many opportunities sit on each rung. */
export function LadderViz({ counts }: { counts: Record<string, number> }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  const reduce = useReducedMotion()
  const max = Math.max(1, ...RUNGS.slice(1).map((r) => counts[String(r.l)] ?? 0))
  return (
    <div ref={ref} className="grid grid-cols-5 items-end gap-2">
      {RUNGS.map((r, i) => {
        const n = counts[String(r.l)] ?? 0
        const h = 46 + i * 22
        return (
          <motion.div key={r.l} initial={reduce ? false : { opacity: 0, y: 16 }} animate={seen ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.6, ease: EASE, delay: i * 0.1 }} className="flex flex-col">
            <span className="num mb-1 text-center text-sm text-star">{n.toLocaleString('en-IN')}</span>
            <div className="relative overflow-hidden rounded-t-xl border border-b-0" style={{ height: h, borderColor: `${r.c}55`, background: `linear-gradient(180deg, ${r.c}30, ${r.c}08)` }}>
              {r.l > 0 && <motion.span className="absolute inset-x-0 bottom-0" style={{ background: `${r.c}55` }} initial={reduce ? false : { height: 0 }} animate={seen ? { height: `${(n / max) * 100}%` } : {}} transition={{ duration: 1, ease: EASE, delay: 0.3 + i * 0.1 }} />}
              <span className="absolute left-2 top-1.5 font-mono text-[10px] font-semibold" style={{ color: r.c }}>L{r.l}</span>
            </div>
            <span className="mt-1.5 text-center text-[11.5px] font-medium leading-tight text-star">{r.label}</span>
            <span className="text-center text-[10px] leading-tight text-dust">{r.note}</span>
          </motion.div>
        )
      })}
    </div>
  )
}
