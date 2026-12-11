import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Loading, Page, Reasoning, Stat, useApi } from '../kit'

/** A dimming star: brightness tracks the partner's last 12 months, so a fading partner literally fades. */
function Fade({ spark, score }: { spark: number[]; score: number }) {
  const mx = Math.max(1, ...spark)
  return (
    <svg viewBox="0 0 132 36" className="h-9 w-[132px] shrink-0" aria-hidden>
      {spark.map((v, i) => {
        const o = 0.12 + (v / mx) * 0.88
        return <motion.circle key={i} cx={6 + i * 11} cy="18" r={2 + (v / mx) * 4} fill={i >= 9 ? '#ff6b7a' : '#f6c66b'} initial={{ opacity: 0 }} animate={{ opacity: o }} transition={{ delay: i * 0.04 }} />
      })}
      <line x1="104" x2="104" y1="4" y2="32" stroke="#ece4d6" strokeOpacity="0.12" strokeDasharray="2 2" />
      <title>{`Risk ${Math.round(score * 100)}`}</title>
    </svg>
  )
}

export default function Fading() {
  const d = useApi<any>(['fading'], '/api/atlas/fading?limit=40')
  const x = d.data
  return (
    <Page kicker="Partners going quiet before they leave" title="Fading stars" actions={<DataBadge kind="synthetic" />}>
      {!x ? <Loading rows={8} /> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Partners fading" value={String(x.total_flagged)} sub="spend falling or orders spacing out" tone="#ff6b7a" />
            <Stat label="Revenue at stake" value={inr(x.at_stake)} sub="last 90 days vs the 90 before" />
            <Stat label="Already gone dark" value={String(x.gone_dark?.count ?? 0)} sub={`${inr(x.gone_dark?.lost ?? 0)} lost: win-back list, not shown`} tone="#8fb8ff" />
          </div>
          <Card pad={false} title={<span className="px-5">Ranked by how fast they are dimming</span>} sub={<span className="px-5">Each dot is a month; red dots are the last quarter. Brighter means more spend.</span>}>
            <ul className="divide-y divide-star/[0.05]">
              {x.items.map((r: any, i: number) => (
                <motion.li key={r.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 15) * 0.03 }}
                  className="grid items-center gap-x-4 gap-y-2 px-5 py-3 md:grid-cols-[40px_minmax(0,1.3fr)_140px_minmax(0,1.6fr)_110px]">
                  <span className="relative grid size-9 place-items-center">
                    <svg viewBox="0 0 36 36" className="absolute inset-0"><circle cx="18" cy="18" r="15" fill="none" stroke="rgba(236,228,214,0.08)" strokeWidth="3" /><motion.circle cx="18" cy="18" r="15" fill="none" stroke="#ff6b7a" strokeWidth="3" strokeLinecap="round" strokeDasharray={94} initial={{ strokeDashoffset: 94 }} animate={{ strokeDashoffset: 94 * (1 - r.score) }} transform="rotate(-90 18 18)" /></svg>
                    <span className="num text-[10px]">{Math.round(r.score * 100)}</span>
                  </span>
                  <span className="min-w-0"><Link to={`/app/accounts/${r.id}`} className="block truncate font-medium hover:text-polaris">{r.name}</Link><span className="block truncate text-[11px] text-dust">{r.city} · {r.region} · {r.tier}</span></span>
                  <Fade spark={r.spark} score={r.score} />
                  <span className="text-xs text-dust">{r.why.join(' · ')}</span>
                  <span className="text-right"><span className="num block text-alert">{r.drop > 0 ? `−${pct(r.drop, 0)}` : '—'}</span><span className="num text-[11px] text-dust">{inr(r.at_stake)} at stake</span></span>
                </motion.li>
              ))}
            </ul>
          </Card>
          <Card className="mt-4" title="How a star is scored">
            <Reasoning how="Risk = 55% × fall in spend (last 90 days vs the 90 before) + 30% × days since the last order (capped at 120) + 15% if there were fewer conversations in the last 60 days than the 60 before. Partners that bought under ₹50,000 in the earlier window are left out, scores under 35 are not shown, and partners whose spend fell 90% or more are counted as gone dark: they need a win-back, not an early warning."
              why="A partner rarely leaves loudly. Orders thin out and calls stop weeks before the account is lost, which is when a visit still works." />
          </Card>
        </>
      )}
    </Page>
  )
}
