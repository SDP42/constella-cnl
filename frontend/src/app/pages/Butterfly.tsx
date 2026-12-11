import { Pause, Play, RotateCcw } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { inr } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import { Card, DataBadge, Loading, Page, Reasoning, useApi } from '../kit'

const KIND_TONE: Record<string, string> = { decision: '#f6c66b', risk: '#5fddb8', cash: '#5fddb8', recovery: '#5fddb8', peer: '#5fddb8', revenue: '#8fb8ff', deal: '#ff8a65', competitor: '#ff6b7a', partner: '#c39bff', people: '#c39bff' }
const LEVERS = [
  { id: 'credit_cut', label: 'Cut a partner’s credit', unit: 'cut', min: 0.1, max: 0.6, step: 0.05, def: 0.3 },
  { id: 'price_rise', label: 'Raise a division’s prices', unit: 'rise', min: 0.01, max: 0.08, step: 0.005, def: 0.03 },
  { id: 'rep_leaves', label: 'A rep leaves', unit: '', min: 0.3, max: 0.3, step: 0.1, def: 0.3 },
] as const

/** Ripples on a pond: the decision is the pebble, each ring a wave of consequences that arrives later. */
function Pond({ data, day }: { data: any; day: number }) {
  const reduce = useReducedMotion()
  const W = 1180, H = 600, cx = W / 2, cy = H / 2
  const R = [0, 150, 222, 284]
  const pos = useMemo(() => {
    const out: Record<string, { x: number; y: number }> = { root: { x: cx, y: cy } }
    // every consequence gets its own direction, in the order it happens, so no two ever sit on top of each other
    const rest = [...data.nodes].filter((n: any) => n.kind !== 'decision').sort((a: any, b: any) => a.day - b.day)
    rest.forEach((n: any, i: number) => {
      const a = -Math.PI / 2 + (i / Math.max(1, rest.length)) * Math.PI * 2
      out[n.id] = { x: cx + Math.cos(a) * R[n.wave] * 1.15, y: cy + Math.sin(a) * R[n.wave] * 0.78 }
    })
    return out
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  const mx = Math.max(1, ...data.nodes.map((n: any) => Math.abs(n.impact)))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Ripple map of consequences">
      <defs><radialGradient id="pond"><stop offset="0" stopColor="#1a2150" /><stop offset="1" stopColor="#070918" stopOpacity="0" /></radialGradient></defs>
      <ellipse cx={cx} cy={cy} rx={(R[3] + 40) * 1.15} ry={(R[3] + 40) * 0.78} fill="url(#pond)" />
      {[1, 2, 3].map((w) => {
        const live = data.nodes.some((n: any) => n.wave === w && n.day <= day)
        return (
          <g key={w}>
            <ellipse cx={cx} cy={cy} rx={R[w] * 1.15} ry={R[w] * 0.78} fill="none" stroke="#8fb8ff" strokeOpacity={live ? 0.25 : 0.07} strokeDasharray="3 6" />
            <text x={cx} y={cy - R[w] * 0.78 - 6} textAnchor="middle" fontSize="10" fill="#8a869e" className="font-mono">{['', 'week 1', 'month 1', 'month 2–3'][w]}</text>
          </g>
        )
      })}
      {!reduce && day > 0 && day < 90 && [0, 1].map((k) => (
        <motion.ellipse key={`${k}-${Math.floor(day / 30)}`} cx={cx} cy={cy} fill="none" stroke="#f6c66b" initial={{ rx: 10, ry: 8, opacity: 0.6 }} animate={{ rx: (R[3] + 30) * 1.15, ry: (R[3] + 30) * 0.78, opacity: 0 }} transition={{ duration: 2.4, delay: k * 1.2, repeat: Infinity }} />
      ))}
      {data.nodes.filter((n: any) => n.parent).map((n: any) => {
        const a = pos[n.parent] ?? pos.root, b = pos[n.id]
        if (!b) return null
        const on = n.day <= day
        const mxp = (a.x + b.x) / 2 + (b.y - a.y) * 0.15, myp = (a.y + b.y) / 2 - (b.x - a.x) * 0.15
        return <motion.path key={`e${n.id}`} d={`M${a.x},${a.y} Q${mxp},${myp} ${b.x},${b.y}`} fill="none" stroke={n.impact >= 0 ? '#5fddb8' : '#ff6b7a'} strokeWidth="1.4" initial={false} animate={{ pathLength: on ? 1 : 0, opacity: on ? 0.55 : 0 }} transition={{ duration: 0.6 }} />
      })}
      {data.nodes.map((n: any) => {
        const p = pos[n.id]
        if (!p) return null
        const on = n.day <= day
        const r = n.kind === 'decision' ? 22 : 7 + (Math.abs(n.impact) / mx) * 14
        const tone = n.kind === 'decision' ? '#f6c66b' : n.impact > 0 ? '#5fddb8' : n.impact < 0 ? '#ff6b7a' : KIND_TONE[n.kind] ?? '#aba6bc'
        const left = p.x < cx - 4
        return (
          <motion.g key={n.id} initial={false} animate={{ opacity: on ? 1 : 0.08, scale: on ? 1 : 0.6 }} style={{ transformOrigin: `${p.x}px ${p.y}px` }} transition={{ duration: 0.5 }}>
            <circle cx={p.x} cy={p.y} r={r} fill={tone} fillOpacity={n.kind === 'decision' ? 1 : 0.85} style={{ filter: `drop-shadow(0 0 10px ${tone})` }} />
            {n.kind !== 'decision' && (
              <>
                <text x={p.x + (left ? -r - 6 : r + 6)} y={p.y - 2} textAnchor={left ? 'end' : 'start'} fontSize="13.5" fontWeight="600" fill="#ece4d6">{n.label.length > 34 ? n.label.slice(0, 33) + '…' : n.label}</text>
                <text x={p.x + (left ? -r - 6 : r + 6)} y={p.y + 15} textAnchor={left ? 'end' : 'start'} fontSize="12" className="font-mono" fill={n.impact > 0 ? '#5fddb8' : n.impact < 0 ? '#ff6b7a' : '#8a869e'}>{n.impact ? `${n.impact > 0 ? '+' : '−'}${inr(Math.abs(n.impact))}` : n.who !== 'CNL' ? `felt by ${n.who}` : ''} · day {n.day}</text>
              </>
            )}
          </motion.g>
        )
      })}
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#05061a">YOU</text>
    </svg>
  )
}

function Net({ tl, day }: { tl: any[]; day: number }) {
  const W = 600, H = 120
  const vals = tl.map((t) => t.net)
  const mn = Math.min(0, ...vals), mx = Math.max(0, ...vals), span = mx - mn || 1
  const y = (v: number) => 10 + (1 - (v - mn) / span) * (H - 20)
  const pts = tl.map((t) => `${(t.day / 90) * W},${y(t.net)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full" preserveAspectRatio="none" aria-label="Net effect over 90 days">
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="#ece4d6" strokeOpacity="0.15" strokeDasharray="3 4" />
      <polyline points={pts} fill="none" stroke="#f6c66b" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <rect x={(day / 90) * W} width={W - (day / 90) * W} y="0" height={H} fill="#070918" fillOpacity="0.7" />
      <line x1={(day / 90) * W} x2={(day / 90) * W} y1="0" y2={H} stroke="#f6c66b" strokeOpacity="0.6" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export default function Butterfly() {
  const role = useAuth((s) => s.user)!.role
  const opts = useApi<any>(['bf-opts'], '/api/arena/butterfly/options')
  const levers = LEVERS.filter((l) => l.id !== 'rep_leaves' || role === 'head' || role === 'steward')
  const [lever, setLever] = useState<(typeof LEVERS)[number]['id']>('credit_cut')
  const L = LEVERS.find((l) => l.id === lever)!
  const [size, setSize] = useState<number>(L.def)
  const [target, setTarget] = useState<string>('')
  const [day, setDay] = useState(0)
  const [play, setPlay] = useState(false)
  const o = opts.data
  const tgt = target || (o ? (lever === 'credit_cut' ? String(o.accounts[0]?.id ?? '') : lever === 'price_rise' ? o.divisions[0] ?? '' : String(o.reps[0]?.id ?? '')) : '')
  const d = useApi<any>(['bf', lever, tgt, size], tgt ? `/api/arena/butterfly?lever=${lever}&target=${tgt}&size=${size}` : null)
  useEffect(() => { setDay(0); setPlay(true) }, [d.data?.title])
  useEffect(() => {
    if (!play) return
    if (day >= 90) { setPlay(false); return }
    const t = setTimeout(() => setDay((x) => Math.min(90, x + 1)), 70)
    return () => clearTimeout(t)
  }, [play, day])
  const x = d.data
  const netNow = x ? x.nodes.filter((n: any) => n.day <= day).reduce((a: number, n: any) => a + n.impact, 0) : 0
  return (
    <Page kicker="One decision, every knock-on effect" title="Butterfly effect" actions={<DataBadge kind="illustrative" />}>
      <Card>
        <div className="grid gap-4 lg:grid-cols-[auto_1fr_1fr] lg:items-end">
          <div className="flex flex-wrap gap-1.5" role="tablist">
            {levers.map((l) => <button key={l.id} role="tab" aria-selected={lever === l.id} onClick={() => { setLever(l.id); setTarget(''); setSize(l.def) }} className={`rounded-full border px-3.5 py-2 text-sm ${lever === l.id ? 'border-polaris/50 bg-polaris/15 text-polaris' : 'border-star/10 text-dust hover:text-star'}`}>{l.label}</button>)}
          </div>
          <label className="block text-sm"><span className="text-dust">{lever === 'credit_cut' ? 'Partner' : lever === 'price_rise' ? 'Division' : 'Rep'}</span>
            <select value={tgt} onChange={(e) => setTarget(e.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-star/10 bg-dome px-3 text-sm">
              {o && lever === 'credit_cut' && o.accounts.map((a: any) => <option key={a.id} value={a.id}>{a.name} · {a.city} · uses {inr(a.credit_used)} of {inr(a.credit_limit)}</option>)}
              {o && lever === 'price_rise' && o.divisions.map((dv: string) => <option key={dv} value={dv}>{dv}</option>)}
              {o && lever === 'rep_leaves' && o.reps.map((r: any) => <option key={r.id} value={r.id}>{r.name} · {r.division} · {r.region}</option>)}
            </select>
          </label>
          {lever !== 'rep_leaves' ? (
            <label className="block text-sm"><span className="flex justify-between text-dust">How much<b className="num text-star">{(size * 100).toFixed(1)}% {L.unit}</b></span>
              <input type="range" min={L.min} max={L.max} step={L.step} value={size} onChange={(e) => setSize(+e.target.value)} className="mt-3 w-full accent-[#f6c66b]" />
            </label>
          ) : <div />}
        </div>
      </Card>
      {!x ? <div className="mt-4"><Loading rows={8} /></div> : (
        <div className="mt-4 space-y-4">
          <Card pad={false}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
              <div><p className="font-display text-xl font-semibold">{x.title}</p><p className="text-xs text-dust">Day {day} of 90</p></div>
              <div className="text-right"><p className="font-mono text-[10.5px] uppercase tracking-wider text-dust">Net so far</p><p className={`num text-2xl font-semibold ${netNow >= 0 ? 'text-good' : 'text-alert'}`}>{netNow >= 0 ? '+' : '−'}{inr(Math.abs(netNow))}</p></div>
            </div>
            <div className="mx-auto max-w-[1300px] px-3"><Pond data={x} day={day} /></div>
            <div className="flex items-center gap-3 border-t border-star/[0.06] px-5 py-3">
              <button onClick={() => { if (day >= 90) setDay(0); setPlay(!play) }} aria-label={play ? 'Pause' : 'Play'} className="btn-polaris grid size-9 place-items-center rounded-full text-void">{play ? <Pause className="size-4" /> : <Play className="size-4" />}</button>
              <input type="range" min={0} max={90} value={day} onChange={(e) => { setPlay(false); setDay(+e.target.value) }} className="flex-1 accent-[#f6c66b]" aria-label="Day" />
              <button onClick={() => { setDay(0); setPlay(true) }} aria-label="Replay" className="btn-ghost grid size-9 place-items-center rounded-full"><RotateCcw className="size-4" /></button>
            </div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <Card title="Net effect over 90 days" sub={`Gains ${inr(x.gain)} · losses ${inr(Math.abs(x.loss))}`}>
              <Net tl={x.timeline} day={day} />
              <p className={`mt-2 text-sm ${x.net >= 0 ? 'text-good' : 'text-alert'}`}>{x.net >= 0 ? 'Worth it on these numbers: ' : 'It backfires: '}<b className="num">{x.net >= 0 ? '+' : '−'}{inr(Math.abs(x.net))}</b> after 90 days.</p>
            </Card>
            <Card title="What happens, in order" pad={false}>
              <ol className="max-h-[360px] divide-y divide-star/[0.05] overflow-y-auto" data-lenis-prevent>
                {[...x.nodes].filter((n: any) => n.kind !== 'decision').sort((a: any, b: any) => a.day - b.day).map((n: any) => (
                  <li key={n.id} className={`grid grid-cols-[44px_1fr_auto] items-start gap-3 px-5 py-3 transition-opacity ${n.day <= day ? '' : 'opacity-35'}`}>
                    <span className="num text-xs text-dust">day {n.day}</span>
                    <span className="min-w-0"><span className="block text-sm font-medium">{n.label}</span><span className="block text-xs text-dust">{n.detail}</span></span>
                    <span className={`num text-sm ${n.impact > 0 ? 'text-good' : n.impact < 0 ? 'text-alert' : 'text-dust'}`}>{n.impact ? `${n.impact > 0 ? '+' : '−'}${inr(Math.abs(n.impact))}` : '—'}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      )}
      <Card className="mt-4" title="How the ripples are worked out">
        <Reasoning how="Credit cut: exposure saved = credit withdrawn × default risk (worse for late payers); deals that no longer fit the new headroom stall; volume falls with how much the partner relies on credit; competitors named in its notes gain churn risk; same-city CNL partners recapture some volume; freed capital is valued at 12% a year. Price rise: partners who mention competitors move about 10× the price rise in volume, others about 3×, and both grow faster at higher rises; open deals in the division lose win probability. Rep leaving: their open deals slip during reassignment, peers above capacity miss SLAs, partners who spoke mostly to that rep risk churn; account twins recover part of it."
          why="Every lever in distribution pulls three others. Seeing the second- and third-order effects before deciding stops a sensible-looking cut from costing more than it saves." />
      </Card>
    </Page>
  )
}
