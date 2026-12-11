import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { inr } from '@/lib/format'
import { Card, Empty, Loading, useApi } from '../kit'

const STATUS: Record<string, string> = { pending_review: 'Under review', conflict: 'Under review (overlap check)', approved: 'Approved', rejected: 'Not approved', withdrawn: 'Withdrawn' }

/** Partner registers a project and follows its status. Overlaps are reviewed by CNL; the other party is never shown. */
export function PartnerProjects() {
  const qc = useQueryClient()
  const regs = useApi<any>(['p-regs'], '/api/channel/registrations')
  const sols = useApi<any[]>(['solutions'], '/api/solutions')
  const [f, setF] = useState({ end_customer: '', city: '', pincode: '', solution_id: 'smart_classroom', est_value: '', expected_close: '', description: '' })
  const submit = useMutation({
    mutationFn: () => api('/api/channel/registrations', { method: 'POST', json: { ...f, pincode: f.pincode || null, est_value: Number(f.est_value) } }),
    onSuccess: (r: any) => { toast.success(r.status === 'conflict' ? 'Registered — CNL will review an overlap with another registration' : 'Registered — CNL will review it'); setF({ ...f, end_customer: '', description: '', est_value: '' }); qc.invalidateQueries({ queryKey: ['p-regs'] }) },
    onError: (e: any) => toast.error(e.message),
  })
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value })
  const input = 'h-9 rounded-xl border border-ink/10 bg-white px-3 text-sm'
  return (
    <Card className="mt-4" title={<span className="flex items-center gap-2"><ClipboardCheck className="size-4" />Register a project</span>} sub="Approved registrations get deal protection; CNL reviews any overlap with other partners">
      <form onSubmit={(e) => { e.preventDefault(); submit.mutate() }} className="grid gap-2 md:grid-cols-3">
        <input aria-label="End customer" required minLength={3} value={f.end_customer} onChange={set('end_customer')} placeholder="End customer" className={input} />
        <input aria-label="City" required value={f.city} onChange={set('city')} placeholder="City" className={input} />
        <input aria-label="Pincode" pattern="\d{6}" value={f.pincode} onChange={set('pincode')} placeholder="Pincode (optional)" className={input} />
        <select aria-label="Solution" value={f.solution_id} onChange={set('solution_id')} className={input}>{(sols.data ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <input aria-label="Estimated value in rupees" required type="number" min={1} value={f.est_value} onChange={set('est_value')} placeholder="Estimated value (₹)" className={input} />
        <input aria-label="Expected close" required type="date" value={f.expected_close} onChange={set('expected_close')} className={input} />
        <input aria-label="Project description" required minLength={5} value={f.description} onChange={set('description')} placeholder="What the customer needs" className={`${input} md:col-span-2`} />
        <button disabled={submit.isPending} className="h-9 rounded-full btn-polaris px-4 text-sm font-medium text-void disabled:opacity-50">Register project</button>
      </form>
      <div className="mt-4">
        {!regs.data ? <Loading rows={2} /> : regs.data.items.length === 0 ? <Empty>No registered projects yet.</Empty> : (
          <ul className="divide-y divide-ink/5 text-sm">{regs.data.items.map((r: any) => (
            <li key={r.id} className="flex items-center justify-between py-2"><span>{r.end_customer} <span className="text-xs text-ink-soft">{r.city} · {inr(r.est_value)}</span></span>
              <span className="text-xs">{STATUS[r.status] ?? r.status}{r.protected_until ? ` · protected to ${r.protected_until}` : ''}</span></li>))}</ul>
        )}
      </div>
    </Card>
  )
}
