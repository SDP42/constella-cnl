import { motion, useReducedMotion } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Loading, Page, Reasoning, Stat, useApi } from '../kit'
import { ZoomPan } from '../motion'

/** Partner sky: every partner is a star at its real location. Brightness = what it buys from CNL; the dim halo = what it buys elsewhere. */
const TYPE_TONE: Record<string, string> = { enterprise: '#7c9bff', system_integrator: '#c39bff', reseller: '#ff8a65', retailer: '#f6c66b', smb: '#5fddb8' }
const W = 900, H = 980
const proj = (lat: number, lng: number) => [((lng - 67.5) / (97.5 - 67.5)) * W, ((36 - lat) / (36 - 7)) * H] as const

export default function Sky() {
  const d = useApi<any>(['sky'], '/api/accounts?limit=600&sort=name')
  const nav = useNavigate()
  const reduce = useReducedMotion()
  const [mode, setMode] = useState<'cnl' | 'gap'>('cnl')
  const [region, setRegion] = useState('')
  const [hover, setHover] = useState<any>(null)
  // time machine: null = the 12-month total; a number = one month, played back like a time-lapse
  const tl = useApi<any>(['sky-tl'], '/api/atlas/sky-timeline')
  const [month, setMonth] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setMonth((m) => { const n = m == null ? 0 : m + 1; if (n > 11) { setPlaying(false); return null } return n }), 900)
    return () => clearInterval(id)
  }, [playing])
  const monthMax = useMemo(() => Math.max(1, ...Object.values<number[]>(tl.data?.series ?? {}).flat()), [tl.data])
  const monthTotals = useMemo(() => Array.from({ length: 12 }, (_, i) => Object.values<number[]>(tl.data?.series ?? {}).reduce((a, v) => a + (v[i] ?? 0), 0)), [tl.data])
  const items: any[] = d.data?.items ?? []
  const stars = useMemo(() => {
    const maxS = Math.max(1, ...items.map((a) => a.spend_12m || 0))
    const maxL = Math.max(1, ...items.map((a) => a.leakage || 0))
    return items.filter((a) => a.lat && a.lng).map((a, i) => {
      const [x, y] = proj(a.lat, a.lng)
      const jx = ((i * 9301 + 49297) % 233280) / 233280 - 0.5, jy = ((i * 4831 + 1234) % 233280) / 233280 - 0.5 // stable jitter so a city's partners spread out
      return { ...a, x: x + jx * 26, y: y + jy * 26, mag: Math.sqrt((a.spend_12m || 0) / maxS), gap: Math.sqrt((a.leakage || 0) / maxL), tone: TYPE_TONE[a.type] ?? '#8fb8ff' }
    })
  }, [items])
  const shown = stars.filter((s) => !region || s.region === region)
  // constellations: the eight brightest partners of each region, joined nearest-first
  const lines = useMemo(() => {
    const out: [number, number, number, number, string][] = []
    for (const r of ['North', 'South', 'East', 'West']) {
      const top = stars.filter((s) => s.region === r).sort((a, b) => b.spend_12m - a.spend_12m).slice(0, 8)
      if (top.length < 2) continue
      const used = [top[0]]; const rest = top.slice(1)
      while (rest.length) {
        let bi = 0, bj = 0, bd = Infinity
        used.forEach((u, i) => rest.forEach((v, j) => { const dd = (u.x - v.x) ** 2 + (u.y - v.y) ** 2; if (dd < bd) { bd = dd; bi = i; bj = j } }))
        out.push([used[bi].x, used[bi].y, rest[bj].x, rest[bj].y, r]); used.push(rest.splice(bj, 1)[0])
      }
    }
    return out
  }, [stars])
  const totalS = shown.reduce((a, s) => a + (s.spend_12m || 0), 0)
  const totalL = shown.reduce((a, s) => a + (s.leakage || 0), 0)

  return (
    <Page kicker="Every partner is a star" title="Partner sky"
      actions={<>
        <div className="flex rounded-full border border-star/10 p-1 text-xs" role="group" aria-label="Brightness">
          {([['cnl', 'Bought from CNL'], ['gap', 'Bought elsewhere']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`rounded-full px-3 py-1.5 font-medium ${mode === k ? 'bg-polaris text-void' : 'text-dust hover:text-star'}`}>{l}</button>
          ))}
        </div>
        <select value={region} onChange={(e) => setRegion(e.target.value)} className="btn-ghost rounded-full px-3 py-2 text-xs" aria-label="Region">
          <option value="">All regions</option>{['North', 'South', 'East', 'West'].map((r) => <option key={r}>{r}</option>)}
        </select>
        <DataBadge kind="synthetic" />
      </>}>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Stars in view" value={shown.length.toLocaleString('en-IN')} sub="partners with a location" />
        <Stat label="Light from CNL" value={inr(totalS)} sub="12-month spend" tone="#f6c66b" />
        <Stat label="Light elsewhere" value={inr(totalL)} sub="estimated wallet gap" tone="#8fb8ff" />
        <Stat label="Share of light" value={pct(totalS / Math.max(1, totalS + totalL), 1)} sub="CNL share of wallet" tone="#5fddb8" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Card pad={false}>
          {!d.data ? <div className="p-5"><Loading rows={8} /></div> : (
            <ZoomPan className="bg-[radial-gradient(ellipse_at_center,#11163a,#070918_70%)]" max={6}>
              <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block h-[min(78vh,860px)] w-auto" role="img" aria-label="Map of partners as stars">
                <defs><filter id="sg"><feGaussianBlur stdDeviation="3" /></filter></defs>
                {lines.filter((l) => !region || l[4] === region).map(([x1, y1, x2, y2], i) => (
                  <motion.line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f6c66b" strokeOpacity="0.28" strokeWidth="0.8"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, delay: 0.4 + i * 0.03 }} />
                ))}
                {shown.map((s, i) => {
                  const mv = month != null ? (tl.data?.series?.[s.id]?.[month] ?? 0) : null
                  const m = mv != null ? Math.sqrt(mv / monthMax) * 1.4 : mode === 'cnl' ? s.mag : s.gap
                  if (mv === 0) return <circle key={s.id} cx={s.x} cy={s.y} r="1" fill="#ece4d6" opacity="0.12" />
                  const r = 1.2 + m * 7
                  const c = mode === 'cnl' ? s.tone : '#8fb8ff'
                  return (
                    <g key={s.id} onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)} onClick={() => nav(`/app/accounts/${s.id}`)} className="cursor-pointer">
                      {mode === 'cnl' && s.gap > 0.25 && <circle cx={s.x} cy={s.y} r={r + 3 + s.gap * 6} fill="none" stroke="#8fb8ff" strokeOpacity="0.18" strokeDasharray="2 3" />}
                      <circle cx={s.x} cy={s.y} r={r * 2.2} fill={c} opacity={0.12 + m * 0.25} filter="url(#sg)" />
                      <motion.circle cx={s.x} cy={s.y} r={r} fill={c}
                        initial={reduce ? false : { opacity: 0, scale: 0 }} animate={reduce ? undefined : { opacity: [0.65 + m * 0.35, 1, 0.65 + m * 0.35], scale: 1 }}
                        transition={{ opacity: { duration: 2.5 + (i % 7) * 0.4, repeat: Infinity, delay: (i % 11) * 0.2 }, scale: { duration: 0.6, delay: (i % 60) * 0.012 } }} />
                      {s.open_opps > 3 && <path d={`M${s.x},${s.y - r - 5} l1.2,3.8 3.8,1.2 -3.8,1.2 -1.2,3.8 -1.2,-3.8 -3.8,-1.2 3.8,-1.2z`} fill="#f6c66b" transform={`translate(0,-4)`} />}
                    </g>
                  )
                })}
                {hover && (
                  <g pointerEvents="none" transform={`translate(${Math.min(W - 230, hover.x + 12)},${Math.max(10, hover.y - 70)})`}>
                    <rect width="220" height="78" rx="10" fill="#121634" stroke="#f6c66b" strokeOpacity="0.35" />
                    <text x="12" y="22" fontSize="13" fontWeight="600" fill="#ece4d6">{hover.name.slice(0, 26)}</text>
                    <text x="12" y="40" fontSize="11" fill="#aba6bc">{hover.city} · {hover.type.replace('_', ' ')}</text>
                    <text x="12" y="60" fontSize="11" fill="#f6c66b" className="font-mono">{inr(hover.spend_12m)} CNL · {pct(hover.wallet_share, 1)} share</text>
                  </g>
                )}
              </svg>
            </ZoomPan>
          )}
          {tl.data && (
            <div className="flex items-center gap-3 border-t border-star/[0.06] px-4 py-3">
              <button onClick={() => { if (!playing && month == null) setMonth(0); setPlaying((v) => !v) }} aria-label={playing ? 'Pause time machine' : 'Play twelve months'} className="btn-polaris grid size-9 shrink-0 place-items-center rounded-full text-void">{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>
              <div className="relative flex-1">
                <svg viewBox="0 0 120 20" preserveAspectRatio="none" className="h-7 w-full" aria-hidden>
                  {monthTotals.map((v, i) => { const h = (v / Math.max(1, ...monthTotals)) * 18; return <rect key={i} x={i * 10 + 1} y={20 - h} width="8" height={h} rx="1" fill={month === i ? '#f6c66b' : 'rgba(236,228,214,0.18)'} /> })}
                </svg>
                <div className="grid grid-cols-12 text-center font-mono text-[9.5px] text-dust">
                  {tl.data.months.map((m: string, i: number) => (
                    <button key={m} onClick={() => { setPlaying(false); setMonth(month === i ? null : i) }} className={`py-0.5 hover:text-star ${month === i ? 'text-polaris' : ''}`}>{new Date(m + '-01').toLocaleString('en-IN', { month: 'short' })}</button>
                  ))}
                </div>
              </div>
              <span className="w-28 shrink-0 text-right text-xs"><span className="block font-mono text-[10px] uppercase tracking-wider text-dust">{month == null ? '12 months' : new Date(tl.data.months[month] + '-01').toLocaleString('en-IN', { month: 'long', year: 'numeric' })}</span><span className="num text-polaris">{inr(month == null ? monthTotals.reduce((a, b) => a + b, 0) : monthTotals[month])}</span></span>
            </div>
          )}
        </Card>
        <div className="space-y-4">
          <Card title="Reading the sky">
            <ul className="space-y-2.5 text-sm">
              {Object.entries(TYPE_TONE).map(([k, c]) => <li key={k} className="flex items-center gap-2.5 capitalize"><span className="size-2.5 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}` }} />{k.replace('_', ' ')}</li>)}
              <li className="flex items-center gap-2.5 text-dust"><span className="size-3 rounded-full border border-dashed border-ice/60" />Dim halo: large wallet gap</li>
              <li className="flex items-center gap-2.5 text-dust"><span className="text-polaris">✦</span>Four or more open opportunities</li>
              <li className="flex items-center gap-2.5 text-dust"><span className="h-px w-4 bg-polaris/60" />Region constellation (top 8 by spend)</li>
            </ul>
            <Reasoning how="Each partner sits at its geocoded city (small stable offset so neighbours don't overlap). Star radius grows with the square root of 12-month CNL spend; in 'Bought elsewhere' it grows with estimated leakage (estimated tech spend minus CNL spend)."
              why="The brightest gaps, big halos around faint stars, are where cross-selling pays most." />
          </Card>
          <Card title="Brightest gaps" sub="Faint for CNL, bright elsewhere">
            <ol className="space-y-1.5">
              {[...shown].sort((a, b) => b.leakage - a.leakage).slice(0, 8).map((s, i) => (
                <li key={s.id}>
                  <button onClick={() => nav(`/app/accounts/${s.id}`)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-star/[0.04]">
                    <span className="num w-4 text-xs text-dust">{i + 1}</span><span className="min-w-0 flex-1 truncate">{s.name}</span><span className="num text-xs text-ice">{inr(s.leakage)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </Page>
  )
}
