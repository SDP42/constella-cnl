import { keepPreviousData } from '@tanstack/react-query'
import { motion } from 'motion/react'
import { useDeferredValue, useState } from 'react'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Loading, Page, Reasoning, useApi } from '../kit'

/** A physical-feeling dial: drag around the arc or use the arrow keys. */
function Dial({ label, value, min, max, step, fmt, onChange, tone }: { label: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; onChange: (v: number) => void; tone: string }) {
  const t = (value - min) / (max - min)
  const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5
  const ang = a0 + sweep * t
  const R = 62, c = 80
  const arc = (from: number, to: number) => {
    const [x0, y0] = [c + Math.cos(from) * R, c + Math.sin(from) * R], [x1, y1] = [c + Math.cos(to) * R, c + Math.sin(to) * R]
    return `M${x0},${y0} A${R},${R} 0 ${to - from > Math.PI ? 1 : 0} 1 ${x1},${y1}`
  }
  const set = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    let a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2)
    if (a < a0 - Math.PI * 0.25) a += Math.PI * 2
    const nt = Math.min(1, Math.max(0, (a - a0) / sweep))
    onChange(Math.round((min + nt * (max - min)) / step) * step)
  }
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 160 150" className="w-44 cursor-grab touch-none select-none active:cursor-grabbing" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={fmt(value)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(e) }} onPointerMove={(e) => e.buttons && set(e)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(Math.min(max, +(value + step).toFixed(4))); if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(Math.max(min, +(value - step).toFixed(4))) }}>
        {Array.from({ length: 31 }).map((_, i) => { const a = a0 + (sweep * i) / 30; return <line key={i} x1={c + Math.cos(a) * 72} y1={c + Math.sin(a) * 72} x2={c + Math.cos(a) * (i % 5 ? 76 : 79)} y2={c + Math.sin(a) * (i % 5 ? 76 : 79)} stroke="#ece4d6" strokeOpacity={i / 30 <= t ? 0.7 : 0.15} /> })}
        <path d={arc(a0, a0 + sweep)} fill="none" stroke="rgba(236,228,214,0.07)" strokeWidth="10" strokeLinecap="round" />
        <path d={arc(a0, Math.max(a0 + 0.001, ang))} fill="none" stroke={tone} strokeWidth="10" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 8px ${tone})` }} />
        <circle cx={c} cy={c} r="44" fill="#0e1128" stroke="rgba(236,228,214,0.08)" />
        <motion.circle cx={c + Math.cos(ang) * R} cy={c + Math.sin(ang) * R} r="9" fill="#ece4d6" stroke={tone} strokeWidth="3" layout />
        <text x={c} y={c + 2} textAnchor="middle" fontSize="20" fontWeight="700" fill="#ece4d6" className="font-mono">{fmt(value)}</text>
        <text x={c} y={c + 20} textAnchor="middle" fontSize="9" fill="#8a869e" letterSpacing="1.5">{label.toUpperCase()}</text>
      </svg>
    </div>
  )
}

function Delta({ label, base, now, money = true, invert = false }: { label: string; base: number; now: number; money?: boolean; invert?: boolean }) {
  const d = now - base, good = invert ? d <= 0 : d >= 0
  return (
    <div className="pane p-4">
      <p className="font-mono text-[10.5px] uppercase tracking-wider text-dust">{label}</p>
      <motion.p key={now} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} className="num mt-1.5 text-2xl font-semibold">{money ? inr(now) : now.toLocaleString('en-IN')}</motion.p>
      <p className={`num mt-1 text-xs ${d === 0 ? 'text-dust' : good ? 'text-good' : 'text-alert'}`}>{d === 0 ? 'no change' : `${d > 0 ? '+' : '−'}${money ? inr(Math.abs(d)) : Math.abs(d)} vs today`}</p>
    </div>
  )
}

export default function WhatIf() {
  const [disc, setDisc] = useState(0)
  const [credit, setCredit] = useState(1)
  const [effort, setEffort] = useState(0.5)
  const q = useDeferredValue(`discount=${disc}&credit=${credit}&effort=${effort}`)
  const d = useApi<any>(['whatif', q], `/api/atlas/whatif?${q}`, { placeholderData: keepPreviousData })
  const x = d.data
  const maxM = x ? Math.max(...x.curve.map((c: any) => c.margin)) : 1, maxR = x ? Math.max(...x.curve.map((c: any) => c.revenue)) : 1
  return (
    <Page kicker="Turn the knobs, watch the pipeline" title="What-if dial"
      actions={<><button onClick={() => { setDisc(0); setCredit(1); setEffort(0.5) }} className="btn-ghost rounded-full px-3 py-2 text-xs">Reset to today</button><DataBadge kind="illustrative" /></>}>
      <Card>
        <div className="grid items-center gap-6 lg:grid-cols-[auto_1fr]">
          <div className="flex flex-wrap justify-center gap-2">
            <Dial label="Discount" value={disc} min={0} max={0.15} step={0.01} fmt={(v) => `${Math.round(v * 100)}%`} onChange={setDisc} tone="#ff8a65" />
            <Dial label="Credit limit" value={credit} min={0.5} max={2} step={0.1} fmt={(v) => `${v.toFixed(1)}×`} onChange={setCredit} tone="#8fb8ff" />
            <Dial label="Rep effort" value={effort} min={0} max={1} step={0.1} fmt={(v) => `${Math.round(v * 100)}`} onChange={setEffort} tone="#5fddb8" />
          </div>
          {!x ? <Loading rows={4} /> : (
            <div className="grid grid-cols-2 gap-3">
              <Delta label="Expected revenue" base={x.base.revenue} now={x.scenario.revenue} />
              <Delta label="Expected margin" base={x.base.margin} now={x.scenario.margin} />
              <Delta label="Deals inside credit" base={x.base.deals} now={x.scenario.deals} money={false} />
              <Delta label="Below margin floor" base={x.base.breaches} now={x.scenario.breaches} money={false} invert />
            </div>
          )}
        </div>
      </Card>
      {x && (
        <Card className="mt-4" title="Revenue and margin across every discount" sub={`At your credit and effort settings. Margin peaks at ${pct(x.sweet_spot, 0)} discount.`}>
          <svg viewBox="0 0 640 220" className="h-auto w-full" role="img" aria-label="Revenue and margin by discount">
            {[0, 0.25, 0.5, 0.75, 1].map((g) => <line key={g} x1="40" x2="620" y1={20 + g * 170} y2={20 + g * 170} stroke="rgba(236,228,214,0.06)" />)}
            {(['revenue', 'margin'] as const).map((k) => {
              const mx = k === 'revenue' ? maxR : maxM
              const pts = x.curve.map((c: any, i: number) => `${40 + i * (580 / 15)},${190 - (c[k] / mx) * 160}`).join(' ')
              return <motion.polyline key={k + q} points={pts} fill="none" stroke={k === 'revenue' ? '#8fb8ff' : '#f6c66b'} strokeWidth="2.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }} />
            })}
            <motion.line x1={40 + disc * 100 * (580 / 15)} x2={40 + disc * 100 * (580 / 15)} y1="14" y2="196" stroke="#ff8a65" strokeDasharray="3 4" animate={{ x1: 40 + disc * 100 * (580 / 15), x2: 40 + disc * 100 * (580 / 15) }} />
            {x.curve.map((c: any, i: number) => i % 3 === 0 && <text key={i} x={40 + i * (580 / 15)} y="212" textAnchor="middle" fontSize="10" fill="#8a869e" className="font-mono">{Math.round(c.discount * 100)}%</text>)}
            <text x="44" y="14" fontSize="10.5" fill="#8fb8ff">— revenue</text><text x="120" y="14" fontSize="10.5" fill="#f6c66b">— margin</text>
          </svg>
          <Reasoning how={`Over the ${x.open_deals} open deals in your scope: each point of discount lifts win probability by 3% (relative); rep effort scales it between 0.75× and 1.25×; a deal only counts if its value fits the partner's credit headroom times the credit dial. Margin subtracts the discount from each deal's estimated margin; deals that fall under 2.5% of value are counted as below the floor.`}
            why="It makes the trade-off visible before anyone approves a blanket discount or a credit extension: revenue rises, margin usually doesn't." />
        </Card>
      )}
    </Page>
  )
}
