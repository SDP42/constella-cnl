import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BadgePercent } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { inr, pct } from '@/lib/format'
import { Card, Empty, Loading, useApi } from '../kit'
import { SlabMeter } from '../viz'

/** Partner's own scheme progress, unclaimed rebates (one-click claim) and claim status. */
export function PartnerRebates() {
  const qc = useQueryClient()
  const d = useApi<any>(['p-rebates'], '/api/rebates/mine')
  const claim = useMutation({
    mutationFn: (m: any) => api('/api/rebates/claims', { method: 'POST', json: { scheme_id: m.scheme_id, period_start: m.period_start, amount: m.accrued } }),
    onSuccess: () => { toast.success('Claim submitted — CNL will validate and approve'); qc.invalidateQueries({ queryKey: ['p-rebates'] }) },
    onError: (e: any) => toast.error(e.message),
  })
  const x = d.data
  return (
    <Card className="mt-4" title={<span className="flex items-center gap-2"><BadgePercent className="size-4" />Your rebates</span>} sub="Brand scheme progress and rebates you can claim">
      {!x ? <Loading rows={3} /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="label mb-2">Unclaimed (closed quarters)</p>
            {x.unclaimed.length === 0 ? <Empty>Nothing to claim right now.</Empty> : x.unclaimed.map((m: any) => (
              <div key={`${m.scheme_id}:${m.period_start}`} className="mb-2 flex items-center justify-between rounded-xl bg-ink/[0.03] p-3 text-sm">
                <span>{m.scheme}<span className="block text-xs text-ink-soft">quarter to {m.period_end} · {inr(m.turnover)} at {pct(m.rate, 1)}</span></span>
                <button disabled={claim.isPending} onClick={() => claim.mutate(m)} className="rounded-full btn-polaris px-3 py-1.5 text-xs text-void disabled:opacity-50">Claim {inr(m.accrued)}</button>
              </div>))}
            {x.claims.length > 0 && <p className="mt-2 text-xs text-ink-soft">Your claims: {x.claims.map((c: any) => `#${c.id} ${c.status}`).join(' · ')}</p>}
          </div>
          <div>
            <p className="label mb-2">This quarter so far</p>
            {x.running.length === 0 ? <Empty>No active schemes.</Empty> : x.running.map((a: any) => (
              <div key={a.scheme_id} className="mb-3 text-sm">
                <div className="flex items-baseline justify-between gap-2"><b>{a.brand}</b><span className="num text-xs">{inr(a.turnover)} · {pct(a.rate, 1)}</span></div>
                <div className="mt-1.5"><SlabMeter turnover={a.turnover} slabs={x.slabs?.[a.scheme_id] ?? []} /></div>
                <p className="text-xs text-ink-soft">{a.gap_to_next ? `${inr(a.gap_to_next)} more unlocks ${pct(a.next_rate, 1)} (≈ ${inr(a.gain_at_next)})` : 'Top slab reached'}</p>
              </div>))}
          </div>
        </div>
      )}
    </Card>
  )
}
