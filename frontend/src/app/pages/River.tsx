import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Loading, Page, Reasoning, Stat, useApi } from '../kit'
import { EASE } from '../motion'

const DIV: Record<string, string> = { EB: '#7c9bff', HON: '#f6c66b', FMSG: '#ff8a65', FMCT: '#c39bff', SVC: '#5fddb8' }
const TYPE: Record<string, string> = { enterprise: '#8fb8ff', system_integrator: '#c39bff', reseller: '#ff8a65', retailer: '#f6c66b', smb: '#5fddb8' }
const REG: Record<string, string> = { North: '#8fb8ff', South: '#5fddb8', East: '#ff8a65', West: '#f6c66b' }
type Node = { id: string; col: number; label: string; v: number; y: number; h: number; c: string }
type Link = { a: string; b: string; v: number; sy: number; ty: number; w: number; c: string }

/** A hand-built three-column sankey: no layout library, so the bundle stays small. */
function layout(flows: any[], key: 'amount' | 'margin', H: number) {
  const cols: Record<string, number>[] = [{}, {}, {}]
  const ab: Record<string, number> = {}, bc: Record<string, number> = {}
  for (const f of flows) {
    const v = f[key]; const d = `d:${f.division}`, t = `t:${f.type}`, r = `r:${f.region}`
    cols[0][d] = (cols[0][d] ?? 0) + v; cols[1][t] = (cols[1][t] ?? 0) + v; cols[2][r] = (cols[2][r] ?? 0) + v
    ab[`${d}|${t}`] = (ab[`${d}|${t}`] ?? 0) + v; bc[`${t}|${r}`] = (bc[`${t}|${r}`] ?? 0) + v
  }
  const total = Object.values(cols[0]).reduce((a, b) => a + b, 0) || 1
  const gap = 14
  const nodes: Record<string, Node> = {}
  cols.forEach((col, ci) => {
    const ids = Object.keys(col).sort((a, b) => col[b] - col[a])
    const usable = H - gap * (ids.length - 1)
    let y = 0
    for (const id of ids) {
      const h = Math.max(4, (col[id] / total) * usable)
      const raw = id.slice(2)
      nodes[id] = { id, col: ci, label: raw.replace('_', ' '), v: col[id], y, h, c: ci === 0 ? DIV[raw] : ci === 1 ? TYPE[raw] ?? '#aba6bc' : REG[raw] ?? '#aba6bc' }
      y += h + gap
    }
  })
  const out: Record<string, number> = {}, inn: Record<string, number> = {}
  const mk = (m: Record<string, number>) => Object.entries(m).sort((x, y) => nodes[x[0].split('|')[1]].y - nodes[y[0].split('|')[1]].y || nodes[x[0].split('|')[0]].y - nodes[y[0].split('|')[0]].y).map(([k, v]) => {
    const [a, b] = k.split('|'); const na = nodes[a], nb = nodes[b]
    const w = (v / na.v) * na.h
    const sy = na.y + (out[a] ?? 0) + w / 2; out[a] = (out[a] ?? 0) + w
    const wb = (v / nb.v) * nb.h
    const ty = nb.y + (inn[b] ?? 0) + wb / 2; inn[b] = (inn[b] ?? 0) + wb
    return { a, b, v, sy, ty, w: Math.min(w, wb), c: na.c } as Link
  })
  return { nodes: Object.values(nodes), links: [...mk(ab), ...mk(bc)], total }
}

export default function River() {
  const d = useApi<any>(['river'], '/api/atlas/river')
  const reduce = useReducedMotion()
  const [key, setKey] = useState<'amount' | 'margin'>('amount')
  const [hover, setHover] = useState<string | null>(null)
  const W = 1000, H = 500, X = [200, 510, 820], NW = 16
  const L = useMemo(() => (d.data ? layout(d.data.flows, key, H) : null), [d.data, key])
  const near = (l: Link) => !hover || l.a === hover || l.b === hover
  const flows: any[] = d.data?.flows ?? []
  const amt = flows.reduce((a, f) => a + f.amount, 0), mar = flows.reduce((a, f) => a + f.margin, 0)
  const byDiv = (k: string) => flows.filter((f) => f.division === k).reduce((a, f) => a + f.amount, 0)
  const topDiv = Object.keys(DIV).sort((a, b) => byDiv(b) - byDiv(a))[0]
  return (
    <Page kicker="Where the money actually goes" title="Revenue river"
      actions={<>
        <div className="flex rounded-full border border-star/10 p-1 text-xs" role="group" aria-label="Measure">
          {(['amount', 'margin'] as const).map((k) => <button key={k} onClick={() => setKey(k)} className={`rounded-full px-3 py-1.5 font-medium ${key === k ? 'bg-polaris text-void' : 'text-dust hover:text-star'}`}>{k === 'amount' ? 'Revenue' : 'Gross margin'}</button>)}
        </div>
        <DataBadge kind="synthetic" />
      </>}>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Revenue, 12 months" value={inr(amt)} />
        <Stat label="Gross margin" value={inr(mar)} sub={pct(mar / Math.max(1, amt), 1)} tone="#5fddb8" />
        <Stat label="Widest stream" value={topDiv ?? '—'} sub={topDiv ? inr(byDiv(topDiv)) : ''} tone={DIV[topDiv] ?? '#f6c66b'} />
        <Stat label="Streams" value={String(flows.length)} sub="division × type × region" tone="#c39bff" />
      </div>
      <Card pad={false} title={<span className="px-5">Division → partner type → region</span>} sub={<span className="px-5">Band width is {key === 'amount' ? 'revenue' : 'gross margin'}. Hover a node to follow its money.</span>}>
        <div className="px-3 pb-4 md:px-6">
          {!L ? <Loading rows={8} /> : (
            <svg viewBox={`-10 -20 ${W + 20} ${H + 40}`} className="h-auto w-full" role="img" aria-label="Sankey of revenue from divisions through partner types to regions">
              <defs>{L.links.map((l, i) => (
                <linearGradient key={i} id={`rg${i}`} x1="0" x2="1"><stop offset="0" stopColor={l.c} /><stop offset="1" stopColor={L.nodes.find((n) => n.id === l.b)!.c} /></linearGradient>
              ))}</defs>
              {L.links.map((l, i) => {
                const na = L.nodes.find((n) => n.id === l.a)!, x0 = X[na.col] + NW, x1 = X[na.col + 1]
                const path = `M${x0},${l.sy} C${(x0 + x1) / 2},${l.sy} ${(x0 + x1) / 2},${l.ty} ${x1},${l.ty}`
                return (
                  <g key={i}>
                    <motion.path d={path} fill="none" stroke={`url(#rg${i})`} strokeWidth={Math.max(1, l.w)} strokeOpacity={near(l) ? (hover ? 0.7 : 0.38) : 0.06}
                      initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, delay: na.col * 0.6 + (i % 12) * 0.03, ease: EASE }}>
                      <title>{`${na.label} → ${L.nodes.find((n) => n.id === l.b)!.label}: ${inr(l.v)}`}</title>
                    </motion.path>
                    {!reduce && near(l) && l.w > 6 && <circle r={Math.min(3, l.w / 6)} fill="#fff7e0" opacity="0.8" style={{ offsetPath: `path("${path}")`, animation: `flow ${3 + (i % 4) * 0.6}s linear ${(i % 7) * 0.4}s infinite` } as any} />}
                  </g>
                )
              })}
              {L.nodes.map((n) => (
                <g key={n.id} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} className="cursor-pointer">
                  <motion.rect x={X[n.col]} y={n.y} width={NW} height={n.h} rx="4" fill={n.c} initial={reduce ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} style={{ transformOrigin: `0 ${n.y}px` }} transition={{ duration: 0.6, delay: n.col * 0.5 }} />
                  <rect x={X[n.col]} y={n.y} width={NW} height={n.h} rx="4" fill={n.c} opacity={hover === n.id ? 0.4 : 0} filter="blur(6px)" />
                  <text x={n.col === 0 ? X[n.col] - 10 : X[n.col] + NW + 10} y={n.y + n.h / 2 - 2} textAnchor={n.col === 0 ? 'end' : 'start'} fontSize="13" fontWeight="600" fill="#ece4d6" className="capitalize">{n.col === 0 ? (d.data.divisions?.[n.label] ?? n.label) : n.label}</text>
                  <text x={n.col === 0 ? X[n.col] - 10 : X[n.col] + NW + 10} y={n.y + n.h / 2 + 13} textAnchor={n.col === 0 ? 'end' : 'start'} fontSize="10.5" className="font-mono" fill="#8a869e">{inr(n.v)} · {pct(n.v / L.total, 0)}</text>
                </g>
              ))}
              {['DIVISION', 'PARTNER TYPE', 'REGION'].map((t, i) => <text key={t} x={X[i] + NW / 2} y={-6} textAnchor="middle" fontSize="10" className="font-mono" fill="#6f6b86" letterSpacing="2">{t}</text>)}
            </svg>
          )}
        </div>
      </Card>
      {d.data && (
        <div className="mt-4 grid gap-3 md:grid-cols-5">
          {Object.keys(DIV).map((k) => {
            const p = d.data.pulse?.[k] ?? {}
            const ms = Object.keys(p).sort(), vs = ms.map((m) => p[m]), mx = Math.max(1, ...vs)
            const pts = vs.map((v, i) => `${(i / Math.max(1, vs.length - 1)) * 100},${30 - (v / mx) * 26}`).join(' ')
            const trend = vs.length > 3 ? (vs.slice(-3).reduce((a, b) => a + b, 0) / Math.max(1, vs.slice(0, 3).reduce((a, b) => a + b, 0))) - 1 : 0
            return (
              <div key={k} className="pane p-4">
                <p className="flex items-center gap-2 text-sm font-semibold"><span className="size-2 rounded-full" style={{ background: DIV[k], boxShadow: `0 0 8px ${DIV[k]}` }} />{d.data.divisions?.[k] ?? k}</p>
                <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="mt-2 h-10 w-full"><motion.polyline points={pts} fill="none" stroke={DIV[k]} strokeWidth="1.6" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2 }} /></svg>
                <p className="mt-1 flex justify-between text-xs"><span className="num text-dust">{inr(byDiv(k))}</span><span className={`num ${trend >= 0 ? 'text-good' : 'text-alert'}`}>{trend >= 0 ? '▲' : '▼'} {pct(Math.abs(trend), 0)}</span></p>
              </div>
            )
          })}
        </div>
      )}
      <Card className="mt-4" title="Reading the river">
        <Reasoning how="Twelve months of invoice lines grouped by division, the partner's type and its region. Band widths are proportional within each column; the sparkline under each division is monthly revenue, and the arrow compares the last three months with the first three."
          why="A thin band from a big division into a partner type means a cross-sell gap: the partners exist, the division just isn't reaching them." />
      </Card>
    </Page>
  )
}
