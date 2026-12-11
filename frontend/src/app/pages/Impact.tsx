import { ArrowUpRight, Play, Square, Boxes, LifeBuoy, RefreshCcw, ShieldCheck, Sparkles, TrendingDown, BadgePercent } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Empty, Loading, Page, Reasoning, useApi } from '../kit'
import { CountUp, TONES } from '../viz'

const ImpactTwin = lazy(() => import('@/components/three/ImpactTwin'))

const ICON: Record<string, any> = { amc: LifeBuoy, replace: RefreshCcw, rebates: BadgePercent, margin: TrendingDown, stock: Boxes, channel: ShieldCheck }
const COLOR: Record<string, string> = { amc: TONES.sage, replace: TONES.slate, rebates: TONES.gold, margin: TONES.terracotta, stock: TONES.plum, channel: TONES.warn }
// what-if sliders: which levers can be "captured", the default the viewer starts from, and what capturing means
const WHATIF: { key: string; label: string; start: number; means: string }[] = [
  { key: 'amc', label: 'AMC renewals won', start: 0.35, means: 'new recurring revenue / yr' },
  { key: 'margin', label: 'Margin gap recovered', start: 0.2, means: 'gross profit / quarter' },
  { key: 'rebates', label: 'Unclaimed rebates claimed', start: 0.6, means: 'returned to partners (goodwill)' },
  { key: 'stock', label: 'Blocked pipeline unblocked', start: 0.5, means: 'pipeline moved by substitutes' },
]

export default function Impact() {
  const d = useApi<any>(['impact'], '/api/impact')
  const [lever, setLever] = useState<string>('amc')
  const [cap, setCap] = useState<Record<string, number>>(Object.fromEntries(WHATIF.map((w) => [w.key, w.start])))
  const [tour, setTour] = useState(false)
  const [silo, setSilo] = useState(false)
  const by = useMemo<Record<string, any>>(() => Object.fromEntries((d.data?.levers ?? []).map((l: any) => [l.key, l])), [d.data])
  // presentation mode: walk through every lever that found something, one every 7 s; Esc or the button stops it
  useEffect(() => {
    if (!tour || !d.data) return
    const keys = d.data.levers.filter((l: any) => l.value > 0).map((l: any) => l.key)
    let i = Math.max(0, keys.indexOf(lever))
    setLever(keys[i])
    const id = setInterval(() => { i = (i + 1) % keys.length; setLever(keys[i]) }, 7000)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setTour(false)
    addEventListener('keydown', esc)
    return () => { clearInterval(id); removeEventListener('keydown', esc) }
  }, [tour, d.data]) // eslint-disable-line react-hooks/exhaustive-deps
  if (d.isError) return <Page title="Impact twin"><Empty>Could not load the impact twin: {(d.error as Error).message}</Empty></Page>
  if (!d.data) return <Page title="Impact twin"><Loading rows={10} /></Page>
  const x = d.data
  const revenue = (by.amc?.value ?? 0) * cap.amc + (by.stock?.value ?? 0) * cap.stock
  const profit = (by.margin?.value ?? 0) * cap.margin
  const goodwill = (by.rebates?.value ?? 0) * cap.rebates
  const sel = by[lever]
  const cityTotal = x.cities.reduce((a: number, c: any) => a + (c.by[lever] ?? 0), 0)
  return (
    <Page kicker="Everything the new capabilities found, on one map" title="Impact twin" actions={<div className="flex items-center gap-2">
      <button onClick={() => setTour(!tour)} className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${tour ? 'bg-gold-bright text-ink' : 'bg-ink text-white hover:bg-ink/85'}`}>
        {tour ? <><Square className="size-3" />Stop presenting</> : <><Play className="size-3" />Present</>}
      </button>
      <DataBadge kind="synthetic" source={x.label} /></div>}>
      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <div className="relative overflow-hidden rounded-3xl bg-night shadow-[0_30px_80px_-30px_rgba(12,10,9,0.6)] ring-1 ring-ink/10">
          <Suspense fallback={<div className="grid h-[560px] place-items-center text-sm text-white/60">Loading the twin…</div>}>
            <ImpactTwin cities={x.cities} hubs={x.hubs} lever={lever} silo={silo} className="h-[560px] w-full" />
          </Suspense>
          <div className="absolute right-4 top-4 z-10 flex rounded-full bg-white/10 p-1 text-xs text-white ring-1 ring-white/15 backdrop-blur" role="group" aria-label="Before and after">
            {[[true, 'Today, in silos'], [false, 'With Constella']].map(([v, l]) => (
              <button key={String(v)} onClick={() => { setSilo(v as boolean); if (v) setTour(false) }} aria-pressed={silo === v}
                className={`rounded-full px-3 py-1.5 font-medium transition ${silo === v ? (v ? 'bg-white/85 text-ink' : 'bg-gold-bright text-ink') : 'text-white/70 hover:text-white'}`}>{l as string}</button>
            ))}
          </div>
          {silo && (
            <div className="pointer-events-none absolute left-4 top-4 max-w-sm rounded-2xl bg-night/70 p-4 text-white ring-1 ring-white/10 backdrop-blur">
              <p className="text-[11px] uppercase tracking-[0.2em] text-white/60">Today, in silos</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">The signals exist. Nobody sees them together.</p>
              <ul className="mt-3 space-y-1.5 text-xs text-white/75">
                <li><b className="text-white">Warranty dates</b> — in installation records and service tickets</li>
                <li><b className="text-white">Rebate slabs</b> — in brand scheme circulars and partner spreadsheets</li>
                <li><b className="text-white">Margin</b> — in ERP invoices, seen after the quarter</li>
                <li><b className="text-white">Stock</b> — in each hub's own stock position</li>
                <li><b className="text-white">Project registrations</b> — in calls and emails to sales</li>
              </ul>
              <p className="mt-3 text-[11px] text-white/50">Illustrative of a siloed setup; switch to “With Constella” to see the same data joined.</p>
            </div>
          )}
          <div className={`pointer-events-none absolute left-5 top-5 max-w-xs text-white transition-opacity ${silo ? 'opacity-0' : 'opacity-100'}`}>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold-bright/90">{sel?.feature}</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">{sel?.value ? <CountUp key={lever} value={sel.value} /> : 'None found'}</p>
            <p className="mt-1 text-xs text-white/70">{sel?.label} · {sel?.per}{sel?.value && !cityTotal ? ' · not split by partner city' : ''}</p>
          </div>
          {tour && sel && (
            <div key={lever} className="pointer-events-none absolute inset-x-6 bottom-12 mx-auto max-w-xl rounded-2xl bg-night/75 px-5 py-3 text-center text-white ring-1 ring-gold-bright/30 backdrop-blur">
              <p className="text-[11px] uppercase tracking-[0.2em] text-gold-bright/90">{sel.feature} · {sel.count} {sel.unit}</p>
              <p className="mt-1 text-sm">{sel.basis}</p>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-4 left-5 flex flex-wrap gap-3 text-[10px] text-white/70">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-gold-bright" />partner city, sized by value</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rotate-45 bg-[#E8C15A]" />stock hub, ring = healthy cover</span>
            <span>drag to orbit · scroll to zoom</span>
          </div>
        </div>

        <div className="grid content-start gap-2.5">
          <p className="flex items-center gap-2 px-1 text-xs text-ink-soft"><Sparkles className="size-3.5 text-gold" />Pick a lever to light it up on the map</p>
          {x.levers.map((l: any) => {
            const Icon = ICON[l.key] ?? Sparkles
            const on = lever === l.key
            const zero = !l.value
            return (
              <div key={l.key} role="button" tabIndex={0} onClick={() => setLever(l.key)} onKeyDown={(e) => e.key === 'Enter' && setLever(l.key)}
                className={`group relative cursor-pointer overflow-hidden rounded-2xl bg-white p-4 ring-1 transition ${on ? 'ring-2' : 'ring-ink/5 hover:ring-ink/20'} ${zero ? 'opacity-70' : ''}`} style={on ? { boxShadow: `0 0 0 2px ${COLOR[l.key]}` } : undefined}>
                <span className="absolute inset-y-0 left-0 w-1" style={{ background: COLOR[l.key] }} />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="label flex items-center gap-1.5"><Icon className="size-3.5" style={{ color: COLOR[l.key] }} />{l.feature}</p>
                    <p className="mt-0.5 text-sm font-medium">{l.label}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-semibold tracking-tight">{zero ? <span className="text-ink-soft">none found</span> : <CountUp value={l.value} />}</p>
                    <p className="text-[11px] text-ink-soft">{zero ? 'in this data' : `${l.per} · ${l.count} ${l.unit}`}</p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-ink-soft">{l.basis}</p>
                <Link to={l.route} onClick={(e) => e.stopPropagation()} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-gold hover:underline">Open {l.feature}<ArrowUpRight className="size-3" /></Link>
              </div>
            )
          })}
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card title="What if we act on it?" sub="Set your own capture rates — nothing here is a forecast; the sliders are your assumptions">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-4">
              {WHATIF.map((w) => (
                <label key={w.key} className="block">
                  <div className="flex justify-between text-xs"><span>{w.label}</span><span className="num font-semibold">{pct(cap[w.key])}</span></div>
                  <input type="range" min={0} max={1} step={0.05} value={cap[w.key]} onChange={(e) => setCap({ ...cap, [w.key]: Number(e.target.value) })}
                    className="mt-1.5 w-full" style={{ accentColor: COLOR[w.key] }} aria-label={w.label} />
                  <p className="text-[11px] text-ink-soft">of {inr(by[w.key]?.value ?? 0)} → {w.means}</p>
                </label>
              ))}
            </div>
            <div className="grid content-start gap-3">
              <div className="rounded-2xl bg-gradient-to-br from-[#1C1917] to-[#2B2420] p-5 text-white">
                <p className="text-[11px] uppercase tracking-[0.18em] text-gold-bright/90">New revenue for CNL</p>
                <p className="mt-1 text-3xl font-semibold tracking-tight"><span className="num">{inr(revenue)}</span></p>
                <p className="text-xs text-white/60">AMC ARR won + pipeline unblocked</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white p-4 ring-1 ring-ink/5"><p className="label">Gross profit recovered</p><p className="num mt-1 text-lg font-semibold">{inr(profit)}</p></div>
                <div className="rounded-2xl bg-white p-4 ring-1 ring-ink/5"><p className="label">Partner goodwill</p><p className="num mt-1 text-lg font-semibold">{inr(goodwill)}</p></div>
              </div>
              <p className="text-[11px] text-ink-soft">Kept separate on purpose: revenue, profit and partner rebates are different money and are never added together.</p>
            </div>
          </div>
        </Card>
        <Card title="Where the potential sits" sub={`${sel?.label ?? ''} by partner city`}>
          <ul className="space-y-2.5">
            {cityTotal === 0 ? <li><Empty>This lever is not split by partner city.</Empty></li> : [...x.cities].map((c: any) => ({ ...c, v: c.by[lever] ?? 0 })).filter((c: any) => c.v > 0).sort((a: any, b: any) => b.v - a.v).slice(0, 8).map((c: any, _i: number, arr: any[]) => (
              <li key={c.city}>
                <div className="flex justify-between text-sm"><span>{c.city} <span className="text-xs text-ink-soft">{c.region}</span></span><span className="num font-medium">{inr(c.v)}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-ink/5"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${(c.v / arr[0].v) * 100}%`, background: COLOR[lever] }} /></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <div className="mt-4"><Reasoning how="Each lever is the live total from its own screen (ServicePulse, RebateIQ, MarginLeak, StockSense, ChannelGuard), scoped to what you are allowed to see. City values add up the partners based in that city; hub rings show the share of each hub's SKUs with healthy days of cover. The what-if sliders only multiply these totals by the rates you choose."
        why="One picture of where money is being left on the table, and which screen to open to act on it. All figures are identified potential in synthetic demo data, not realised revenue." /></div>
    </Page>
  )
}
