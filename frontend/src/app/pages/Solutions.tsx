import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Box, Check, Layers, PackageSearch } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, DivDot, Loading, Page, useApi, Reasoning } from '../kit'

const AV: Record<string, { label: string; cls: string }> = {
  in_region: { label: 'In stock', cls: 'bg-emerald-50 text-emerald-800' },
  transfer: { label: 'Transfer', cls: 'bg-sky-50 text-sky-800' },
  short: { label: 'Short', cls: 'bg-red-50 text-red-700' },
  unknown: { label: 'No record', cls: 'bg-ink/5 text-ink-soft' },
}

function StockChip({ av }: { av: any }) {
  if (!av) return <span className="text-ink-soft">—</span>
  const k = AV[av.status] ?? AV.unknown
  return <span title={av.reason} className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${k.cls}`}>{k.label}{av.status === 'short' ? ` −${av.short_by}` : ''}</span>
}

const FEAS: Record<string, { label: string; cls: string }> = {
  ready: { label: 'Ready to ship', cls: 'text-spec-svc' },
  ready_with_substitutes: { label: 'Ready with substitutes', cls: 'text-sky-800' },
  blocked: { label: 'Blocked by stock', cls: 'text-danger' },
}

export default function Solutions() {
  const sols = useApi<any[]>(['solutions'], '/api/solutions')
  const accounts = useApi<any>(['acc-compose'], '/api/accounts?limit=300&sort=whitespace')
  const [sel, setSel] = useState<string>('smart_classroom')
  const [aid, setAid] = useState<number>(1)
  const compose = useMutation({
    mutationFn: () => api('/api/solutions/compose', { method: 'POST', json: { account_id: aid, solution_id: sel } }),
    onError: (e: any) => toast.error(e.message),
  })
  const s = sols.data?.find((x) => x.id === sel)
  const r = compose.data
  return (
    <Page kicker="Turn baskets into solutions" title="Solution composer">
      {!sols.data ? <Loading rows={6} /> : (
        <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
          <div className="space-y-2">
            {sols.data.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)}
                className={`pane lift w-full !rounded-2xl p-4 text-left ${sel === x.id ? 'ring-2 ring-gold' : ''}`}>
                <div className="flex items-center justify-between"><span className="font-semibold">{x.name}</span><span className="flex gap-1">{x.divisions.map((d: string) => <DivDot key={d} div={d} />)}</span></div>
                <p className="mt-1 text-xs text-ink-soft">{x.tagline}</p>
                <p className="mt-2 text-[11px] text-ink-soft">Pipeline: <b className="num">{x.pipeline.count ?? 0}</b> deals · <b className="num">{inr(x.pipeline.value ?? 0)}</b></p>
              </button>
            ))}
          </div>
          <div className="space-y-4">
            {s && (
              <Card title={s.name} sub={`For: ${s.verticals.join(', ')}`}
                right={
                  <div className="flex items-center gap-2">
                    <label htmlFor="compose-acc" className="sr-only">Partner</label>
                    <select id="compose-acc" value={aid} onChange={(e) => setAid(Number(e.target.value))} className="h-9 max-w-56 rounded-xl border border-ink/10 bg-white px-2 text-sm">
                      {accounts.data?.items.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                    <button data-pitch="compose-btn" onClick={() => compose.mutate()} className="flex items-center gap-1.5 rounded-full btn-polaris px-4 py-2 text-sm font-medium text-void"><Layers className="size-4" />Compose BOM</button>
                    <Link to={`/app/site/${aid}?solution=${sel}`} className="btn-ghost flex items-center gap-1.5 rounded-full px-4 py-2 text-sm"><Box className="size-4" />View in 3D</Link>
                  </div>
                }>
                <div className="grid gap-2 md:grid-cols-2">
                  {s.components.map((c: any) => (
                    <div key={c.category} className="flex items-center justify-between rounded-xl bg-white/70 px-3 py-2.5 text-sm">
                      <span className="flex items-center gap-2"><DivDot div={c.division} />{c.role}<span className="text-[11px] text-ink-soft">{c.label}</span></span>
                      {c.required && <span className="text-[10px] uppercase tracking-wide text-ink-soft">core</span>}
                    </div>
                  ))}
                </div>
                <Reasoning how="Quantities scale with the partner's size: own headcount for enterprises/retailers, project throughput (annual tech spend ÷ ₹60 L) for SIs and resellers. Components the partner already buys are removed automatically." why="One PO across divisions, with the service plan attached at the start, is how a distributor becomes a solutions provider." />
                <p className="mt-3 text-xs text-ink-soft">Annuity: {s.annuity.map((a: any) => `${a.label} (every ${a.period} mo)`).join(' · ')}</p>
              </Card>
            )}
            {r && (
              <Card pitch="bom" title={`Bill of materials — ${r.account.name}`} sub="Components the partner already owns are excluded automatically">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[11px] uppercase tracking-wider text-ink-soft"><th className="pb-2">Line</th><th className="pb-2">Brand</th><th className="pb-2 text-right">Qty</th><th className="pb-2 text-right">Amount</th><th className="pb-2 text-right">Margin</th><th className="pb-2 text-right">Stock</th></tr></thead>
                  <tbody>
                    {r.lines.map((l: any) => (
                      <tr key={l.category} className={`border-t border-ink/5 ${l.already_owned ? 'text-ink-soft line-through' : ''}`}>
                        <td className="py-2"><span className="flex items-center gap-2"><DivDot div={l.division} />{l.role}</span></td><td>{l.brand}</td>
                        <td className="num text-right">{l.qty}</td><td className="num text-right">{inr(l.amount)}</td><td className="num text-right">{pct(l.margin_pct)}</td>
                        <td className="text-right">{l.include ? <StockChip av={l.availability} /> : null}</td>
                      </tr>
                    ))}
                    {r.annuity.map((l: any) => (
                      <tr key={l.category} className="border-t border-ink/5 text-spec-svc">
                        <td className="py-2">↻ {l.label}</td><td>annuity</td><td className="num text-right">{l.qty}</td><td className="num text-right">{inr(l.annual)}/yr</td><td className="num text-right">{pct(l.margin_pct)}</td><td />
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div data-pitch="bom-totals" className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[['Hardware', inr(r.totals.hardware), 'one-time, one PO', '#7c9bff'], ['Gross profit', inr(r.totals.gross_profit), `${pct(r.totals.gp_pct)} margin`, '#f6c66b'], ['Annuity / yr', inr(r.totals.arr), 'recurring service', '#5fddb8'], ['3-year value', inr(r.totals.three_year_value), 'hardware + 3 yrs annuity', '#c39bff']].map(([k, v, sub, c]) => (
                    <div key={k} className="relative overflow-hidden rounded-2xl border border-star/[0.06] bg-star/[0.025] p-4">
                      <span className="absolute inset-y-3 left-0 w-[3px] rounded-full" style={{ background: c, boxShadow: `0 0 12px ${c}` }} />
                      <p className="label">{k}</p><p className="num mt-1.5 text-xl font-semibold tracking-[-0.03em] text-star">{v}</p><p className="mt-0.5 text-[11px] text-dust">{sub}</p>
                    </div>
                  ))}
                </div>
                <p data-pitch="bom-credit" className={`mt-3 flex items-center gap-1.5 text-sm ${r.totals.fits_credit ? 'text-spec-svc' : 'text-warn'}`}>
                  <Check className="size-4" />{r.totals.fits_credit ? 'Fits the partner’s credit headroom' : `Exceeds headroom (${inr(r.account.credit_headroom)}) — offer DaaS or phasing`} · one PO across {r.totals.divisions.join(', ')}
                </p>
              </Card>
            )}
            {r?.stock && (
              <Card pitch="stocksense" title={<span className="flex items-center gap-2"><PackageSearch className="size-4" />StockSense — can this BOM ship?</span>}
                sub={`Checked against the ${r.account.region} hub first, then the other hubs`}
                right={<DataBadge kind={r.stock.feasibility.is_synthetic ? 'synthetic' : 'measured'} source="StockSense stock snapshot" />}>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                  <div className="rounded-xl bg-ink/[0.03] p-3"><p className="label">Status</p><p className={`mt-1 font-semibold ${FEAS[r.stock.feasibility.status]?.cls}`}>{FEAS[r.stock.feasibility.status]?.label}</p></div>
                  <div className="rounded-xl bg-ink/[0.03] p-3"><p className="label">Value shippable now</p><p className="num mt-1 font-semibold">{pct(r.stock.feasibility.score)}</p></div>
                  <div className="rounded-xl bg-ink/[0.03] p-3"><p className="label">Full delivery by</p><p className="num mt-1 font-semibold">{r.stock.feasibility.earliest_full_delivery ?? 'Unknown'}</p></div>
                </div>
                <p className="mt-3 text-sm">{r.stock.feasibility.explain}</p>
                {r.stock.alternative && (
                  <div className="mt-4">
                    <p className="label mb-2">Recommended configuration (validated substitutes)</p>
                    <ul className="divide-y divide-ink/5 text-sm">
                      {r.stock.alternative.swaps.map((x: any) => (
                        <li key={x.category} className="grid gap-1 py-2 md:grid-cols-[1fr_auto]">
                          <span className="flex flex-wrap items-center gap-1.5"><b>{x.label}</b>: <span className="text-ink-soft line-through">{x.from_name}</span><ArrowRight className="size-3.5" />{x.to_name}
                            <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[11px]">{x.relation}</span></span>
                          <span className="num text-right text-xs">{inr(x.amount_before)} → {inr(x.amount_after)} · margin {pct(x.margin_pct_after, 1)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                      {[['Hardware', inr(r.stock.alternative.hardware)], ['Change', inr(r.stock.alternative.delta_hardware)], ['Gross profit', `${inr(r.stock.alternative.gross_profit)} · ${pct(r.stock.alternative.gp_pct)}`], ['GP change', inr(r.stock.alternative.delta_gross_profit)]].map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-ink/[0.03] p-3"><p className="label">{k}</p><p className="num mt-1 font-semibold">{v}</p></div>
                      ))}
                    </div>
                  </div>
                )}
                <Reasoning how="Each line is quoted on the brand's Pro SKU. Free stock = on hand − reserved. A line is 'In stock' if the partner's regional hub covers the quantity, 'Transfer' if the network does (transfer lead time is a business rule), otherwise 'Short'. Short lines are swapped only for substitutes recorded in the compatibility register, equivalents first, and the BOM is re-costed with the substitute's price and margin. A delivery date is shown only when dated inbound purchase orders support it."
                  why="Recommending what CNL cannot ship burns trust with the partner; a feasible alternative keeps the deal alive." source="Stock levels and compatibility pairs are a labelled demo snapshot until CNL's warehouse feed is connected." />
              </Card>
            )}
          </div>
        </div>
      )}
    </Page>
  )
}
