import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck, Swords } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Empty, Loading, Page, Reasoning, Stat, useApi } from '../kit'

const RES: [string, string][] = [['award_new', 'Award newer'], ['award_existing', 'Award earlier'], ['allow_both', 'Allow both'], ['reject_both', 'Reject both']]

function Side({ e, label }: { e: any; label: string }) {
  return (
    <div className="rounded-xl bg-ink/[0.03] p-3 text-sm">
      <p className="label">{label}</p>
      <Link to={`/app/accounts/${e.partner_id}`} className="mt-1 block font-medium hover:underline">{e.partner}</Link>
      <p className="text-xs text-ink-soft">{e.tier} · {e.city} · registered {String(e.registered_at).slice(0, 10)}</p>
      <p className="mt-1">“{e.end_customer}” · {inr(e.est_value)} · close {e.expected_close}</p>
      <p className="mt-1 text-xs">Has bought {pct(e.category_coverage)} of the requested categories before{e.category_history.length ? `: ${e.category_history.join(', ')}` : ''}</p>
      <p className="mt-1 text-xs text-ink-soft">{e.description}</p>
    </div>
  )
}

export default function Channel() {
  const qc = useQueryClient()
  const head = useAuth((s) => s.user?.role) === 'head'
  const conf = useApi<any>(['cg-conf'], '/api/channel/conflicts')
  const regs = useApi<any>(['cg-regs'], '/api/channel/registrations?limit=40')
  const [notes, setNotes] = useState<Record<number, string>>({})
  const refresh = () => ['cg-conf', 'cg-regs'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
  const resolve = useMutation({
    mutationFn: ({ id, resolution }: { id: number; resolution: string }) => api(`/api/channel/conflicts/${id}/resolve`, { method: 'POST', json: { resolution, note: notes[id] ?? '' } }),
    onSuccess: () => { toast.success('Conflict resolved and recorded'); refresh() }, onError: (e: any) => toast.error(e.message),
  })
  const decide = useMutation({
    mutationFn: ({ id, d }: { id: number; d: string }) => api(`/api/channel/registrations/${id}/${d}`, { method: 'POST', json: { note: d === 'approve' ? 'No overlap found; protection granted' : 'Insufficient project detail' } }),
    onSuccess: () => { toast.success('Registration updated'); refresh() }, onError: (e: any) => toast.error(e.message),
  })
  if (conf.isError) return <Page title="ChannelGuard"><Empty>Could not load ChannelGuard: {(conf.error as Error).message}</Empty></Page>
  if (!conf.data || !regs.data) return <Page title="ChannelGuard"><Loading rows={8} /></Page>
  const items = regs.data.items
  const synthetic = items.some((r: any) => r.is_synthetic)
  return (
    <Page kicker="Partner project registration and conflict review" title="ChannelGuard" actions={synthetic ? <DataBadge kind="synthetic" source="Three demo registrations are labelled synthetic; the rest are entered by users" /> : undefined}>
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Open conflicts" value={conf.data.total} sub="two partners on what looks like the same project" icon={<Swords className="size-4" />} />
        <Stat label="Awaiting review" value={items.filter((r: any) => r.status === 'pending_review').length} sub="no overlap found" />
        <Stat label="Protected deals" value={items.filter((r: any) => r.status === 'approved' && r.protected_until).length} sub="approved with deal protection" icon={<ShieldCheck className="size-4" />} />
      </div>

      <Card className="mt-4" title="Conflicts to resolve" sub="Evidence for both sides; the decision and its reason are recorded. Registration time alone never decides." pad={false}>
        {conf.data.items.length === 0 ? <div className="p-5"><Empty>No open conflicts.</Empty></div> : conf.data.items.map((c: any) => (
          <div key={c.id} className="border-t border-ink/5 px-5 py-4 first:border-t-0">
            <div className="flex flex-wrap items-center justify-between gap-2"><b>Conflict #{c.id}</b><span className="num text-sm">similarity {pct(c.similarity)}</span></div>
            <ul className="mt-1 flex flex-wrap gap-1.5 text-[11px]">{c.reasons.map((r: any) => <li key={r.signal} title={r.detail} className="rounded-full bg-ink/5 px-2 py-0.5">{r.signal} {pct(r.score)}</li>)}</ul>
            <div className="mt-3 grid gap-3 md:grid-cols-2"><Side e={c.existing} label="Earlier registration" /><Side e={c.new} label="Newer registration" /></div>
            {head && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label htmlFor={`note-${c.id}`} className="sr-only">Reason</label>
                <input id={`note-${c.id}`} value={notes[c.id] ?? ''} onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })} placeholder="Commercial reason (min 10 characters)" className="h-9 min-w-64 flex-1 rounded-xl border border-ink/10 bg-white px-3 text-sm" />
                {RES.map(([k, l]) => <button key={k} disabled={resolve.isPending} onClick={() => resolve.mutate({ id: c.id, resolution: k })} className="rounded-full bg-ink px-3 py-1.5 text-xs text-white disabled:opacity-50">{l}</button>)}
              </div>
            )}
          </div>
        ))}
      </Card>

      <Card className="mt-4" title="Registrations" sub="Newest first" pad={false}>
        {items.length === 0 ? <div className="p-5"><Empty>No registrations yet. Partners register projects from their workspace.</Empty></div> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-ink-soft"><th className="px-5 py-2">Partner</th><th>End customer</th><th className="text-right">Value</th><th>Close</th><th>Status</th><th className="px-5" /></tr></thead>
            <tbody>{items.map((r: any) => (
              <tr key={r.id} className="border-t border-ink/5"><td className="px-5 py-2">{r.partner}</td><td>{r.end_customer} <span className="text-xs text-ink-soft">{r.city}</span></td>
                <td className="num text-right">{inr(r.est_value)}</td><td className="num text-xs">{r.expected_close}</td>
                <td className="text-xs">{r.status.replace('_', ' ')}{r.protected_until ? ` · protected to ${r.protected_until}` : ''}</td>
                <td className="px-5 text-right text-xs">{head && r.status === 'pending_review' && <><button onClick={() => decide.mutate({ id: r.id, d: 'approve' })} className="mr-2 text-spec-svc hover:underline">Approve</button><button onClick={() => decide.mutate({ id: r.id, d: 'reject' })} className="text-danger hover:underline">Reject</button></>}
                  {r.opportunity_id && <Link to="/app/inbox" className="text-gold hover:underline">opportunity #{r.opportunity_id}</Link>}</td></tr>))}</tbody>
          </table></div>
        )}
        <div className="px-5 pb-4"><Reasoning how="Similarity = 0.5 × customer-name match (fuzzy, after removing words like Pvt/Ltd/School) + 0.2 × location (same pincode, else same city) + 0.2 × overlap of requested product categories + 0.1 × value proximity; the same end-customer GSTIN lifts it to at least 95%. Above the duplicate-threshold rule the newer registration goes to conflict review. Approval grants deal protection for the protection-period rule and creates a routed opportunity."
          why="Two partners quoting the same school against each other destroys margin and trust; early, explainable detection keeps one clean deal." /></div>
      </Card>
    </Page>
  )
}
