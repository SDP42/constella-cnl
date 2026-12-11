import { Lightbulb, Skull } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Loading, Page, Reasoning, useApi } from '../kit'

const KIND: Record<string, { label: string; tone: string }> = {
  detected: { label: 'Spotted', tone: '#8fb8ff' }, assigned: { label: 'Assigned', tone: '#8fb8ff' }, accepted: { label: 'Accepted', tone: '#5fddb8' },
  contacted: { label: 'Contacted', tone: '#5fddb8' }, proposal: { label: 'Proposal', tone: '#5fddb8' }, negotiation: { label: 'Negotiation', tone: '#5fddb8' },
  escalated: { label: 'Escalated', tone: '#ff8a65' }, reassigned: { label: 'Reassigned', tone: '#ff8a65' }, nurture: { label: 'Nurture', tone: '#ff8a65' },
  competitor: { label: 'Competitor', tone: '#ff6b7a' }, unhappy: { label: 'Unhappy', tone: '#ff6b7a' }, silence: { label: 'Silence', tone: '#ff8a65' }, slow: { label: 'Slow step', tone: '#ff8a65' },
  warm: { label: 'Warm note', tone: '#5fddb8' }, talk: { label: 'Conversation', tone: '#aba6bc' }, deal_desk: { label: 'Deal desk', tone: '#f6c66b' }, shared: { label: 'Shared', tone: '#f6c66b' },
  lost: { label: 'Lost', tone: '#ff6b7a' }, holdout: { label: 'Holdout', tone: '#aba6bc' },
}
const k = (x: string) => KIND[x] ?? { label: x, tone: '#aba6bc' }

/** The deal's heartbeat: how likely it looked at every step, flatlining at the loss. */
function Heartbeat({ x, hover, setHover }: { x: any; hover: number | null; setHover: (i: number | null) => void }) {
  const t = x.timeline as any[]
  const W = 900, H = 260, pad = 36
  const maxDay = Math.max(1, t[t.length - 1]?.day ?? 1)
  const X = (i: number) => pad + (i / Math.max(1, t.length - 1)) * (W - pad * 2)
  const Y = (p: number) => H - pad - p * (H - pad * 2) / 0.8
  let path = `M${X(0)},${Y(x.p0)}`
  t.forEach((e, i) => { path += ` L${X(i)},${Y(i ? t[i - 1].p : x.p0)} L${X(i)},${Y(e.p)}` })
  const lastIdx = t.findLastIndex((e) => e.kind !== 'lost')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Likelihood of the deal over time">
      {[0, 0.2, 0.4, 0.6, 0.8].map((g) => <g key={g}><line x1={pad} x2={W - pad} y1={Y(g)} y2={Y(g)} stroke="rgba(236,228,214,0.06)" /><text x={pad - 6} y={Y(g) + 3} textAnchor="end" fontSize="9.5" fill="#8a869e" className="font-mono">{Math.round(g * 100)}%</text></g>)}
      {lastIdx >= 0 && <motion.line x1={X(lastIdx)} x2={W - pad} y1={Y(x.last)} y2={Y(x.without)} stroke="#5fddb8" strokeDasharray="5 5" strokeWidth="1.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 1.6, duration: 0.8 }} />}
      {lastIdx >= 0 && <motion.text x={W - pad} y={Y(x.without) - 8} textAnchor="end" fontSize="10.5" fill="#5fddb8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.2 }}>without the worst moments: {pct(x.without, 0)}</motion.text>}
      <motion.path d={path} fill="none" stroke="#f6c66b" strokeWidth="2.4" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease: 'easeInOut' }} style={{ filter: 'drop-shadow(0 0 6px rgba(246,198,107,0.5))' }} />
      {t.map((e, i) => (
        <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="cursor-pointer">
          <rect x={X(i) - 12} y={pad - 10} width={24} height={H - pad * 2 + 20} fill="transparent" />
          <motion.circle cx={X(i)} cy={Y(e.p)} r={hover === i ? 7 : e.delta < 0 ? 5.5 : 4} fill={k(e.kind).tone} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.1 + (i / t.length) * 1.5 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
          {e.kind === 'lost' && <text x={X(i)} y={Y(0) + 18} textAnchor="middle" fontSize="10" fill="#ff6b7a">lost · day {e.day}</text>}
        </g>
      ))}
      <text x={pad} y={H - 8} fontSize="9.5" fill="#8a869e" className="font-mono">day 0</text>
      <text x={W - pad} y={H - 8} textAnchor="end" fontSize="9.5" fill="#8a869e" className="font-mono">day {maxDay}</text>
    </svg>
  )
}

function Report({ id }: { id: number }) {
  const d = useApi<any>(['autopsy', id], `/api/arena/autopsy/${id}`)
  const [hover, setHover] = useState<number | null>(null)
  const x = d.data
  if (!x) return <Loading rows={8} />
  const h = hover != null ? x.timeline[hover] : null
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.2em] text-alert"><Skull className="size-3.5" />Cause of loss: {x.deal.reason}</p>
            <h2 className="mt-2 font-display text-2xl font-semibold">{x.deal.title}</h2>
            <p className="mt-1 text-sm text-dust"><Link to={`/app/accounts/${x.deal.account_id}`} className="hover:text-polaris">{x.deal.account}</Link> · {inr(x.deal.value)} · lived {x.deal.days} days</p>
          </div>
          <div className="grid grid-cols-3 gap-4 text-center">
            {[['Started at', x.p0], ['Peaked at', x.peak], ['Could have been', x.without]].map(([l, v]: any, i) => (
              <div key={l}><p className="font-mono text-[10px] uppercase tracking-wider text-dust">{l}</p><p className={`num mt-1 text-2xl font-semibold ${i === 2 ? 'text-good' : ''}`}>{pct(v, 0)}</p></div>
            ))}
          </div>
        </div>
        <div className="relative mt-4">
          <Heartbeat x={x} hover={hover} setHover={setHover} />
          <div className="min-h-[44px] rounded-xl border border-star/[0.06] bg-star/[0.02] px-4 py-2.5 text-sm">
            {h ? <span><b style={{ color: k(h.kind).tone }}>{k(h.kind).label}</b> <span className="text-dust">· day {h.day} · {h.actor}</span> — {h.detail} <span className={`num ml-1 ${h.delta < 0 ? 'text-alert' : 'text-good'}`}>{h.delta >= 0 ? '+' : ''}{Math.round(h.delta * 100)} pts</span></span>
              : <span className="text-dust">Hover the line to replay each step. Red dots are where the deal slipped.</span>}
          </div>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        {x.moments.map((m: any, i: number) => (
          <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + i * 0.12 }} className="pane p-5">
            <div className="flex items-center justify-between"><span className="font-mono text-[10.5px] uppercase tracking-wider" style={{ color: k(m.kind).tone }}>Moment {i + 1} · {k(m.kind).label}</span><span className="num text-sm text-alert">{Math.round(m.drop * 100)} pts</span></div>
            <p className="mt-2 text-sm">Day {m.day}: {m.detail}</p>
            <p className="mt-3 text-xs text-dust">{m.lesson}</p>
          </motion.div>
        ))}
        {!x.moments.length && <p className="pane p-5 text-sm text-dust lg:col-span-3">No step went wrong on the record. This deal was lost on the decision itself.</p>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {x.fix && <div className="feature flex gap-3 rounded-[18px] p-5"><Lightbulb className="size-5 shrink-0 text-polaris" /><div><p className="font-semibold">What would have helped</p><p className="mt-1 text-sm text-star/85">{x.fix}</p></div></div>}
        {x.benchmark.won_median_days != null && (
          <div className="pane p-5">
            <p className="font-semibold">Against deals CNL wins</p>
            <p className="mt-1 text-sm text-dust">{x.benchmark.won_count} won {x.deal.kind} deals took a median of <b className="num text-star">{x.benchmark.won_median_days} days</b>. This one lasted <b className="num text-star">{x.deal.days}</b>.</p>
            <div className="mt-3 space-y-1.5">
              {[['Won deals', x.benchmark.won_median_days, '#5fddb8'], ['This deal', x.deal.days, '#ff6b7a']].map(([l, v, c]: any) => (
                <div key={l} className="flex items-center gap-2 text-xs"><span className="w-20 text-dust">{l}</span><motion.span className="h-2 rounded-full" style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${(v / Math.max(x.benchmark.won_median_days, x.deal.days, 1)) * 70}%` }} transition={{ duration: 0.8 }} /><span className="num">{v}d</span></div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function Autopsy() {
  const list = useApi<any[]>(['lost'], '/api/arena/autopsy')
  const [id, setId] = useState<number | null>(null)
  const cur = id ?? list.data?.[0]?.id ?? null
  return (
    <Page kicker="Where every lost deal actually slipped" title="Deal autopsy" actions={<DataBadge kind="synthetic" />}>
      {!list.data ? <Loading rows={8} /> : !list.data.length ? <Card><p className="text-sm text-dust">No lost deals in your scope. Good.</p></Card> : (
        <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
          <Card pad={false} title={<span className="px-5">Lost deals</span>} sub={<span className="px-5">Richest histories first</span>}>
            <ul className="max-h-[calc(100dvh-220px)] divide-y divide-star/[0.05] overflow-y-auto" data-lenis-prevent>
              {list.data.map((d) => (
                <li key={d.id}>
                  <button onClick={() => setId(d.id)} className={`w-full px-5 py-3 text-left transition-colors ${cur === d.id ? 'bg-polaris/[0.08]' : 'hover:bg-star/[0.03]'}`}>
                    <span className={`block truncate text-sm font-medium ${cur === d.id ? 'text-polaris' : ''}`}>{d.account}</span>
                    <span className="block truncate text-xs text-dust">{d.reason} · {d.steps} steps</span>
                    <span className="num text-xs text-star/80">{inr(d.value)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {cur && <Report key={cur} id={cur} />}
        </div>
      )}
      <Card className="mt-4" title="How the autopsy is done">
        <Reasoning how="Starting from the deal's first win probability, every recorded step moves it: accepting, contacting and proposing raise it; escalations, reassignments, competitor mentions, unhappy notes, silences over two weeks and stages much slower than on won deals lower it. 'Could have been' adds back the three worst moments at the point of decision."
          why="Loss reasons in a CRM say what the partner said at the end. The event trail shows where the deal was actually lost, which is usually weeks earlier and usually fixable." />
      </Card>
    </Page>
  )
}
