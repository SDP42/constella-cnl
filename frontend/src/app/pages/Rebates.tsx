import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgePercent, BellRing, ReceiptText } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { inr, pct } from '@/lib/format'
import { Bar as RBar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CHART } from '../theme'
import { Card, DataBadge, Empty, Loading, Page, Reasoning, Stat, useApi } from '../kit'
import { SlabMeter, TONES } from '../viz'

const VAL: Record<string, string> = { matches: 'bg-emerald-50 text-emerald-800', over_claim: 'bg-red-50 text-red-700', under_claim: 'bg-amber-50 text-amber-800', not_eligible: 'bg-ink/5 text-ink-soft' }

export default function Rebates() {
  const qc = useQueryClient()
  const role = useAuth((s) => s.user?.role)
  const sch = useApi<any>(['rb-schemes'], '/api/rebates/schemes')
  const [q, setQ] = useState<'current' | 'previous'>('current')
  const acc = useApi<any>(['rb-acc', q], `/api/rebates/accruals?limit=25&quarter=${q}`)
  const missed = useApi<any>(['rb-missed'], '/api/rebates/missed?limit=25')
  const claims = useApi<any>(['rb-claims'], '/api/rebates/claims?limit=30')
  const refresh = () => ['rb-missed', 'rb-claims'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
  const remind = useMutation({
    mutationFn: (m: any) => api('/api/rebates/missed/remind', { method: 'POST', json: { scheme_id: m.scheme_id, account_id: m.account_id, period_start: m.period_start } }),
    onSuccess: (r: any) => toast.success(`Reminder queued to ${r.to}`), onError: (e: any) => toast.error(e.message),
  })
  const decide = useMutation({
    mutationFn: ({ c, d }: { c: any; d: string }) => api(`/api/rebates/claims/${c.id}/${d}`, { method: 'POST', json: d === 'reject' ? { note: 'Does not meet scheme terms' } : {} }),
    onSuccess: () => { toast.success('Claim updated'); refresh() }, onError: (e: any) => toast.error(e.message),
  })
  if (sch.isError) return <Page title="RebateIQ"><Empty>Could not load RebateIQ: {(sch.error as Error).message}</Empty></Page>
  if (!sch.data) return <Page title="RebateIQ"><Loading rows={8} /></Page>
  const head = role === 'head'
  const slabs: Record<string, number[][]> = Object.fromEntries(sch.data.schemes.map((s: any) => [s.id, s.slabs]))
  const roiBy: Record<string, any> = Object.fromEntries(sch.data.roi.map((r: any) => [r.scheme_id, r]))
  return (
    <Page kicker="Schemes, accruals and claims" title="RebateIQ" actions={<DataBadge kind="synthetic" source="Scheme slabs are prototype assumptions, not CNL's brand programmes" />}>
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Accrued this quarter" value={inr(acc.data?.accrued_total ?? 0)} sub={`${sch.data.schemes.length} active schemes · quarter from ${sch.data.current_quarter[0]}`} icon={<BadgePercent className="size-4" />} />
        <Stat label="Eligible but unclaimed" value={inr(missed.data?.unclaimed_total ?? 0)} sub={`${missed.data?.total ?? 0} partner-quarters in closed quarters`} icon={<BellRing className="size-4" />} />
        <Stat label="Claims awaiting decision" value={(claims.data?.items ?? []).filter((c: any) => c.status === 'submitted').length} sub="validated against CNL's own invoices" icon={<ReceiptText className="size-4" />} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {sch.data.schemes.map((s: any) => {
          const r = roiBy[s.id]
          return (
            <div key={s.id} className="relative overflow-hidden rounded-2xl bg-white p-4 ring-1 ring-ink/5">
              <div className="pointer-events-none absolute -right-6 -top-6 size-20 rounded-full bg-gold-bright/15 blur-xl" />
              <p className="label">{s.brand}</p>
              <p className="mt-0.5 line-clamp-1 text-sm font-medium" title={s.name}>{s.name}</p>
              <ol className="mt-3 flex items-end gap-1" aria-label="Slab ladder">
                {s.slabs.map((sl: number[], i: number) => (
                  <li key={sl[0]} className="flex-1" title={`${inr(sl[0])} quarterly turnover → ${pct(sl[1], 1)}`}>
                    <div className="rounded-t-md bg-gradient-to-t from-gold to-gold-bright" style={{ height: 10 + i * 12, opacity: 0.55 + i * 0.15 }} />
                    <p className="num mt-1 text-center text-[10px]">{pct(sl[1], 1)}</p>
                    <p className="num text-center text-[9px] text-ink-soft">{inr(sl[0], 0)}</p>
                  </li>))}
              </ol>
              {r && <p className="mt-2 text-[11px] text-ink-soft"><span className="num font-semibold text-ink">{r.participants}</span> partners on a slab last quarter · cost <span className="num">{inr(r.rebate_cost)}</span></p>}
            </div>
          )
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card title="Missed claims" sub="Partners who reached a slab in a closed quarter and have not claimed" pad={false}>
          {!missed.data ? <div className="p-5"><Loading rows={3} /></div> : missed.data.items.length === 0 ? <div className="p-5"><Empty>Every eligible rebate in the lookback window has been claimed.</Empty></div> : (
            <ul className="divide-y divide-ink/5 text-sm">{missed.data.items.map((m: any) => (
              <li key={`${m.scheme_id}:${m.account_id}:${m.period_start}`} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <span className="min-w-0"><Link to={`/app/accounts/${m.account_id}`} className="font-medium hover:underline">{m.account}</Link>
                  <span className="block text-xs text-ink-soft">{m.scheme} · quarter to {m.period_end} · {inr(m.turnover)} at {pct(m.rate, 1)} · closed {m.days_since_close} d ago</span></span>
                <span className="flex shrink-0 items-center gap-2"><span className="num font-semibold">{inr(m.accrued)}</span>
                  <button onClick={() => remind.mutate(m)} className="rounded-full btn-polaris px-3 py-1 text-xs text-void">Remind</button></span>
              </li>))}</ul>
          )}
        </Card>
        <Card title="Claims" sub="Validation compares the claim with the accrual recomputed from transactions; a person decides" pad={false}>
          {!claims.data ? <div className="p-5"><Loading rows={3} /></div> : claims.data.items.length === 0 ? <div className="p-5"><Empty>No claims submitted yet.</Empty></div> : (
            <ul className="divide-y divide-ink/5 text-sm">{claims.data.items.map((c: any) => (
              <li key={c.id} className="grid gap-1 px-5 py-2.5 md:grid-cols-[1fr_auto]">
                <span><b>{c.account}</b> <span className="text-xs text-ink-soft">#{c.id} · {c.scheme_id} · Q from {c.period_start}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs"><span className={`rounded-full px-2 py-0.5 ${VAL[c.validation]}`}>{c.validation.replace('_', ' ')}</span>claimed {inr(c.amount_claimed)} · validated {inr(c.amount_validated)}{c.approved_amount != null ? ` · approved ${inr(c.approved_amount)}` : ''}</span></span>
                <span className="flex items-center gap-2 text-xs"><span className="capitalize">{c.status}</span>
                  {head && c.status === 'submitted' && <><button onClick={() => decide.mutate({ c, d: 'approve' })} className="text-spec-svc hover:underline">Approve</button><button onClick={() => decide.mutate({ c, d: 'reject' })} className="text-danger hover:underline">Reject</button></>}
                  {head && c.status === 'approved' && <button onClick={() => decide.mutate({ c, d: 'pay' })} className="text-gold hover:underline">Mark paid</button>}</span>
              </li>))}</ul>
          )}
        </Card>
      </div>

      <Card className="mt-4" title="Accruals" sub="Turnover with the brand in the quarter, slab reached and the gap to the next slab"
        right={<div className="flex gap-1 text-xs">{(['current', 'previous'] as const).map((k) => <button key={k} onClick={() => setQ(k)} className={`rounded-full px-3 py-1 ${q === k ? 'bg-polaris font-semibold text-void' : 'bg-ink/5'}`}>{k === 'current' ? 'Running quarter' : 'Last closed'}</button>)}</div>} pad={false}>
        {!acc.data ? <div className="p-5"><Loading rows={4} /></div> : acc.data.items.length === 0 ? <div className="p-5"><Empty>No scheme turnover in this quarter.</Empty></div> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-ink-soft"><th className="px-5 py-2">Partner</th><th>Scheme</th><th className="text-right">Turnover</th><th className="text-right">Rate</th><th className="text-right">Accrued</th><th className="px-5 text-right">To next slab</th></tr></thead>
            <tbody>{acc.data.items.map((a: any) => (
              <tr key={`${a.scheme_id}:${a.account_id}`} className="border-t border-ink/5"><td className="px-5 py-2">{a.account}</td><td className="text-xs">{a.scheme}</td>
                <td className="num text-right">{inr(a.turnover)}</td><td className="num text-right">{pct(a.rate, 1)}</td><td className="num text-right">{inr(a.accrued)}</td>
                <td className="px-5 py-2"><div className="flex items-center justify-end gap-3"><SlabMeter compact turnover={a.turnover} slabs={slabs[a.scheme_id] ?? []} /><span className="num w-36 text-right text-xs">{a.gap_to_next ? `${inr(a.gap_to_next)} → +${inr(a.gain_at_next)}` : 'Top slab'}</span></div></td></tr>))}</tbody>
          </table></div>
        )}
      </Card>

      <Card className="mt-4" title="Scheme ROI (last closed quarter)" sub="Participants' brand gross profit change vs the quarter before, against rebate cost" pad={false}>
        {sch.data.roi.length > 0 && (
          <div className="h-56 px-3 pt-3">
            <ResponsiveContainer>
              <BarChart data={sch.data.roi.map((r: any) => ({ name: r.brand, cost: r.rebate_cost, gp: r.gp_change }))} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} />
                <YAxis tickFormatter={(v) => inr(v, 0)} tick={{ fontSize: 10, fill: CHART.axis }} tickLine={false} axisLine={false} width={56} />
                <Tooltip formatter={(v: any) => inr(v)} cursor={{ fill: 'rgba(161,98,7,0.06)' }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <RBar dataKey="cost" name="Rebate cost" fill={TONES.terracotta} radius={[6, 6, 0, 0]} />
                <RBar dataKey="gp" name="GP change vs prior quarter" fill={TONES.sage} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        {sch.data.roi.length === 0 ? <div className="p-5"><Empty>No closed quarter with scheme turnover yet.</Empty></div> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-ink-soft"><th className="px-5 py-2">Scheme</th><th className="text-right">Participants</th><th className="text-right">Rebate cost</th><th className="text-right">GP change</th><th className="text-right">ROI</th><th className="px-5 text-right">Margin impact</th></tr></thead>
            <tbody>{sch.data.roi.map((r: any) => (
              <tr key={r.scheme_id} className="border-t border-ink/5"><td className="px-5 py-2">{r.scheme}</td><td className="num text-right">{r.participants}</td><td className="num text-right">{inr(r.rebate_cost)}</td>
                <td className={`num text-right ${r.gp_change < 0 ? 'text-danger' : ''}`}>{inr(r.gp_change)}</td><td className="num text-right">{r.roi == null ? '—' : `${r.roi}×`}</td><td className="num px-5 text-right">{r.margin_impact_pts} pts</td></tr>))}</tbody>
          </table>
        )}
        <div className="px-5 pb-4"><Reasoning how="Accrued rebate = quarter's brand turnover × rate of the highest slab reached (the rate applies to the whole turnover). Claims open only after the quarter closes; at submission the turnover is recomputed from CNL's invoices and the claim is marked matches / over-claim / under-claim within the tolerance rule. A second claim for the same scheme and quarter is refused. ROI compares participants' gross profit with the previous quarter; it is before/after, not causal, so seasonality is not removed."
          why="Unclaimed rebates sour partner relationships; over-claims leak margin. Both are visible here before payout." /></div>
      </Card>
    </Page>
  )
}
