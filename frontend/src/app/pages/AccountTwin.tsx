import { ArrowLeft, Database, Printer, Radio, ShieldCheck, Users2 } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { inr, pct, titleCase } from '@/lib/format'
import { Bar, Card, DivDot, Loading, Page, Stat, useApi, Reasoning } from '../kit'
import { Health360 } from '../Health360'
import { PartnerDNA } from '@/components/PartnerDNA'
import { OppRow } from './Inbox'
import { OpportunityDrawer } from '../OpportunityDrawer'
import { WalletArc } from '@/components/viz'
import { CHART, DIV_COLORS_MAP, DIV_NAME } from '../theme'

const TwinCore = lazy(() => import('@/components/three/TwinCore').then((m) => ({ default: m.TwinCore })))

export default function AccountTwin() {
  const { id } = useParams()
  const d = useApi<any>(['twin', id], `/api/accounts/${id}`)
  const look = useApi<any>(['look', id], `/api/accounts/${id}/lookalikes`)
  const dna = useApi<any>(['dna', id], `/api/atlas/dna/${id}`)
  const [open, setOpen] = useState<number | null>(null)
  const t = d.data
  if (!t) return <Page title="Loading…"><Loading rows={8} /></Page>
  const a = t.account
  const totalSpend = t.divisions.reduce((s: number, x: any) => s + x.spend, 0) || 1
  const layers = t.divisions.map((dv: any) => {
    const cats = t.categories.filter((c: any) => c.division === dv.code)
    const ws = cats.filter((c: any) => !c.owned).sort((x: any, y: any) => (y.probability ?? 0) - (x.probability ?? 0))
    return { code: dv.code, name: dv.name, color: DIV_COLORS_MAP[dv.code], share: dv.spend / totalSpend, owned: dv.spend > 0, p: ws[0]?.probability ?? 0, hint: ws[0]?.label }
  })
  const whitespace = t.categories.filter((c: any) => !c.owned && c.probability != null).sort((x: any, y: any) => y.probability - x.probability)

  return (
    <Page kicker={<Link to="/app/accounts" className="flex items-center gap-1 hover:text-ink"><ArrowLeft className="size-3" />Account twins</Link>}
      title={a.name}
      actions={<>
        <span className="rounded-full bg-white px-3 py-1.5 text-xs text-ink-soft">{titleCase(a.type)} · {titleCase(a.vertical)} · {a.city} · GSTIN {a.gstin}</span>
        <Link to={`/app/site/${a.id}`} className="btn-ghost flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs print:hidden">Site twin (3D) ↗</Link>
        <Link to={`/app/passport/${a.id}`} className="btn-ghost flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs print:hidden">Passport ↗</Link>
        <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-full btn-polaris px-3 py-1.5 text-xs font-medium text-void print:hidden"><Printer className="size-3.5" />Meeting brief</button>
      </>}>
      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <Card pitch="twin-stack" title="The twin" sub="The partner at the core, one orbit per CNL division · lit arc = buys today (length = share) · dashed orbit = whitespace, beacon pulses with the model's probability · drag to rotate" pad={false}>
          <Suspense fallback={<div className="h-[420px]" />}>
            <TwinCore layers={layers} share={a.wallet_share} annuity={layers.find((l: any) => l.code === 'SVC')?.owned ?? false} className="h-[420px]" />
          </Suspense>
          <div className="flex flex-wrap gap-3 border-t border-ink/5 px-5 py-3">
            {layers.map((l: any) => (
              <span key={l.code} className="flex items-center gap-1.5 text-xs">
                <span className="size-2.5 rounded-full" style={{ background: l.owned ? l.color : 'transparent', border: `2px solid ${l.color}` }} />
                {l.name} <span className="num text-ink-soft">{l.owned ? pct(l.share) : 'none'}</span>
              </span>
            ))}
          </div>
        </Card>
        <div className="grid content-start gap-3">
          <div className="grid gap-3 md:grid-cols-[1.15fr_1fr]">
            <Card pitch="twin-wallet" title="Share of wallet" sub={`Of an estimated ${inr(a.est_annual_tech_spend)} a year in tech spend`}>
              <WalletArc share={a.wallet_share} budget={a.est_annual_tech_spend} spend={a.spend_12m} />
            </Card>
            <div className="grid content-start gap-3">
              <Stat label="12m spend with CNL" value={inr(a.spend_12m)} sub={`${layers.filter((l: any) => l.owned).length} of 5 divisions`} tone="#7c9bff" />
              <Stat pitch="twin-leak" label="Leakage" value={inr(t.leakage)} sub="going to other distributors (est.)" tone="#ff8a65" />
              <Stat label="Credit headroom" value={inr(a.credit_headroom)} sub={`${a.avg_payment_days} avg payment days`} tone="#5fddb8" />
            </div>
          </div>
          <Card pitch="twin-whitespace" title="Whitespace" sub="What this partner is likely to buy next (gradient-boosted propensity, 120-day horizon) · tick = share of peers already buying">
            <Reasoning how="Probability that the partner places a first order in the category within 120 days, from the gradient-boosted model. 'Peers' = share of partners with the same type and industry who already buy it." why="Wallet share grows fastest where the partner already behaves like peers who buy more — that is the safest cross-sell conversation." />
            <div className="space-y-2">
              {whitespace.slice(0, 7).map((c: any) => (
                <div key={c.category} className="grid grid-cols-[minmax(0,1fr)_minmax(90px,150px)_42px] items-center gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2"><DivDot div={c.division} /><span className="truncate">{c.label}</span>
                    {c.peer_adoption != null && <span className="shrink-0 text-[11px] text-ink-soft">peers {pct(c.peer_adoption)}</span>}</span>
                  <div className="relative">
                    <Bar value={c.probability} max={0.6} color={DIV_COLORS_MAP[c.division]} />
                    {c.peer_adoption != null && <span title={`${pct(c.peer_adoption)} of peers buy this`} className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-star/70" style={{ left: `${Math.min(99, c.peer_adoption * 100)}%` }} />}
                  </div>
                  <span className="num text-right text-xs">{pct(c.probability)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Health360 accountId={a.id} />

      <Card className="mt-4" title={<>Partner <em className="serif text-polaris">DNA</em></>} sub="Twelve months of buying, one spoke per category. Red spokes are what similar partners buy and this one doesn't.">
        {dna.data ? <PartnerDNA d={dna.data} /> : <Loading rows={6} />}
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Spend by division over time" sub="The silos, made visible" className="xl:col-span-2">
          <div className="h-60">
            <ResponsiveContainer>
              <AreaChart data={t.timeline}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="month" tick={{ fill: CHART.axis, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={30} />
                <YAxis tickFormatter={(v) => inr(v, 0)} tick={{ fill: CHART.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={60} />
                <Tooltip formatter={(v: any, k: any) => [inr(v), DIV_NAME[k] ?? k]} />
                {['EB', 'HON', 'FMSG', 'FMCT', 'SVC'].map((k) => (
                  <Area isAnimationActive={false} key={k} type="monotone" dataKey={k} stackId="1" stroke={DIV_COLORS_MAP[k]} fill={DIV_COLORS_MAP[k]} fillOpacity={0.55} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card pitch="twin-coverage" title="Solution coverage" sub="Core components owned per solution blueprint · solid = owned · dashed = missing">
          <div className="space-y-4">
            {t.solutions.filter((s: any) => s.fit).slice(0, 3).map((s: any, si: number) => (
              <div key={s.id}>
                <div className="mb-1.5 flex items-baseline justify-between text-sm"><span className={si === 0 ? 'font-semibold text-star' : ''}>{s.name}</span><span className={`num ${si === 0 ? 'text-base text-polaris' : 'text-xs text-ink-soft'}`}>{pct(s.coverage)}</span></div>
                <div className="flex flex-wrap gap-1.5">
                  {s.components.map((c: any) => (
                    <span key={c.category} title={`${c.label}${c.owned ? ' — owned' : ` — ${pct(c.p)} likely`}`}
                      className={`rounded-full px-2 py-0.5 text-[10.5px] ${c.owned ? 'font-medium text-void' : 'border border-dashed text-star/80'}`}
                      style={c.owned ? { background: DIV_COLORS_MAP[c.division] } : { borderColor: '#f6c66b99', boxShadow: '0 0 12px -4px #f6c66b' }}>{c.owned ? '✓ ' : '+ '}{c.label}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card pitch="twin-opps" title="Opportunities on this partner" pad={false}>
          <div className="px-2 pb-2">{t.opportunities.length ? t.opportunities.map((o: any) => <OppRow key={o.id} o={o} onOpen={setOpen} />) : <p className="p-4 text-sm text-ink-soft">None open — this partner may be in the pilot control group.</p>}</div>
        </Card>
        <div className="space-y-4">
          <Card title={<span className="flex items-center gap-2"><Database className="size-4" />Golden-record lineage</span>} sub="How each division's raw record was stitched in">
            <ul className="space-y-2 text-sm">
              {t.lineage.map((l: any, i: number) => (
                <li key={i} className="flex items-center justify-between gap-2">
                  <span className="min-w-0"><DivDot div={l.division} /> <span className="truncate">“{l.raw_name}”</span><span className="block text-[11px] text-ink-soft">{l.system} · GSTIN {l.raw_gstin ?? 'missing'}</span></span>
                  <span className="shrink-0 rounded-full bg-ink/5 px-2 py-0.5 text-[11px]">{l.rule?.replace('_', ' ')} · {pct(l.confidence)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-ink-soft"><ShieldCheck className="size-3.5" />PII masked for your role</p>
          </Card>
          {look.data && (
            <Card title={<span className="flex items-center gap-2"><Users2 className="size-4" />Lookalike partners</span>} sub="Most similar buying patterns (cosine on category spend) — and what they buy that this partner doesn't">
              <ul className="space-y-1.5 text-sm">
                {look.data.similar.slice(0, 5).map((l: any) => <li key={l.id} className="flex justify-between"><Link to={`/app/accounts/${l.id}`} className="truncate hover:text-gold">{l.name}</Link><span className="num text-xs text-ink-soft">{pct(l.similarity)} similar</span></li>)}
              </ul>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {look.data.whitespace.map((w: any) => <span key={w.category} className="rounded-full bg-gold/10 px-2 py-0.5 text-[11px] text-gold">{w.label} · {w.lookalikes_buying} lookalikes</span>)}
              </div>
            </Card>
          )}
          <Card title={<span className="flex items-center gap-2"><Radio className="size-4" />Signals & conversations</span>}>
            <ul className="max-h-72 space-y-2.5 overflow-y-auto pr-1 text-sm">
              {t.signals.slice(0, 10).map((s: any) => (
                <li key={s.id}><span className="mr-1.5 rounded-full bg-ink/5 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-ink-soft">{s.kind.replace('_', ' ')}</span>{s.title}</li>
              ))}
              {t.interactions.slice(0, 5).map((n: any) => (
                <li key={`n${n.id}`} className="text-ink-soft"><span className="mr-1.5 rounded-full bg-gold/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-gold">{n.channel}</span>{n.note}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <OpportunityDrawer id={open} onClose={() => setOpen(null)} />
    </Page>
  )
}
