import { useMutation } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, CheckCircle2, CircleDashed, ExternalLink, FileJson, Play, ScanSearch, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Bar as RBar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '@/lib/api'
import { inr, pct } from '@/lib/format'
import { EASE } from '../motion'
import { CHART, DIV_COLORS_MAP } from '../theme'
import { Card, DivDot, Loading, Page, Reasoning, useApi } from '../kit'

/**
 * Ground truth: the real Creative Newtech, as disclosed in filings, and exactly how each fact reaches the model.
 * Every number on this page carries a provenance tag and, for public facts, a link to its source.
 */

const ROLE: Record<string, { label: string; color: string; ring: number }> = {
  customer: { label: 'Customer', color: '#f6c66b', ring: 0 },
  channel: { label: 'Channel', color: '#5fddb8', ring: 1 },
  licensor: { label: 'Licensor', color: '#c39bff', ring: 1 },
  principal: { label: 'Brand principal', color: '#8fb8ff', ring: 2 },
  corporate: { label: 'Corporate action', color: '#ff8a65', ring: 2 },
}
const PROV: Record<string, { label: string; cls: string }> = {
  public: { label: 'Public record', cls: 'bg-good/15 text-good' },
  synthetic: { label: 'Synthetic', cls: 'bg-ice/15 text-ice' },
  hypothesis: { label: 'Constella hypothesis', cls: 'bg-polaris/15 text-polaris' },
  illustrative: { label: 'Illustrative shape', cls: 'bg-star/10 text-dust' },
}
const STATUS: Record<string, { label: string; cls: string; tip: string }> = {
  verified: { label: 'Verified', cls: 'bg-good/15 text-good', tip: 'Public source Constella reads today' },
  mandated: { label: 'Mandated by law', cls: 'bg-ice/15 text-ice', tip: 'CNL must generate this data at its turnover' },
  assumed: { label: 'Assumed · confirm', cls: 'bg-caution/15 text-caution', tip: 'Likely in place; to be confirmed with CNL IT' },
}
const cr = (v: number | null | undefined) => (v == null ? '—' : `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`)

function Prov({ kind }: { kind: string }) {
  const p = PROV[kind] ?? PROV.illustrative
  return <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider ${p.cls}`}>{p.label}</span>
}

function SrcLink({ s }: { s: any }) {
  return (
    <a href={s.url} target="_blank" rel="noreferrer noopener" title={`${s.title} · ${s.publisher} · ${s.date}`}
      className="inline-flex max-w-full items-center gap-1 rounded-full border border-star/10 px-2 py-0.5 text-[10.5px] text-dust transition-colors hover:border-polaris/40 hover:text-polaris">
      <ExternalLink className="size-3 shrink-0" /><span className="truncate">{s.publisher} · {s.date}</span>
    </a>
  )
}

// ── relationship constellation ──────────────────────────────────────────────────────────────────────────
function Constellation({ entities, sel, onSel }: { entities: any[]; sel: string; onSel: (id: string) => void }) {
  const W = 760, H = 470, cx = W / 2, cy = H / 2
  const nodes = useMemo(() => {
    const rings: any[][] = [[], [], []]
    entities.forEach((e) => rings[ROLE[e.role].ring].push(e))
    const out: any[] = []
    rings.forEach((r, ri) => {
      const rad = [125, 190, 245][ri]
      r.forEach((e, i) => {
        const a = (i / r.length) * Math.PI * 2 - Math.PI / 2 + ri * 0.45
        const size = e.headline_value_cr ? 11 + Math.min(16, Math.log10(e.headline_value_cr + 1) * 4.6) : 9
        out.push({ ...e, x: cx + Math.cos(a) * rad * 1.32, y: cy + Math.sin(a) * rad * 0.78, size })
      })
    })
    return out
  }, [entities, cx, cy])
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="CNL's disclosed relationships">
      <defs>
        <radialGradient id="gtcore"><stop offset="0%" stopColor="#fff6dc" /><stop offset="45%" stopColor="#f6c66b" /><stop offset="100%" stopColor="#f6c66b" stopOpacity="0" /></radialGradient>
      </defs>
      {[125, 190, 245].map((r) => <ellipse key={r} cx={cx} cy={cy} rx={r * 1.32} ry={r * 0.78} fill="none" stroke="rgba(236,228,214,.07)" strokeDasharray="2 6" />)}
      {nodes.map((n) => (
        <line key={`l${n.id}`} x1={cx} y1={cy} x2={n.x} y2={n.y} stroke={ROLE[n.role].color} strokeOpacity={sel === n.id ? 0.85 : 0.22}
          strokeWidth={sel === n.id ? 2 : 1} strokeDasharray="4 6" style={{ animation: 'flowdash 2.4s linear infinite' }} />
      ))}
      <circle cx={cx} cy={cy} r={58} fill="url(#gtcore)" opacity={0.5} />
      <circle cx={cx} cy={cy} r={26} fill="#f6c66b" />
      <text x={cx} y={cy + 4} textAnchor="middle" className="fill-void text-[12px] font-bold">CNL</text>
      {nodes.map((n) => {
        const on = sel === n.id
        return (
          <g key={n.id} onClick={() => onSel(n.id)} className="cursor-pointer" role="button" tabIndex={0} aria-label={n.name}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSel(n.id)}>
            {on && <circle cx={n.x} cy={n.y} r={n.size + 9} fill="none" stroke={ROLE[n.role].color} strokeWidth={1.5} style={{ animation: 'twinkle 2s ease-in-out infinite' }} />}
            <circle cx={n.x} cy={n.y} r={n.size} fill={ROLE[n.role].color} fillOpacity={on ? 1 : 0.8} style={{ filter: `drop-shadow(0 0 ${on ? 14 : 6}px ${ROLE[n.role].color})` }} />
            <text x={n.x} y={n.y + n.size + 16} textAnchor="middle" className={`text-[13.5px] ${on ? 'fill-star font-semibold' : 'fill-dust'}`}>{n.short}</text>
            {n.headline_value_cr && <text x={n.x} y={n.y + n.size + 29} textAnchor="middle" className="fill-polaris text-[11.5px]">{cr(n.headline_value_cr)}</text>}
          </g>
        )
      })}
    </svg>
  )
}

// ── entity detail ───────────────────────────────────────────────────────────────────────────────────────
function EntityDetail({ id }: { id: string }) {
  const d = useApi<any>(['truth-entity', id], `/api/truth/entities/${id}`)
  const [feed, setFeed] = useState(0)
  useEffect(() => setFeed(0), [id])
  const e = d.data
  if (!e) return <Loading rows={6} />
  const role = ROLE[e.role]
  const nat = e.lineage[Math.min(feed, e.lineage.length - 1)]
  return (
    <motion.div key={id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider" style={{ background: `${role.color}22`, color: role.color }}>{role.label}</span>
            <span className="text-xs text-dust">{e.sector}</span>
            {e.divisions.map((dv: string) => <DivDot key={dv} div={dv} label />)}
          </div>
          <h3 className="display mt-2 text-2xl text-star">{e.name}</h3>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-star/80">{e.summary}</p>
        </div>
        <div className="text-right">
          <p className="num text-3xl tracking-[-0.04em] text-star">{e.headline_value_cr ? cr(e.headline_value_cr) : '—'}</p>
          <p className="text-[11px] text-dust">{e.value_label}</p>
          <div className="mt-1.5 flex justify-end"><Prov kind="public" /></div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.25fr]">
        <div>
          <p className="label mb-2">Disclosed timeline</p>
          <ol className="relative space-y-3 border-l border-star/10 pl-4">
            {e.timeline.map((t: any, i: number) => (
              <li key={i} className="relative">
                <span className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-good shadow-[0_0_10px_#5fddb8]" />
                <p className="font-mono text-[10.5px] text-dust">{t.date ?? 'date not stated'}</p>
                <p className="text-sm font-medium text-star">{t.title}{t.value_cr ? <span className="num ml-2 text-polaris">{cr(t.value_cr)}</span> : null}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-dust">{t.detail}</p>
                <div className="mt-1"><SrcLink s={t.source} /></div>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between gap-2"><p className="label">What Constella would sell next</p><Prov kind="hypothesis" /></div>
          <div className="space-y-2.5">
            {e.plays.map((p: any) => (
              <div key={p.title} className="rounded-2xl border border-polaris/15 bg-polaris/[0.04] p-3">
                <div className="flex items-baseline justify-between gap-2"><p className="text-sm font-semibold text-star">{p.title}</p><p className="num text-sm text-polaris">{inr(p.three_year)} <span className="text-[10px] text-dust">3-yr</span></p></div>
                <p className="mt-1 text-xs leading-relaxed text-dust">{p.why}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.lines.map((l: any) => (
                    <span key={l.category} className="inline-flex items-center gap-1.5 rounded-full bg-star/[0.05] px-2 py-0.5 text-[10.5px] text-star/85">
                      <span className="size-1.5 rounded-full" style={{ background: DIV_COLORS_MAP[l.division] }} />{l.qty.toLocaleString('en-IN')} × {l.label}
                      <span className="text-dust">· {l.brand}{l.recurring_months ? ` · every ${l.recurring_months} mo` : ''}</span>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2 text-center">
            {[['One-off', e.play_totals.one_off], ['Annuity / yr', e.play_totals.annual], ['GP, year 1', e.play_totals.gross_profit_y1], ['3-year value', e.play_totals.three_year]].map(([k, v]) => (
              <div key={k as string} className="rounded-xl bg-star/[0.03] p-2"><p className="num text-sm font-semibold text-star">{inr(v as number)}</p><p className="text-[10px] text-dust">{k}</p></div>
            ))}
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-dust">Quantities are stated assumptions; prices and margins come from the catalogue. These are proposals to test, not disclosed orders.</p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.25fr]">
        <div>
          <p className="label mb-2">Entity resolution: names as they arrive</p>
          <ul className="space-y-1.5">
            {e.resolution.map((r: any) => (
              <li key={r.raw} className="grid grid-cols-[1fr_auto_auto] items-center gap-2 text-xs">
                <span className="truncate text-star/85">“{r.raw}”</span>
                <span className="font-mono text-[10px] text-dust">{r.rule}</span>
                <span className={`num rounded-full px-1.5 py-0.5 text-[10.5px] ${r.score >= 0.86 ? 'bg-good/15 text-good' : 'bg-caution/15 text-caution'}`}>{r.score.toFixed(2)}</span>
              </li>
            ))}
          </ul>
          <p className="label mb-2 mt-4">Lineage</p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {e.lineage.map((l: any, i: number) => (
              <button key={l.id} onClick={() => setFeed(i)} className={`rounded-full border px-2.5 py-1 transition-colors ${feed === i ? 'border-polaris/60 bg-polaris/10 text-polaris' : 'border-star/10 text-dust hover:text-star'}`}>{l.connector.split(' (')[0]}</button>
            ))}
            <ArrowRight className="size-3.5 text-dust" /><span className="rounded-full bg-star/[0.05] px-2.5 py-1 text-star/85">Canonical record</span>
            <ArrowRight className="size-3.5 text-dust" /><span className="rounded-full bg-polaris px-2.5 py-1 font-semibold text-void">Golden entity · {e.short}</span>
          </div>
        </div>
        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="label flex items-center gap-1.5"><FileJson className="size-3.5" />{nat.native.system}</p>
            <div className="flex items-center gap-1.5"><span className={`rounded-full px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${STATUS[nat.status].cls}`}>{STATUS[nat.status].label}</span><Prov kind={nat.native.provenance} /></div>
          </div>
          <pre className="max-h-64 overflow-auto rounded-2xl border border-star/[0.07] bg-[#070919] p-4 font-mono text-[11px] leading-relaxed text-[#c9d6ff]">{JSON.stringify(nat.native.record, null, 2)}</pre>
        </div>
      </div>
    </motion.div>
  )
}

// ── connectors ──────────────────────────────────────────────────────────────────────────────────────────
function RunLog({ run }: { run: any }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    setShown(0)
    let i = 0
    const t = setInterval(() => { i++; setShown(i); if (i >= run.steps.length) clearInterval(t) }, 420)
    return () => clearInterval(t)
  }, [run])
  return (
    <div className="mt-3 space-y-1.5 rounded-xl bg-[#070919] p-3 font-mono text-[10.5px]">
      {run.steps.map((s: any, i: number) => (
        <motion.div key={s.step} initial={{ opacity: 0, x: -6 }} animate={{ opacity: i < shown ? 1 : 0.25, x: 0 }} className="flex gap-2">
          {i < shown ? <CheckCircle2 className="mt-px size-3 shrink-0 text-good" /> : <CircleDashed className="mt-px size-3 shrink-0 animate-spin text-dust" />}
          <span className="w-14 shrink-0 text-dust">{s.ms} ms</span><span className="text-star/90"><b className="text-ice">{s.step}</b> {s.detail}</span>
        </motion.div>
      ))}
    </div>
  )
}

function Connectors() {
  const d = useApi<any>(['truth-conn'], '/api/truth/connectors')
  const [runs, setRuns] = useState<Record<string, any>>({})
  const sync = useMutation({
    mutationFn: (id: string) => api(`/api/truth/sync/${id}`, { method: 'POST' }),
    onSuccess: (r: any) => { setRuns((x) => ({ ...x, [r.connector]: r })); d.refetch() },
  })
  if (!d.data) return <Loading rows={5} />
  const groups = [...new Set<string>(d.data.connectors.map((c: any) => c.group))]
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 text-xs">
        {Object.entries(STATUS).map(([k, s]) => (
          <span key={k} title={s.tip} className={`rounded-full px-2.5 py-1 ${s.cls}`}><b className="num">{d.data.counts[k]}</b> {s.label} <span className="opacity-70">· {s.tip.toLowerCase()}</span></span>
        ))}
      </div>
      {groups.map((g) => (
        <div key={g}>
          <p className="label mb-2">{g}</p>
          <div className="grid gap-3 lg:grid-cols-2">
            {d.data.connectors.filter((c: any) => c.group === g).map((c: any) => (
              <div key={c.id} className="rounded-2xl border border-star/[0.07] bg-star/[0.02] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-star">{c.name}</p>
                    <p className="mt-0.5 text-[11px] text-dust">{c.cadence} · {c.records.toLocaleString('en-IN')} records · last sync {new Date(c.last_sync).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                  <span title={STATUS[c.status].tip} className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-star/75">{c.method}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {c.entities.map((x: string) => <span key={x} className="rounded-full bg-star/[0.05] px-2 py-0.5 text-[10px] text-dust">{x}</span>)}
                  <button onClick={() => sync.mutate(c.id)} disabled={sync.isPending && sync.variables === c.id}
                    className="ml-auto flex items-center gap-1.5 rounded-full border border-polaris/40 px-3 py-1 text-[11px] font-semibold text-polaris transition-colors hover:bg-polaris/10 disabled:opacity-50">
                    <Play className="size-3 fill-current" />{sync.isPending && sync.variables === c.id ? 'Syncing…' : 'Sync now'}
                  </button>
                </div>
                {runs[c.id] && <RunLog run={runs[c.id]} />}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── resolver playground ─────────────────────────────────────────────────────────────────────────────────
const TRY = ['B.S.N.L. Odisha Circle', 'food corp of india depot', 'RELIANCE DIGITAL RETAIL', 'Honeywel intl', 'Navkar Digital Solutions']
function Resolver() {
  const [q, setQ] = useState(TRY[0])
  const r = useMutation({ mutationFn: (name: string) => api('/api/truth/resolve', { method: 'POST', json: { name } }) })
  useEffect(() => { r.mutate(TRY[0]) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const x: any = r.data
  const tone = x?.decision === 'auto-match' ? 'text-good' : x?.decision === 'steward review' ? 'text-caution' : 'text-ice'
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 1) r.mutate(q.trim()) }} className="flex gap-2">
        <label className="sr-only" htmlFor="gt-q">Counterparty name as keyed</label>
        <input id="gt-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={120}
          className="min-w-0 flex-1 rounded-full border border-star/10 bg-star/[0.03] px-4 py-2 text-sm text-star outline-none focus:border-polaris/50" />
        <button className="btn-polaris flex items-center gap-1.5 rounded-full px-4 py-2 text-sm"><ScanSearch className="size-4" />Resolve</button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {TRY.map((t) => <button key={t} onClick={() => { setQ(t); r.mutate(t) }} className="rounded-full bg-star/[0.04] px-2.5 py-1 text-[11px] text-dust hover:text-star">{t}</button>)}
      </div>
      <AnimatePresence mode="wait">
        {x && (
          <motion.div key={x.raw} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4">
            <p className="text-sm text-star/85">“{x.raw}” → <b className={tone}>{x.decision}</b>{x.decision !== 'new entity' && <> as <b className="text-star">{x.name}</b></>}</p>
            <div className="mt-3 space-y-2">
              {x.candidates.map((c: any, i: number) => (
                <div key={c.entity} className="grid grid-cols-[minmax(0,1fr)_120px_44px] items-center gap-3 text-xs">
                  <span className={`truncate ${i === 0 ? 'text-star' : 'text-dust'}`}>{c.name} <span className="font-mono text-[10px] text-dust">· {c.rule}</span></span>
                  <div className="relative h-1.5 rounded-full bg-star/[0.06]">
                    <motion.div className="h-full rounded-full" style={{ background: c.score >= 0.86 ? '#5fddb8' : c.score >= 0.72 ? '#ffb45e' : '#8fb8ff' }} initial={{ width: 0 }} animate={{ width: `${c.score * 100}%` }} transition={{ duration: 0.6, ease: EASE }} />
                    <span className="absolute -top-1 h-3.5 w-px bg-star/50" style={{ left: '86%' }} title="auto-match threshold" />
                    <span className="absolute -top-1 h-3.5 w-px bg-star/25" style={{ left: '72%' }} title="review threshold" />
                  </div>
                  <span className="num text-right">{c.score.toFixed(2)}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-dust">Acronyms and dotted forms are folded (B.S.N.L. → BSNL); legal suffixes are dropped; a match must share at least one distinctive word, so “Digital Solutions” alone never merges two companies. ≥ 0.86 auto-match · 0.72–0.86 steward review · below: a new entity.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── page ────────────────────────────────────────────────────────────────────────────────────────────────
export default function GroundTruth() {
  const o = useApi<any>(['truth-overview'], '/api/truth/overview')
  const ents = useApi<any[]>(['truth-entities'], '/api/truth/entities')
  const [sel, setSel] = useState('bsnl')
  const [role, setRole] = useState<string>('all')
  const x = o.data
  const q = x?.financials.quarters
  const quarters = useMemo(() => q ? q.labels.map((l: string, i: number) => ({ q: l, EB: q.EB[i], FMSG: q.FMSG[i], FMCT: q.FMCT[i] + q.FMEG[i] })) : [], [q])
  const annual = useMemo(() => x ? x.financials.annual.years.map((y: string, i: number) => ({ y, income: x.financials.annual.income[i], pat: x.financials.annual.pat[i] })) : [], [x])
  if (!x || !ents.data) return <Page kicker="Model the data · ground truth" title="Real companies, real sources"><Loading rows={8} /></Page>
  const src = (id: string) => x.sources.find((s: any) => s.id === id)
  const list = ents.data.filter((e) => role === 'all' || e.role === role)
  return (
    <Page kicker="Model the data · ground truth" title={<>Real companies, <em className="serif font-normal text-polaris">real sources</em></>}>
      <p className="-mt-3 max-w-3xl text-sm leading-relaxed text-star/75">
        Every company on this page has a disclosed relationship with Creative Newtech, and every fact links to the filing or report it came from.
        The 600-partner transaction network behind the rest of Constella is synthetic, calibrated to these disclosures, because CNL does not publish customer-level data.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">{Object.keys(PROV).map((k) => <Prov key={k} kind={k} />)}</div>

      {/* disclosed profile */}
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        {[
          { l: 'FY25 revenue', v: cr(x.financials.fy25.revenue_ops), s: 'deck_q1fy26' },
          { l: 'FY25 EBITDA', v: cr(x.financials.fy25.ebitda), sub: `${pct(x.financials.fy25.ebitda_margin, 1)} margin`, s: 'deck_q1fy26' },
          { l: 'FY25 PAT', v: cr(x.financials.fy25.pat), s: 'deck_q1fy26' },
          { l: 'H1 FY27 PAT', v: cr(x.financials.h1fy27.pat), sub: `+${pct(x.financials.h1fy27.pat_growth, 1)} YoY`, s: 'h1fy27' },
          ...x.profile.facts.slice(0, 4).map((f: any) => ({ l: f.label, v: f.value, s: f.src })),
        ].map((k: any) => (
          <a key={k.l} href={src(k.s)?.url} target="_blank" rel="noreferrer noopener" className="pane lift group block p-3.5">
            <p className="label">{k.l}</p>
            <p className="num mt-1.5 text-lg font-semibold tracking-[-0.03em] text-star">{k.v}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-dust">{k.sub ?? src(k.s)?.publisher.split(' (')[0]}<ExternalLink className="size-2.5 opacity-0 transition-opacity group-hover:opacity-100" /></p>
          </a>
        ))}
      </div>

      {/* relationships */}
      <Card className="mt-4" title={<>Who CNL actually <em className="serif text-polaris">works with</em></>}
        sub={`${x.entities.total} named relationships from filings · disclosed order book ${cr(x.entities.disclosed_order_book_cr)} · click a star`}
        right={<div className="flex flex-wrap gap-1">{['all', ...Object.keys(ROLE)].map((r) => (
          <button key={r} onClick={() => setRole(r)} className={`rounded-full px-2.5 py-1 text-[11px] ${role === r ? 'bg-polaris text-void' : 'bg-star/[0.04] text-dust hover:text-star'}`}>{r === 'all' ? 'All' : ROLE[r].label}</button>
        ))}</div>}>
        <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr]">
          <Constellation entities={list} sel={sel} onSel={setSel} />
          <div className="max-h-[470px] space-y-1.5 overflow-y-auto pr-1">
            {list.map((e) => (
              <button key={e.id} onClick={() => setSel(e.id)}
                className={`w-full rounded-2xl border p-3 text-left transition-colors ${sel === e.id ? 'border-polaris/50 bg-polaris/[0.07]' : 'border-star/[0.06] bg-star/[0.02] hover:border-star/15'}`}>
                <div className="flex items-center gap-2">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: ROLE[e.role].color, boxShadow: `0 0 8px ${ROLE[e.role].color}` }} />
                  <span className="truncate text-sm font-semibold text-star">{e.name}</span>
                  <span className="num ml-auto shrink-0 text-xs text-polaris">{e.headline_value_cr ? cr(e.headline_value_cr) : e.value_label}</span>
                </div>
                <p className="mt-1 truncate text-[11.5px] text-dust">{e.latest.date ? `${e.latest.date} · ` : ''}{e.latest.title}</p>
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card className="mt-4" title="Relationship dossier" sub="Disclosed facts on the left, Constella's proposals on the right, and the raw record each source system would hand over">
        <EntityDetail id={sel} />
      </Card>

      {/* calibration */}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <Card title="Reported segment revenue, by quarter" sub="₹ crore · FMEG folded into FMCT · source: Q1 FY26 investor deck" right={<Prov kind="public" />}>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={quarters}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="q" tick={{ fill: CHART.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: CHART.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip formatter={(v: any) => `₹${Number(v).toFixed(2)} Cr`} />
                <RBar dataKey="EB" stackId="a" fill={DIV_COLORS_MAP.EB} name="Enterprise Business" />
                <RBar dataKey="FMSG" stackId="a" fill={DIV_COLORS_MAP.FMSG} name="FMSG" />
                <RBar dataKey="FMCT" stackId="a" fill={DIV_COLORS_MAP.FMCT} name="FMCT + FMEG" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Is the synthetic network shaped like CNL?" sub="Last-12-month product revenue mix in the synthetic network vs FY25 as reported" right={<ShieldCheck className="size-4 text-good" />}>
          <div className="space-y-3.5">
            {x.calibration.rows.map((r: any) => (
              <div key={r.segment}>
                <div className="mb-1 flex items-baseline justify-between text-sm"><span className="flex items-center gap-2"><DivDot div={r.segment} />{r.name}</span>
                  <span className={`num text-xs ${Math.abs(r.gap_pts) <= 5 ? 'text-good' : 'text-caution'}`}>{r.gap_pts > 0 ? '+' : ''}{r.gap_pts} pts</span></div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2"><div className="h-2 rounded-full bg-good/80" style={{ width: `${r.reported * 100}%` }} /><span className="num text-[10.5px] text-dust">{pct(r.reported, 1)} reported</span></div>
                  <div className="flex items-center gap-2"><div className="h-2 rounded-full bg-ice/70" style={{ width: `${r.synthetic * 100}%` }} /><span className="num text-[10.5px] text-dust">{pct(r.synthetic, 1)} synthetic</span></div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-dust">
            EB and FMCT sit within a few points. FMSG is under-weighted because the prototype moves Honeywell consumer lines into their own HON division
            ({pct(x.calibration.hon_share_synthetic, 1)} of synthetic product revenue), while filings report them inside the segments. The network is a
            {' '}{x.network.synthetic_partners}-partner sample of CNL's {x.network.real_partners.toLocaleString('en-IN')}+ ({pct(x.network.sample_ratio, 0)}).
          </p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1.2fr]">
        <Card title="Seven years of growth" sub="Total income (bars) and PAT (line), ₹ crore, consolidated" right={<Prov kind="public" />}>
          <div className="h-56">
            <ResponsiveContainer>
              <ComposedChart data={annual}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="y" tick={{ fill: CHART.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="a" tick={{ fill: CHART.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                <YAxis yAxisId="b" orientation="right" tick={{ fill: CHART.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
                <Tooltip formatter={(v: any) => `₹${Number(v).toFixed(2)} Cr`} />
                <RBar yAxisId="a" dataKey="income" fill="#7c9bff" fillOpacity={0.55} radius={[6, 6, 0, 0]} name="Total income" />
                <Line yAxisId="b" dataKey="pat" stroke="#f6c66b" strokeWidth={2.5} dot={{ r: 3, fill: '#f6c66b' }} name="PAT" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="How the prototype's divisions map to reported segments" sub="Five working divisions, four reported segments">
          <div className="space-y-2">
            {x.division_map.map((m: any) => (
              <div key={m.division} className="grid grid-cols-[64px_120px_1fr] items-start gap-3 text-xs">
                <DivDot div={m.division} label />
                <span className="text-star/85">{m.segment}</span>
                <span className="leading-relaxed text-dust">{m.note}</span>
              </div>
            ))}
          </div>
          <p className="label mb-2 mt-4">Brand principals named in the Q1 FY26 deck</p>
          <div className="space-y-1.5">
            {Object.entries(x.brands).map(([seg, bs]: any) => (
              <div key={seg} className="flex flex-wrap items-center gap-1">
                <span className="w-24 shrink-0 font-mono text-[10px] uppercase tracking-wider text-dust">{seg}</span>
                {bs.map((b: string) => <span key={b} className="rounded-full bg-star/[0.04] px-2 py-0.5 text-[10.5px] text-star/80">{b}</span>)}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* sources */}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card title={<>Where the data <em className="serif text-polaris">comes from</em></>} sub="Every feed, how certain it is that CNL has it, and a live sync you can run">
          <Connectors />
        </Card>
        <div className="space-y-4">
          <Card title="Try the resolver" sub="Type a counterparty the way a clerk would key it">
            <Resolver />
          </Card>
          <Card title="What is not public" sub="Stated plainly, so nobody mistakes an assumption for a fact">
            <ul className="space-y-2 text-xs leading-relaxed text-star/80">
              <li><b className="text-star">CNL's ERP.</b> Not disclosed. Constella ships adapters for SAP Business One, Tally Prime, Zoho Books and sheet upload; the GST e-invoice feed works whichever one CNL runs.</li>
              <li><b className="text-star">Internal dashboards.</b> Not disclosed. The source-native records above show each system's real field names, not a copy of any screen.</li>
              <li><b className="text-star">Customer-level revenue.</b> Not disclosed. Order values here are from filings; everything per-partner elsewhere is synthetic.</li>
            </ul>
            <Reasoning how="Public facts are taken only from CNL's own investor deck and exchange filings, or press reports of those filings; a single-source detail is flagged in its text." why="PS1 asks for a model of the data that would survive contact with CNL's real systems. Separating what is known from what is assumed is what makes the rest credible." />
          </Card>
        </div>
      </div>
      <p className="mt-6 text-[11px] text-dust">Sources: {x.sources.map((s: any, i: number) => <span key={s.id}>{i ? ' · ' : ''}<a className="underline decoration-star/20 hover:text-polaris" href={s.url} target="_blank" rel="noreferrer noopener">{s.publisher}, {s.date}</a></span>)}</p>
    </Page>
  )
}
