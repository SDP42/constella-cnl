import { HeartPulse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from 'recharts'
import { Card, DataBadge, Loading, Reasoning, useApi } from './kit'
import { Ring, TONES } from './viz'

const SHORT: Record<string, string> = { payment: 'Payment', credit: 'Credit', margin: 'Margin', warranty: 'Service', rebates: 'Schemes', channel: 'Channel' }
const BAND: Record<string, string> = { strong: TONES.sage, watch: TONES.gold, 'at risk': TONES.danger }

/** Partner health 360: one explainable score from payment, credit, margin, service cover, schemes and channel. */
export function Health360({ accountId }: { accountId: number | string }) {
  const d = useApi<any>(['h360', accountId], `/api/accounts/${accountId}/health360`)
  const x = d.data
  return (
    <Card className="mt-4" title={<span className="flex items-center gap-2"><HeartPulse className="size-4" />Partner health 360</span>}
      sub="One score from six signals the other screens already compute" right={<DataBadge kind="synthetic" source={x?.weights_note} />}>
      {!x ? <Loading rows={4} /> : (
        <div className="grid items-center gap-5 lg:grid-cols-[auto_1.1fr_1fr]">
          <div className="grid place-items-center gap-2">
            <Ring size={132} stroke={12} value={x.score / 100} color={BAND[x.band]}>
              <span className="text-center"><span className="block text-3xl font-semibold tracking-tight">{x.score}</span><span className="block text-[10px] font-medium uppercase tracking-wider text-ink-soft">{x.band}</span></span>
            </Ring>
          </div>
          <div className="h-60">
            <ResponsiveContainer>
              <RadarChart data={Object.entries(x.components).map(([k, c]: [string, any]) => ({ k: SHORT[k] ?? k, v: c.score }))} outerRadius="68%">
                <PolarGrid stroke="rgba(236,228,214,0.10)" />
                <PolarAngleAxis dataKey="k" tick={{ fontSize: 10, fill: '#aba6bc' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar dataKey="v" stroke={TONES.gold} strokeWidth={2} fill={TONES.goldFill} fillOpacity={0.3} isAnimationActive />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div>
            <ul className="space-y-2">
              {Object.entries(x.components).map(([k, c]: [string, any]) => (
                <li key={k} className="text-xs">
                  <div className="flex justify-between"><span className="font-medium">{c.label} <span className="text-ink-soft">×{c.weight}</span></span><span className="num font-semibold">{c.score}</span></div>
                  <div className="mt-0.5 h-1.5 rounded-full bg-ink/5"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${c.score}%`, background: c.score >= 70 ? TONES.sage : c.score >= 45 ? TONES.goldFill : TONES.terracotta }} /></div>
                  <p className="mt-0.5 text-[11px] text-ink-soft">{c.detail}</p>
                </li>
              ))}
            </ul>
          </div>
          {x.actions.length > 0 && (
            <div className="lg:col-span-3">
              <p className="label mb-2">Next best actions</p>
              <div className="flex flex-wrap gap-2">{x.actions.map((a: any) => <Link key={a.text} to={a.route} className="rounded-full bg-ink/[0.04] px-3 py-1.5 text-xs ring-1 ring-ink/5 hover:bg-gold-bright/15">{a.text} →</Link>)}</div>
            </div>
          )}
          <div className="lg:col-span-3"><Reasoning how="Payment = (95 − average payment days) ÷ 75, as in the credit score; credit = headroom on the limit; margin = 1 − MarginLeak gap ÷ expected GP; service cover = 1 − units losing warranty without a plan ÷ serviceable units; scheme momentum = best progress toward a scheme's top slab this quarter; channel = 100 minus 50 per open registration conflict. Overall is the weighted mean with the weights shown."
            why="Six screens' worth of signals about one partner in a glance: who to nurture, who to watch, and the next thing to do." /></div>
        </div>
      )}
    </Card>
  )
}
