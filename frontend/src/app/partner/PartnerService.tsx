import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LifeBuoy } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { Card, Empty, Loading, useApi } from '../kit'

/** Partner's own installed base with warranty status, and a form to raise a service ticket. */
export function PartnerService({ accountId }: { accountId: number }) {
  const qc = useQueryClient()
  const assets = useApi<any[]>(['p-assets', accountId], `/api/service/assets?account_id=${accountId}`)
  const tickets = useApi<any>(['p-tickets'], '/api/service/tickets?limit=10')
  const [assetId, setAssetId] = useState<number | ''>('')
  const [summary, setSummary] = useState('')
  const raise = useMutation({
    mutationFn: () => api('/api/service/tickets', { method: 'POST', json: { asset_id: assetId, category: 'fault', severity: 'medium', summary } }),
    onSuccess: () => { toast.success('Ticket raised — CNL service will respond'); setSummary(''); qc.invalidateQueries({ queryKey: ['p-tickets'] }) },
    onError: (e: any) => toast.error(e.message),
  })
  const list = (assets.data ?? []).slice(0, 8)
  return (
    <Card className="mt-4" title={<span className="flex items-center gap-2"><LifeBuoy className="size-4" />Your equipment and service</span>}
      sub="Warranty dates marked 'est.' are estimated from the standard term because no warranty date is recorded">
      {!assets.data ? <Loading rows={3} /> : list.length === 0 ? <Empty>No installed equipment with a service plan on record.</Empty> : (
        <ul className="divide-y divide-ink/5 text-sm">
          {list.map((a) => (
            <li key={a.id} className="flex items-center justify-between py-2">
              <span>{a.qty} × {a.category.replace(/_/g, ' ')} <span className="text-xs text-ink-soft">installed {a.installed_on}</span></span>
              <span className={`text-xs ${a.in_warranty ? 'text-spec-svc' : 'text-warn'}`}>{a.in_warranty ? 'In warranty' : 'Out of warranty'} until {a.warranty_end}{a.warranty_basis === 'estimated' ? ' (est.)' : ''}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(e) => { e.preventDefault(); raise.mutate() }} className="mt-4 grid gap-2 md:grid-cols-[200px_1fr_auto]">
        <label htmlFor="t-asset" className="sr-only">Equipment</label>
        <select id="t-asset" required value={assetId} onChange={(e) => setAssetId(Number(e.target.value) || '')} className="h-9 rounded-xl border border-ink/10 bg-white px-2 text-sm">
          <option value="">Choose equipment…</option>
          {(assets.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.qty} × {a.category.replace(/_/g, ' ')} ({a.installed_on})</option>)}
        </select>
        <label htmlFor="t-sum" className="sr-only">Describe the issue</label>
        <input id="t-sum" required minLength={5} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Describe the issue" className="h-9 rounded-xl border border-ink/10 bg-white px-3 text-sm" />
        <button disabled={raise.isPending} className="h-9 rounded-full btn-polaris px-4 text-sm font-medium text-void disabled:opacity-50">Raise ticket</button>
      </form>
      {tickets.data?.items?.length > 0 && (
        <p className="mt-3 text-xs text-ink-soft">Your tickets: {tickets.data.items.map((t: any) => `#${t.id} ${t.status.replace('_', ' ')}`).join(' · ')}</p>
      )}
    </Card>
  )
}
