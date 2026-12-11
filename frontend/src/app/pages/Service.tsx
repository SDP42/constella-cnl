import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LifeBuoy, ShieldAlert, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { inr, pct } from '@/lib/format'
import { Bar as RBar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CHART } from '../theme'
import { Card, DataBadge, Empty, Loading, Page, Reasoning, Stat, useApi } from '../kit'
import { Ring, TONES } from '../viz'

export default function Service() {
  const qc = useQueryClient()
  const sum = useApi<any>(['svc-sum'], '/api/service/summary')
  const [kind, setKind] = useState<'' | 'amc' | 'replacement'>('')
  const cands = useApi<any>(['svc-cands', kind], `/api/service/candidates?limit=40${kind ? `&kind=${kind}` : ''}`)
  const tickets = useApi<any>(['svc-tickets'], '/api/service/tickets?limit=30')
  const create = useMutation({
    mutationFn: (c: any) => api('/api/service/candidates/opportunity', { method: 'POST', json: { account_id: c.account_id, key: c.key } }),
    onSuccess: (o: any) => { toast.success(`Opportunity routed to ${o.lead_rep?.name ?? 'an owner'}`); qc.invalidateQueries({ queryKey: ['svc-cands'] }) },
    onError: (e: any) => toast.error(e.message),
  })
  const resolve = useMutation({
    mutationFn: (t: any) => api(`/api/service/tickets/${t.id}`, { method: 'PATCH', json: { status: 'resolved', resolution: 'Resolved by service desk' } }),
    onSuccess: () => { toast.success('Ticket resolved'); qc.invalidateQueries({ queryKey: ['svc-tickets'] }); qc.invalidateQueries({ queryKey: ['svc-sum'] }) },
    onError: (e: any) => toast.error(e.message),
  })
  const x = sum.data
  if (sum.isError) return <Page title="ServicePulse"><Empty>Could not load ServicePulse: {(sum.error as Error).message}</Empty></Page>
  if (!x) return <Page title="ServicePulse"><Loading rows={8} /></Page>
  return (
    <Page kicker="After-sales and service revenue" title="ServicePulse" actions={<DataBadge kind="synthetic" source="Installed base from the synthetic demo world" />}>
      <p className="-mt-3 mb-5 rounded-xl bg-sky-50 px-4 py-2 text-xs text-sky-900 ring-1 ring-sky-200">
        The installed base is synthetic. {pct(x.recorded_share)} of warranty dates are recorded; the rest are <b>estimated</b> from the standard warranty term rule and labelled as estimates. Service tickets are only ever recorded, never generated.
      </p>
      <div className="grid gap-3 md:grid-cols-4">
        <Stat label="Units, warranty ending soon" value={x.units_expiring.toLocaleString('en-IN')} sub={`of ${x.units_tracked.toLocaleString('en-IN')} tracked units with a service plan`} icon={<ShieldAlert className="size-4" />} />
        <Stat label="AMC opportunity / yr" value={inr(x.amc_arr)} sub="partners with expiring cover and no plan" icon={<LifeBuoy className="size-4" />} />
        <Stat label="Replacement value" value={inr(x.replacement_value)} sub="hardware past the replacement age" icon={<Wrench className="size-4" />} />
        <Stat label="Open tickets" value={x.open_tickets} sub={`${x.overdue_tickets} past the overdue rule`} />
      </div>

      {x.expiry_by_month && (
        <Card className="mt-4" title="Warranty expiry wave" sub="Units whose warranty ends each month — grey has already lapsed, gold is coming up. Every unit lapsing without a plan is a renewal conversation."
          right={<Ring size={64} stroke={7} value={x.recorded_share} color={TONES.slate} sub="dates recorded (rest estimated)" />}>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={x.expiry_by_month} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} width={44} />
                <Tooltip formatter={(v: any, n: any) => [`${Number(v).toLocaleString('en-IN')} units`, n === 'estimated' ? 'Estimated end date' : 'Recorded end date']} cursor={{ fill: 'rgba(161,98,7,0.06)' }} />
                <RBar dataKey="recorded" stackId="u" fill={TONES.slate} radius={[0, 0, 0, 0]} />
                <RBar dataKey="estimated" stackId="u" radius={[6, 6, 0, 0]}>
                  {x.expiry_by_month.map((m: any) => <Cell key={m.month} fill={m.past ? TONES.stone : TONES.goldFill} />)}
                </RBar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card className="mt-4" title="Service opportunities" sub="Ranked by overdue tickets first, then expected gross profit"
        right={<div className="flex gap-1 text-xs">{(['', 'amc', 'replacement'] as const).map((k) => <button key={k} onClick={() => setKind(k)} className={`rounded-full px-3 py-1 ${kind === k ? 'bg-polaris font-semibold text-void' : 'bg-ink/5'}`}>{k || 'All'}</button>)}</div>} pad={false}>
        {!cands.data ? <div className="p-5"><Loading rows={4} /></div> : cands.data.items.length === 0 ? <div className="p-5"><Empty>No service opportunities in your scope right now.</Empty></div> : (
          <ul className="divide-y divide-ink/5">
            {cands.data.items.map((c: any) => (
              <li key={`${c.account_id}:${c.key}`} className="grid gap-3 px-5 py-3 md:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/app/accounts/${c.account_id}`} className="font-medium hover:underline">{c.account}</Link>
                    <span className="text-xs text-ink-soft">{c.city}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.kind === 'amc' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{c.kind === 'amc' ? c.plan_label : 'Replacement'}</span>
                    {c.warranty_basis === 'estimated' && <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[11px]">estimated warranty</span>}
                    {c.overdue_tickets > 0 && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] text-red-700">{c.overdue_tickets} overdue ticket(s)</span>}
                  </div>
                  <ul className="mt-1 list-disc pl-4 text-xs text-ink-soft">{c.reasons.map((r: string) => <li key={r}>{r}</li>)}</ul>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <span className="num text-lg font-semibold">{inr(c.annual_value)}{c.kind === 'amc' ? <span className="text-xs font-normal">/yr</span> : null}</span>
                  <span className="text-[11px] text-ink-soft">expected GP {inr(c.expected_gp)} · p {pct(c.probability)} (assumed)</span>
                  {c.has_open_opportunity ? <span className="text-xs text-spec-svc">Opportunity open</span> :
                    <button disabled={create.isPending} onClick={() => create.mutate(c)} className="rounded-full btn-polaris px-3 py-1.5 text-xs font-medium text-void disabled:opacity-50">Create opportunity</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="px-5 pb-4"><Reasoning how="AMC: units whose warranty ends within the alert window (either side of today) at a partner with no service-plan purchase in 12 months. Annual value = units × plan price × 12 ÷ plan period. Replacement: units older than the replacement-age rule × list price. Expected GP = value × margin × probability; the probability is a stated assumption because no service model has been trained yet. Creating an opportunity routes it to an owner with an SLA, like any detected one."
          why="Service and renewals are ~1% of CNL's revenue; warranty milestones are the natural moment to attach an AMC." source="Thresholds are business rules (service.*)." /></div>
      </Card>

      <Card className="mt-4" title="Service tickets" sub="Raised by partners or CNL staff against an installed asset" pad={false}>
        {!tickets.data ? <div className="p-5"><Loading rows={3} /></div> : tickets.data.items.length === 0 ? <div className="p-5"><Empty>No tickets recorded yet. Partners raise them from their workspace; nothing here is generated.</Empty></div> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-ink-soft"><th className="px-5 py-2">Partner</th><th>Issue</th><th>Severity</th><th>Opened</th><th>Status</th><th className="px-5" /></tr></thead>
            <tbody>{tickets.data.items.map((t: any) => (
              <tr key={t.id} className="border-t border-ink/5">
                <td className="px-5 py-2">{t.account}</td><td className="max-w-xs truncate" title={t.summary}>{t.summary}</td><td>{t.severity}</td>
                <td className="num text-xs">{String(t.opened_at).slice(0, 10)}</td><td>{t.status.replace('_', ' ')}</td>
                <td className="px-5 text-right">{t.status !== 'resolved' && <button onClick={() => resolve.mutate(t)} className="text-xs text-gold hover:underline">Mark resolved</button>}</td>
              </tr>))}</tbody>
          </table>
        )}
      </Card>
    </Page>
  )
}
