import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Slider } from '@/components/ui/slider'
import { api } from '@/lib/api'
import { inr, pct } from '@/lib/format'
import { Card, Loading, Page, Reasoning } from '../kit'
import { CHART } from '../theme'

const LABEL: Record<string, string> = {
  cross_sell_rate: 'Cross-sell rate', solution_attach_rate: 'Solution attach rate', arr_per_account: 'Annuity per partner',
  gp_per_account: 'Gross profit per partner', revenue_per_account: 'Revenue per partner',
}

export default function Pilot() {
  const [action, setAction] = useState(65)
  const [uplift, setUplift] = useState(100)
  const sim = useMutation({ mutationFn: () => api('/api/pilot/simulate', { method: 'POST', json: { action_rate: action / 100, uplift_scale: uplift / 100, runs: 300 } }) })
  useEffect(() => { const t = setTimeout(() => sim.mutate(), 250); return () => clearTimeout(t) }, [action, uplift]) // eslint-disable-line react-hooks/exhaustive-deps
  const r = sim.data
  const verdictTone = r?.decision.verdict === 'scale' ? 'bg-gradient-to-br from-good to-[#3fb894] text-void shadow-[0_20px_50px_-20px_#5fddb8]' : r?.decision.verdict === 'extend' ? 'bg-warn text-white' : 'bg-danger text-white'
  return (
    <Page kicker="Prove it works · 6-month pilot" title="Pilot lab">
      <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
        <Card title="Assumptions" sub="Randomised holdout: 20% of partners (stratified by type) get no routed opportunities.">
          <div className="space-y-6">
            <div><div className="mb-2 flex justify-between text-sm"><span>Rep action rate</span><span className="num font-medium">{action}%</span></div><Slider value={[action]} min={10} max={100} onValueChange={(v) => setAction(v[0])} aria-label="Rep action rate" /></div>
            <div><div className="mb-2 flex justify-between text-sm"><span>Uplift strength</span><span className="num font-medium">{uplift}%</span></div><Slider value={[uplift]} min={0} max={200} onValueChange={(v) => setUplift(v[0])} aria-label="Uplift strength" /></div>
            {r && <p className="text-xs text-ink-soft">{r.assumptions.treatment_accounts} treatment vs {r.assumptions.control_accounts} control partners · {r.assumptions.runs} Monte-Carlo runs</p>}
          </div>
          {r && (
            <div data-pitch="pilot-verdict" className={`mt-6 rounded-2xl p-4 ${verdictTone}`}>
              <p className="font-mono text-[11px] uppercase tracking-widest opacity-80">Month-6 decision</p>
              <p className="mt-1 text-2xl font-semibold uppercase">{r.decision.verdict}</p>
              <p className="mt-1 text-sm opacity-90">{r.decision.message}</p>
            </div>
          )}
        </Card>
        <div className="space-y-4">
          {!r ? <Loading rows={4} /> : (
            <>
              <div data-pitch="pilot-kpis" className="grid gap-3 md:grid-cols-5">
                {Object.entries(r.kpis).map(([k, v]: any) => (
                  <div key={k} className="pane p-4">
                    <p className="label">{LABEL[k]}</p>
                    <p className="num mt-2 text-2xl font-semibold text-spec-svc">+{v.uplift_pct}%</p>
                    <p className="num mt-1 text-[11px] text-ink-soft">{k.includes('rate') ? `${pct(v.treatment.mean, 1)} vs ${pct(v.control.mean, 1)}` : `${inr(v.treatment.mean)} vs ${inr(v.control.mean)}`}</p>
                    <p className="num text-[11px] text-ink-soft">90% CI {k.includes('rate') ? `${pct(v.uplift.p5, 1)}…${pct(v.uplift.p95, 1)}` : `${inr(v.uplift.p5)}…${inr(v.uplift.p95)}`}</p>
                  </div>
                ))}
              </div>
              <Card pitch="pilot-chart" title="Cumulative revenue per partner — treatment vs control" sub="Gold band = 90% interval across simulations · shaded gap = revenue attributable to Constella"
                right={<span className="num rounded-full bg-good/15 px-3 py-1 text-sm font-semibold text-good">+{r.kpis.revenue_per_account?.uplift_pct}% by month 6</span>}>
                <div className="h-72">
                  <ResponsiveContainer>
                    <ComposedChart data={r.monthly.map((m: any) => ({ ...m, band: [m.t_lo, m.t_hi], gap: [m.control, m.treatment], month: `M${m.month}` }))}>
                      <defs>
                        <linearGradient id="pgap" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f6c66b" stopOpacity={0.45} /><stop offset="100%" stopColor="#f6c66b" stopOpacity={0.06} /></linearGradient>
                      </defs>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <Area isAnimationActive={false} dataKey="gap" fill="url(#pgap)" stroke="none" name="Uplift" />
                      <XAxis dataKey="month" tick={{ fill: CHART.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={(v) => inr(v, 0)} tick={{ fill: CHART.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
                      <Tooltip formatter={(v: any) => (Array.isArray(v) ? `${inr(v[0])} – ${inr(v[1])}` : inr(v))} />
                      <Area isAnimationActive={false} dataKey="band" fill="#f6c66b" fillOpacity={0.08} stroke="none" />
                      <Line isAnimationActive={false} dataKey="treatment" stroke="#f6c66b" strokeWidth={3} dot={{ r: 3, fill: '#f6c66b' }} name="Treatment (Constella)" />
                      <Line isAnimationActive={false} dataKey="control" stroke="#6f6b86" strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3 }} name="Control (holdout)" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card title="Scale-or-stop gates">
                <Reasoning how="Each open opportunity converts naturally with q = 1 − (1 − p)^(180/120) using the calibrated model probability. In the treatment group a rep acts with the chosen action rate and lifts conversion by a kind-specific uplift (solution 1.3, annuity 1.8). 300 Monte-Carlo runs give the means and 90% intervals; treatment vs control is the attributable uplift."
                  why="'Would have bought anyway' is the classic argument against sales tools. A randomised holdout settles it: only the difference between the two groups is credited to Constella." />
                <ol className="grid gap-2 md:grid-cols-2">
                  {r.decision.gates.map((g: any) => (
                    <li key={g.month} className="rounded-xl bg-white/70 p-3 text-sm">
                      <div className="flex items-center justify-between"><b>Month {g.month} · {g.gate}</b></div>
                      <p className="mt-1">{g.metric}</p>
                      <p className="mt-1 text-xs text-ink-soft">If it fails: {g.if_fail}</p>
                    </li>
                  ))}
                </ol>
              </Card>
            </>
          )}
        </div>
      </div>
    </Page>
  )
}
