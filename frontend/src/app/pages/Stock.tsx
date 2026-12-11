import { PackageSearch, PackageX, Warehouse } from 'lucide-react'
import { useState } from 'react'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Empty, Loading, Page, Reasoning, Stat, useApi } from '../kit'
import { Ring, StackBar, TONES } from '../viz'

const TONE: Record<string, string> = { out: 'bg-red-50 text-red-700', low: 'bg-amber-50 text-amber-800', healthy: 'bg-emerald-50 text-emerald-800', overstock: 'bg-sky-50 text-sky-800', no_recent_demand: 'bg-ink/5 text-ink-soft', none: 'bg-ink/5 text-ink-soft' }
const STATES = ['', 'out', 'low', 'healthy', 'overstock', 'no_recent_demand']

function Substitutes({ sku, region }: { sku: string; region: string }) {
  const d = useApi<any>(['subs', sku, region], `/api/stock/substitutes/${sku}?qty=1&region=${region}`)
  if (!d.data) return <Loading rows={2} />
  if (!d.data.substitutes.length) return <Empty>No validated substitute is recorded for this SKU. A data steward can add one after checking compatibility.</Empty>
  return (
    <table className="w-full text-xs">
      <thead><tr className="text-left uppercase tracking-wider text-ink-soft"><th className="py-1">Substitute</th><th>Relation</th><th className="text-right">Price Δ</th><th className="text-right">Margin Δ</th><th className="text-right">Free (network)</th></tr></thead>
      <tbody>
        {d.data.substitutes.map((x: any) => (
          <tr key={x.sku} className="border-t border-ink/5">
            <td className="py-1.5">{x.name} <span className="text-ink-soft">{x.sku}</span></td><td>{x.relation}</td>
            <td className="num text-right">{pct(x.price_delta_pct, 1)}</td><td className="num text-right">{(x.margin_delta_pts * 100).toFixed(1)} pts</td>
            <td className={`num text-right ${x.feasible ? 'text-spec-svc' : 'text-danger'}`}>{x.availability.free_network}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function Stock() {
  const sh = useApi<any>(['stock-short'], '/api/stock/shortages?limit=40')
  const [st, setSt] = useState('')
  const lv = useApi<any>(['stock-levels', st], `/api/stock/levels?limit=60${st ? `&state=${st}` : ''}`)
  const [open, setOpen] = useState<string | null>(null)
  const x = sh.data
  if (sh.isError) return <Page title="StockSense"><Empty>Could not load stock: {(sh.error as Error).message}</Empty></Page>
  if (!x) return <Page title="StockSense"><Loading rows={8} /></Page>
  return (
    <Page kicker="Inventory-aware solution selling" title="StockSense" actions={<DataBadge kind={x.is_synthetic ? 'synthetic' : 'measured'} source="Stock snapshot from 4 regional hubs" />}>
      {x.is_synthetic && <p className="-mt-3 mb-5 rounded-xl bg-sky-50 px-4 py-2 text-xs text-sky-900 ring-1 ring-sky-200">Stock levels and compatibility pairs are a synthetic demo snapshot. CNL's warehouse feed is not connected, so no number here is a real stock position.</p>}
      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="Hub × SKU out or low" value={x.short_total} sub="free stock under the low-cover rule" icon={<PackageX className="size-4" />} />
        <Stat label="Pipeline blocked by stock" value={inr(x.blocked_value)} sub="open opportunities whose quoted SKU is out everywhere" icon={<PackageSearch className="size-4" />} />
        <Stat label="SKUs out across the network" value={x.network_out_skus.length} sub="no free unit in any hub" icon={<Warehouse className="size-4" />} />
      </div>

      {x.hubs?.length > 0 && (
        <Card className="mt-4" title="Hub health" sub="Share of each hub's SKUs with healthy cover, and the full state mix">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {x.hubs.map((h: any) => {
              const n = h.out + h.low + h.healthy + h.overstock + h.no_recent_demand + h.none
              const ok = h.healthy / Math.max(1, n)
              return (
                <div key={h.warehouse} className="rounded-2xl bg-gradient-to-br from-white to-pearl p-4 ring-1 ring-ink/5">
                  <Ring value={ok} color={ok > 0.5 ? TONES.sage : ok > 0.35 ? TONES.gold : TONES.terracotta} label={h.warehouse.replace('WH-', '')} sub={`${h.region} · ${h.free_units.toLocaleString('en-IN')} free units`} />
                  <div className="mt-3"><StackBar parts={[
                    { label: 'Out', value: h.out, color: TONES.danger }, { label: 'Low', value: h.low, color: TONES.goldFill },
                    { label: 'Healthy', value: h.healthy, color: TONES.sage }, { label: 'Overstock', value: h.overstock, color: TONES.slate },
                    { label: 'No demand', value: h.no_recent_demand + h.none, color: TONES.stone }]} legend /></div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Shortages and their validated substitutes" sub="Click a row to see what could replace it" pad={false}>
          {x.short.length === 0 ? <div className="p-5"><Empty>No hub is short of any SKU.</Empty></div> : (
            <ul className="divide-y divide-ink/5 text-sm">
              {x.short.map((r: any) => {
                const k = `${r.warehouse}:${r.sku}`
                return (
                  <li key={k} className="px-5 py-2.5">
                    <button onClick={() => setOpen(open === k ? null : k)} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 text-left">
                      <span><b>{r.name}</b> <span className="text-xs text-ink-soft">{r.sku} · {r.warehouse}</span></span>
                      <span className="flex items-center gap-2 text-xs"><span className="num">{r.free} free · {r.days_cover ?? 0} d</span><span className={`rounded-full px-2 py-0.5 font-medium ${TONE[r.state]}`}>{r.state}</span></span>
                    </button>
                    <p className="mt-0.5 text-xs text-ink-soft">{r.inbound ? `${r.inbound} inbound${r.inbound_eta ? ` by ${r.inbound_eta}` : ' (no confirmed date)'}` : 'Nothing inbound'} · demand {r.daily_demand}/day</p>
                    {open === k && <div className="mt-2 rounded-xl bg-ink/[0.03] p-3"><Substitutes sku={r.sku} region={r.region} /></div>}
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <Card title="Opportunities blocked by stock" sub="Open pipeline whose quoted SKU has no free unit in any hub" pad={false}>
          {x.blocked.length === 0 ? <div className="p-5"><Empty>No open opportunity is blocked by stock.</Empty></div> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-ink-soft"><th className="px-5 py-2">SKU</th><th className="text-right">Opps</th><th className="px-5 text-right">Value</th></tr></thead>
              <tbody>{x.blocked.map((b: any) => <tr key={b.sku} className="border-t border-ink/5"><td className="px-5 py-2">{b.label} <span className="text-xs text-ink-soft">{b.sku}</span></td><td className="num text-right">{b.opportunities}</td><td className="num px-5 text-right">{inr(b.value)}</td></tr>)}</tbody>
            </table>
          )}
          <div className="px-5 pb-4"><Reasoning how="An opportunity's value is split evenly across its categories; the share for a category counts as blocked when the Pro SKU quoted for it has zero free units in every hub." why="Reps should open the composer's substitute configuration before pitching, not after the PO." /></div>
        </Card>
      </div>

      <Card className="mt-4" title="Stock by hub" sub="Free = on hand − reserved; days of cover = free ÷ average daily units over the last 90 days in that region"
        right={<select aria-label="Filter by state" value={st} onChange={(e) => setSt(e.target.value)} className="h-8 rounded-xl border border-ink/10 bg-white px-2 text-xs">{STATES.map((s) => <option key={s} value={s}>{s || 'All states'}</option>)}</select>} pad={false}>
        {!lv.data ? <div className="p-5"><Loading rows={4} /></div> : lv.data.items.length === 0 ? <div className="p-5"><Empty>No stock rows match this filter.</Empty></div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-ink-soft"><th className="px-5 py-2">SKU</th><th>Hub</th><th className="text-right">On hand</th><th className="text-right">Reserved</th><th className="text-right">Free</th><th className="text-right">Cover</th><th className="px-5">State</th></tr></thead>
              <tbody>{lv.data.items.map((r: any) => (
                <tr key={`${r.warehouse}:${r.sku}`} className="border-t border-ink/5">
                  <td className="px-5 py-2">{r.name} <span className="text-xs text-ink-soft">{r.sku}</span></td><td>{r.warehouse}</td>
                  <td className="num text-right">{r.on_hand}</td><td className="num text-right">{r.reserved}</td><td className="num text-right">{r.free}</td>
                  <td className="num text-right">{r.days_cover == null ? '—' : `${r.days_cover} d`}</td>
                  <td className="px-5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE[r.state]}`}>{r.state.replace(/_/g, ' ')}</span></td>
                </tr>))}</tbody>
            </table>
            <p className="px-5 py-2 text-xs text-ink-soft">Showing {lv.data.items.length} of {lv.data.total}</p>
          </div>
        )}
      </Card>
    </Page>
  )
}
