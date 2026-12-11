import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { inr, pct } from '@/lib/format'

const DIV: Record<string, string> = { EB: '#7c9bff', HON: '#f6c66b', FMSG: '#ff8a65', FMCT: '#c39bff', SVC: '#5fddb8' }

/**
 * Partner DNA: each spoke is a product category ("gene"), each ring a month (inside = a year ago, outside = this month).
 * A dot is spend in that month. The outer bar is how many peers (same type and vertical) buy that gene; a glowing
 * empty spoke is a gene most peers have and this partner doesn't.
 */
export function PartnerDNA({ d }: { d: any }) {
  const reduce = useReducedMotion()
  const [hover, setHover] = useState<number | null>(null)
  const S = 520, c = S / 2, r0 = 62, r1 = 196
  const genes: any[] = d.genes
  const idx = useMemo(() => Object.fromEntries(genes.map((g, i) => [g.category, i])), [genes])
  const mi = useMemo(() => Object.fromEntries(d.months.map((m: string, i: number) => [m, i])), [d.months])
  const max = Math.max(1, ...d.cells.map((x: any) => x.amount))
  const ang = (i: number) => (i / genes.length) * Math.PI * 2 - Math.PI / 2
  const pt = (i: number, r: number) => [c + Math.cos(ang(i)) * r, c + Math.sin(ang(i)) * r]
  const ring = (m: number) => r0 + (m / Math.max(1, d.months.length - 1)) * (r1 - r0)
  const has = genes.filter((g) => g.has).length
  const hg = hover != null ? genes[hover] : null
  const spend = hg ? d.cells.filter((x: any) => x.category === hg.category).reduce((a: number, x: any) => a + x.amount, 0) : 0
  return (
    <div className="grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_240px]">
      <svg viewBox={`0 0 ${S} ${S}`} className="mx-auto h-auto w-full max-w-[520px]" role="img" aria-label={`Buying fingerprint of ${d.account.name}`}>
        <defs><filter id="dg"><feGaussianBlur stdDeviation="3" /></filter></defs>
        {d.months.map((m: string, i: number) => <circle key={m} cx={c} cy={c} r={ring(i)} fill="none" stroke="#ece4d6" strokeOpacity={i === d.months.length - 1 ? 0.14 : 0.04} />)}
        {genes.map((g, i) => {
          const [x0, y0] = pt(i, r0 - 6), [x1, y1] = pt(i, r1 + 4)
          const [bx0, by0] = pt(i, r1 + 14), [bx1, by1] = pt(i, r1 + 14 + g.peer_share * 46)
          const [lx, ly] = pt(i, r1 + 72)
          const col = DIV[g.division] ?? '#aba6bc'
          const missing = !g.has && g.peer_share >= 0.3
          const deg = (ang(i) * 180) / Math.PI
          const flip = deg > 90 || deg < -90
          return (
            <g key={g.category} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="cursor-pointer" opacity={hover == null || hover === i ? 1 : 0.35}>
              <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={missing ? '#ff6b7a' : col} strokeOpacity={missing ? 0.5 : 0.18} strokeDasharray={missing ? '2 4' : undefined} />
              <motion.line x1={bx0} y1={by0} x2={bx1} y2={by1} stroke={col} strokeWidth="5" strokeLinecap="round" strokeOpacity={g.has ? 0.9 : 0.35}
                initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, delay: 0.2 + i * 0.02, ease: [0.2, 0.7, 0.2, 1] }} />
              {missing && !reduce && <motion.circle cx={bx1} cy={by1} r="6" fill="#ff6b7a" animate={{ opacity: [0.2, 0.8, 0.2], r: [4, 8, 4] }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.1 }} />}
              <text x={lx} y={ly} fontSize="9.5" fill={missing ? '#ff6b7a' : g.has ? '#ece4d6' : '#6f6b86'} textAnchor="middle" dominantBaseline="middle"
                transform={`rotate(${flip ? deg + 180 : deg} ${lx} ${ly})`}>{g.label.length > 18 ? g.label.slice(0, 17) + '…' : g.label}</text>
              <path d={`M${c},${c} L${pt(i - 0.5, r1 + 60).join(',')} A${r1 + 60},${r1 + 60} 0 0 1 ${pt(i + 0.5, r1 + 60).join(',')} Z`} fill="transparent" />
            </g>
          )
        })}
        {d.cells.map((x: any, k: number) => {
          const i = idx[x.category], m = mi[x.month]
          if (i == null || m == null) return null
          const [px, py] = pt(i, ring(m))
          const col = DIV[genes[i].division] ?? '#aba6bc'
          const r = 2 + Math.sqrt(x.amount / max) * 9
          return (
            <g key={k} pointerEvents="none">
              <circle cx={px} cy={py} r={r * 1.8} fill={col} opacity="0.25" filter="url(#dg)" />
              <motion.circle cx={px} cy={py} r={r} fill={col} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} transition={{ delay: 0.6 + m * 0.05, type: 'spring' }} />
            </g>
          )
        })}
        <circle cx={c} cy={c} r={r0 - 14} fill="#0e1128" stroke="#f6c66b" strokeOpacity="0.35" />
        <text x={c} y={c - 8} textAnchor="middle" fontSize="26" fontWeight="700" fill="#f6c66b">{has}<tspan fontSize="14" fill="#8a869e">/{genes.length}</tspan></text>
        <text x={c} y={c + 12} textAnchor="middle" fontSize="9.5" className="font-mono" fill="#aba6bc" letterSpacing="1.5">GENES</text>
      </svg>
      <div className="space-y-3 text-sm">
        {hg ? (
          <div className="rounded-2xl border border-star/[0.08] p-4">
            <p className="font-semibold">{hg.label}</p>
            <p className="mt-1 text-xs text-dust">{pct(hg.peer_share, 0)} of {d.peers} similar partners buy this</p>
            <p className="num mt-2 text-lg" style={{ color: hg.has ? '#5fddb8' : '#ff6b7a' }}>{hg.has ? inr(spend) : 'Not bought in 12 months'}</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-star/[0.08] p-4 text-xs text-dust">Each spoke is a category. Dots are monthly spend, oldest month inside. The bar outside shows how many similar partners buy it.</div>
        )}
        <div>
          <p className="label mb-2">Missing genes</p>
          {d.missing.length === 0 ? <p className="text-xs text-dust">None: this partner buys what its peers buy.</p> : d.missing.map((g: any) => (
            <div key={g.category} className="mb-1.5 flex items-center justify-between gap-2 rounded-xl bg-alert/[0.06] px-3 py-2 text-xs">
              <span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-alert shadow-[0_0_8px_#ff6b7a]" />{g.label}</span>
              <span className="num text-dust">{pct(g.peer_share, 0)} of peers</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
