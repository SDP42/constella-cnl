import { useMutation, useQueryClient } from '@tanstack/react-query'
import { TrendingDown } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Empty, Loading, Page, Reasoning, Stat, useApi } from '../kit'

const LABEL: Record<string, string> = {
  discount_above_head_limit: 'Discount above head limit', discount_above_rep_limit: 'Discount above rep limit',
  below_margin_floor: 'Below margin floor', unclaimed_rebate: 'Unclaimed rebate',
}
const TONE: Record<string, string> = {
  discount_above_head_limit: 'bg-red-50 text-red-700', discount_above_rep_limit: 'bg-amber-50 text-amber-800',
  below_margin_floor: 'bg-red-50 text-red-700', unclaimed_rebate: 'bg-sky-50 text-sky-800',
}

export default function Margin() {
  const qc = useQueryClient()
  const role = useAuth((s) => s.user?.role)
  const canReview = role === 'head' || role === 'steward'
  const [reason, setReason] = useState('')
  const [open, setOpen] = useState(true)
  const d = useApi<any>(['margin', reason, open], `/api/margin/exceptions?limit=60${reason ? `&reason=${reason}` : ''}${open ? '&unreviewed=true' : ''}`)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const review = useMutation({
    mutationFn: ({ key, outcome }: { key: string; outcome: string }) => api('/api/margin/exceptions/review', { method: 'POST', json: { key, outcome, note: notes[key] ?? '' } }),
    onSuccess: () => { toast.success('Outcome recorded'); qc.invalidateQueries({ queryKey: ['margin'] }) }, onError: (e: any) => toast.error(e.message),
  })
  if (d.isError) return <Page title="MarginLeak"><Empty>Could not load MarginLeak: {(d.error as Error).message}</Empty></Page>
  if (!d.data) return <Page title="MarginLeak"><Loading rows={8} /></Page>
  const x = d.data
  return (
    <Page kicker={`Expected vs realised gross profit · last ${x.period.days} days`} title="MarginLeak" actions={<DataBadge kind="synthetic" source={x.label} />}>
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Expected gross profit" value={inr(x.totals.expected_gp)} sub="at list price, after freight" />
        <Stat label="Realised gross profit" value={inr(x.totals.realised_gp)} sub={`${pct(x.totals.realised_gp / Math.max(1, x.totals.expected_gp))} of expected`} />
        <Stat label="Gap to explain" value={inr(x.totals.leak)} sub="all accounts and categories in your scope" icon={<TrendingDown className="size-4" />} />
      </div>

      <Card className="mt-4" title="Exceptions requiring investigation" sub="Account × category where realised GP fell short of expected by more than the minimum-gap rule. A gap can have legitimate causes."
        right={<div className="flex flex-wrap gap-1 text-xs">
          <button onClick={() => setOpen(!open)} className={`rounded-full px-3 py-1 ${open ? 'bg-ink text-white' : 'bg-ink/5'}`}>Unreviewed only</button>
          {['', ...Object.keys(LABEL)].map((k) => <button key={k || 'all'} onClick={() => setReason(k)} className={`rounded-full px-3 py-1 ${reason === k ? 'bg-ink text-white' : 'bg-ink/5'}`}>{k ? `${LABEL[k]} (${x.by_reason[k] ?? 0})` : 'All'}</button>)}
        </div>} pad={false}>
        {x.items.length === 0 ? <div className="p-5"><Empty>No exceptions match.</Empty></div> : (
          <ul className="divide-y divide-ink/5 text-sm">{x.items.map((e: any) => (
            <li key={e.key} className="px-5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span><Link to={`/app/accounts/${e.account_id}`} className="font-medium hover:underline">{e.account}</Link> <span className="text-xs text-ink-soft">{e.category.replaceAll('_', ' ')} · {e.region} · {e.invoices} invoice{e.invoices === 1 ? '' : 's'}</span></span>
                <span className="num text-sm">gap <b>{inr(e.leak)}</b> <span className="text-xs text-ink-soft">· list {inr(e.list_value)} → invoiced {inr(e.invoiced)} ({pct(e.avg_discount, 1)} off) · realised GP {pct(e.realised_gp_pct, 1)}</span></span>
              </div>
              <ul className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">{e.reasons.map((r: any) => <li key={r.code} title={r.detail} className={`rounded-full px-2 py-0.5 ${TONE[r.code]}`}>{LABEL[r.code]}: {r.detail}</li>)}</ul>
              {e.review ? <p className="mt-1.5 text-xs text-ink-soft">Reviewed: <b>{e.review.outcome.replace('_', ' ')}</b> by {e.review.by} — {e.review.note}</p> : canReview && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label htmlFor={`n-${e.key}`} className="sr-only">Review note</label>
                  <input id={`n-${e.key}`} value={notes[e.key] ?? ''} onChange={(ev) => setNotes({ ...notes, [e.key]: ev.target.value })} placeholder="What you found (min 5 characters)" className="h-8 min-w-60 flex-1 rounded-xl border border-ink/10 bg-white px-3 text-xs" />
                  <button onClick={() => review.mutate({ key: e.key, outcome: 'explained' })} className="rounded-full bg-ink/5 px-3 py-1 text-xs">Explained</button>
                  <button onClick={() => review.mutate({ key: e.key, outcome: 'action_needed' })} className="rounded-full bg-ink px-3 py-1 text-xs text-white">Action needed</button>
                </div>
              )}
            </li>))}</ul>
        )}
        <div className="px-5 pb-4"><Reasoning how={`Expected GP = list value − standard cost − freight (${pct(x.rules.freight_pct, 1)}). Realised GP = invoiced − standard cost − freight. Standard cost uses each product's list margin. Reasons: invoices more than ${pct(x.rules.rep_auto_max_discount)} below list (rep authority) or ${pct(x.rules.head_max_discount)} (head authority); realised GP under the ${pct(x.rules.margin_floor, 1)} floor; an unclaimed eligible rebate from RebateIQ. Thresholds are business rules.`}
          why="Price concessions that exceed authority, or slip below floor, are invisible in a revenue report. This list is for checking, not blaming: project pricing, approved exceptions and data errors are all valid explanations." /></div>
      </Card>
    </Page>
  )
}
