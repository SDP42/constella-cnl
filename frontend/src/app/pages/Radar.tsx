import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, DataBadge, Loading, Page, Reasoning, useApi } from '../kit'

const TONES = ['#ff6b7a', '#ff8a65', '#f6c66b', '#c39bff', '#8fb8ff', '#5fddb8', '#aba6bc']

/** A sweeping radar: each competitor is a blip, its distance from the edge is how often partners mention it. */
function Scope({ total, pick, onPick }: { total: [string, number][]; pick: string | null; onPick: (c: string) => void }) {
  const reduce = useReducedMotion()
  const S = 360, c = S / 2, R = 160
  const mx = Math.max(1, ...total.map((t) => t[1]))
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="mx-auto h-auto w-full max-w-[380px]" role="img" aria-label="Competitor radar">
      <defs>
        <radialGradient id="rbg"><stop offset="0" stopColor="#14193d" /><stop offset="1" stopColor="#070918" /></radialGradient>
        <linearGradient id="sweep" x1="0" x2="1"><stop offset="0" stopColor="#5fddb8" stopOpacity="0" /><stop offset="1" stopColor="#5fddb8" stopOpacity="0.45" /></linearGradient>
      </defs>
      <circle cx={c} cy={c} r={R} fill="url(#rbg)" stroke="#5fddb8" strokeOpacity="0.25" />
      {[0.25, 0.5, 0.75].map((f) => <circle key={f} cx={c} cy={c} r={R * f} fill="none" stroke="#5fddb8" strokeOpacity="0.1" />)}
      <line x1={c - R} x2={c + R} y1={c} y2={c} stroke="#5fddb8" strokeOpacity="0.08" /><line y1={c - R} y2={c + R} x1={c} x2={c} stroke="#5fddb8" strokeOpacity="0.08" />
      {!reduce && (
        <motion.g style={{ transformOrigin: `${c}px ${c}px` }} animate={{ rotate: 360 }} transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}>
          <path d={`M${c},${c} L${c + R},${c} A${R},${R} 0 0 0 ${c + Math.cos(-0.6) * R},${c + Math.sin(-0.6) * R} Z`} fill="url(#sweep)" />
        </motion.g>
      )}
      {total.map(([name, n], i) => {
        const a = (i / total.length) * Math.PI * 2 - Math.PI / 2
        const r = R * (1 - (n / mx) * 0.8)
        const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r
        const tone = TONES[i % TONES.length]
        const on = !pick || pick === name
        return (
          <g key={name} onClick={() => onPick(name)} className="cursor-pointer" opacity={on ? 1 : 0.35}>
            {!reduce && <motion.circle cx={x} cy={y} fill="none" stroke={tone} initial={{ r: 4, opacity: 0.8 }} animate={{ r: [4, 18], opacity: [0.8, 0] }} transition={{ duration: 2, repeat: Infinity, delay: i * 0.5 }} />}
            <circle cx={x} cy={y} r={4 + (n / mx) * 7} fill={tone} style={{ filter: `drop-shadow(0 0 8px ${tone})` }} />
            <text x={x} y={y - 12 - (n / mx) * 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#ece4d6">{name}</text>
            <text x={x} y={y + 20 + (n / mx) * 6} textAnchor="middle" fontSize="9.5" className="font-mono" fill="#8a869e">{n}</text>
          </g>
        )
      })}
    </svg>
  )
}

export default function Radar() {
  const d = useApi<any>(['radar'], '/api/atlas/competitors')
  const [pick, setPick] = useState<string | null>(null)
  const x = d.data
  const total: [string, number][] = x ? Object.entries(x.total) as any : []
  const cell = x ? Math.max(1, ...Object.values<any>(x.grid).flatMap((g) => Object.values<number>(g))) : 1
  const months: string[] = x ? [...new Set(Object.values<any>(x.monthly).flatMap((m) => Object.keys(m)))].sort().slice(-12) : []
  return (
    <Page kicker="Who else your partners are talking to" title="Competitor radar" actions={<DataBadge kind="synthetic" />}>
      {!x ? <Loading rows={8} /> : (
        <>
          <div className="grid gap-4 xl:grid-cols-[400px_1fr]">
            <Card title="On the scope" sub="Closer to the centre = mentioned more often in the last 12 months. Click a blip.">
              <Scope total={total} pick={pick} onPick={(c) => setPick(pick === c ? null : c)} />
            </Card>
            <Card title="Heat by region" sub="Mentions in WhatsApp, call and visit notes">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[11px] uppercase tracking-wider text-dust"><th>Competitor</th>{x.regions.map((r: string) => <th key={r} className="text-center">{r}</th>)}<th>Mostly on</th></tr></thead>
                  <tbody>
                    {total.map(([name], i) => (
                      <tr key={name} onClick={() => setPick(pick === name ? null : name)} className={`cursor-pointer transition-opacity ${pick && pick !== name ? 'opacity-35' : ''}`}>
                        <td className="py-1.5 font-medium"><span className="mr-2 inline-block size-2 rounded-full" style={{ background: TONES[i % TONES.length] }} />{name}</td>
                        {x.regions.map((r: string) => {
                          const n = x.grid[name]?.[r] ?? 0
                          return (
                            <td key={r} className="p-1">
                              <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 }}
                                className="num grid h-10 place-items-center rounded-lg text-xs font-semibold" style={{ background: `rgba(255,107,122,${0.06 + (n / cell) * 0.6})`, color: n / cell > 0.5 ? '#05061a' : '#ece4d6' }}>{n}</motion.div>
                            </td>
                          )
                        })}
                        <td className="text-xs text-dust">{(x.categories[name] ?? []).filter((c: any) => c[0] !== 'Unspecified').slice(0, 2).map((c: any) => c[0]).join(', ') || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <Card title="Mentions over time" sub={pick ?? 'All competitors, stacked by month'}>
              <div className="flex h-40 items-end gap-1.5">
                {months.map((m, mi) => {
                  const parts = total.map(([n], i) => ({ n, v: x.monthly[n]?.[m] ?? 0, c: TONES[i % TONES.length] })).filter((p) => !pick || p.n === pick)
                  const sum = parts.reduce((a, p) => a + p.v, 0)
                  const mx = Math.max(1, ...months.map((mm) => total.filter(([n]) => !pick || n === pick).reduce((a, [n]) => a + (x.monthly[n]?.[mm] ?? 0), 0)))
                  return (
                    <div key={m} className="flex flex-1 flex-col items-center gap-1" title={`${m}: ${sum}`}>
                      <motion.div className="flex w-full flex-col-reverse overflow-hidden rounded-md" initial={{ height: 0 }} animate={{ height: `${(sum / mx) * 128}px` }} transition={{ delay: mi * 0.03, duration: 0.6 }}>
                        {parts.map((p) => <span key={p.n} style={{ height: `${(p.v / Math.max(1, sum)) * 100}%`, background: p.c }} />)}
                      </motion.div>
                      <span className="font-mono text-[9px] text-dust">{new Date(m + '-01').toLocaleString('en-IN', { month: 'short' })}</span>
                    </div>
                  )
                })}
              </div>
            </Card>
            <Card title="Latest from the field" sub="What partners actually said">
              <ul className="space-y-2">
                {x.recent.filter((r: any) => !pick || r.competitor === pick).slice(0, 6).map((r: any, i: number) => (
                  <li key={i} className="rounded-xl border border-star/[0.06] p-3 text-xs">
                    <div className="flex justify-between gap-2"><Link to={`/app/accounts/${r.account_id}`} className="font-medium text-star hover:text-polaris">{r.account}</Link><span className="text-dust">{r.region} · {r.channel} · {new Date(r.ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></div>
                    <p className="mt-1 text-dust">“{r.note}”</p>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <Card className="mt-4" title="Where this comes from">
            <Reasoning how="Every conversation note from the last 12 months (WhatsApp, calls, visits, email) is scanned for competing distributors' names, and for the product mentioned next to them. Notes captured through Connect and Whisper capture land in the same table, so the radar updates as reps work."
              why="Price pressure shows up in conversations long before it shows up as a lost deal. This tells the head where to defend, and on which product." />
          </Card>
        </>
      )}
    </Page>
  )
}
