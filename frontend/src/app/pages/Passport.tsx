import { ArrowLeft, Link2, Printer } from 'lucide-react'
import { motion } from 'motion/react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Spectrum } from '@/components/Spectrum'
import { inr, pct, titleCase } from '@/lib/format'
import { Loading, Page, useApi } from '../kit'

/** A constellation drawn from the partner's own numbers, so every partner gets a unique, stable mark. */
function Sigil({ seed, genes }: { seed: number; genes: any[] }) {
  const pts = genes.filter((g) => g.has).slice(0, 9).map((g, i) => {
    const h = (seed * 2654435761 + i * 97 + g.category.length * 31) >>> 0
    return [20 + (h % 160), 20 + ((h >> 8) % 120)] as const
  })
  const all = pts.length >= 2 ? pts : [[40, 60], [100, 40], [160, 90]] as const
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      <motion.polyline points={all.map((p) => p.join(',')).join(' ')} fill="none" stroke="#f6c66b" strokeOpacity="0.55" strokeWidth="1" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6 }} />
      {all.map(([x, y], i) => <motion.path key={i} d={`M${x},${y - 6} C${x + 0.5},${y - 1} ${x + 1},${y - 0.5} ${x + 6},${y} C${x + 1},${y + 0.5} ${x + 0.5},${y + 1} ${x},${y + 6} C${x - 0.5},${y + 1} ${x - 1},${y + 0.5} ${x - 6},${y} C${x - 1},${y - 0.5} ${x - 0.5},${y - 1} ${x},${y - 6}Z`} fill={i === 0 ? '#f6c66b' : '#ece4d6'} initial={{ scale: 0 }} animate={{ scale: 1 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} transition={{ delay: 0.3 + i * 0.12 }} />)}
    </svg>
  )
}

export default function Passport() {
  const { id } = useParams()
  const t = useApi<any>(['twin', id], `/api/accounts/${id}`).data
  const dna = useApi<any>(['dna', id], `/api/atlas/dna/${id}`).data
  if (!t || !dna) return <Page title="Partner passport"><Loading rows={8} /></Page>
  const a = t.account
  const total = t.divisions.reduce((s: number, x: any) => s + x.spend, 0) || 1
  const shares = Object.fromEntries(t.divisions.filter((x: any) => x.spend > 0).map((x: any) => [x.code, x.spend / total]))
  const top = [...(t.opportunities ?? [])].sort((x: any, y: any) => (y.score ?? 0) - (x.score ?? 0))[0]
  const no = `CNL-${String(a.id).padStart(5, '0')}-${(a.gstin ?? '').slice(0, 2)}`
  return (
    <Page kicker={<Link to={`/app/accounts/${a.id}`} className="flex items-center gap-1 hover:text-polaris print:hidden"><ArrowLeft className="size-3" />Back to the twin</Link>} title="Partner passport"
      actions={<div className="flex gap-2 print:hidden">
        <button onClick={() => { navigator.clipboard?.writeText(location.href); toast.success('Link copied') }} className="btn-ghost flex items-center gap-1.5 rounded-full px-3 py-2 text-xs"><Link2 className="size-3.5" />Copy link</button>
        <button onClick={() => window.print()} className="btn-polaris flex items-center gap-1.5 rounded-full px-3 py-2 text-xs text-void"><Printer className="size-3.5" />Print</button>
      </div>}>
      <motion.article initial={{ opacity: 0, y: 20, rotateX: 8 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }}
        className="relative mx-auto max-w-4xl overflow-hidden rounded-[28px] border border-polaris/30 p-0 shadow-[0_40px_100px_-40px_rgba(246,198,107,0.35)]"
        style={{ background: 'radial-gradient(120% 90% at 100% 0%, #2a2350 0%, transparent 55%), radial-gradient(90% 80% at 0% 100%, #102a3a 0%, transparent 55%), linear-gradient(160deg,#121634,#0a0c22)' }}>
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'repeating-linear-gradient(45deg,#ece4d6 0 1px,transparent 1px 9px)' }} />
        <div className="relative grid md:grid-cols-[1fr_260px]">
          <div className="p-7">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-dust">
              <span>Creative Newtech · Partner passport</span><span className="text-polaris">{no}</span>
            </div>
            <h2 className="display mt-5 text-4xl font-semibold tracking-tight md:text-5xl">{a.name}</h2>
            <p className="mt-2 text-sm text-dust">{titleCase(a.type)} · {titleCase(a.vertical)} · {a.city}, {a.region} · <span className="capitalize">{a.tier}</span></p>
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
              {[['Bought from CNL', inr(a.spend_12m ?? total)], ['Share of wallet', pct(a.wallet_share ?? 0, 1)], ['Credit free', inr(Math.max(0, (a.credit_limit ?? 0) - (a.credit_used ?? 0)))], ['Pays in', `${a.avg_payment_days ?? '—'} days`]].map(([k, v], i) => (
                <motion.div key={k} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.07 }}>
                  <dt className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-dust">{k}</dt><dd className="num mt-1 text-xl text-star">{v}</dd>
                </motion.div>
              ))}
            </dl>
            <div className="mt-6"><p className="mb-2 font-mono text-[9.5px] uppercase tracking-[0.18em] text-dust">Spectrum · what it buys from each division</p><Spectrum shares={shares} /></div>
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-star/[0.08] bg-star/[0.02] p-4">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-dust">Genes</p>
                <p className="mt-1 text-2xl font-semibold">{dna.genes.filter((g: any) => g.has).length}<span className="text-base text-dust"> of {dna.genes.length} categories</span></p>
                <p className="mt-1 text-xs text-dust">Missing: {dna.missing.slice(0, 3).map((g: any) => g.label).join(', ') || 'none'}</p>
              </div>
              <div className="rounded-2xl border border-polaris/25 bg-polaris/[0.05] p-4">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-polaris">Next best move</p>
                <p className="mt-1 text-sm font-medium">{top?.title ?? 'No open opportunity'}</p>
                {top && <p className="num mt-1 text-xs text-dust">{inr(top.est_value)} · {pct(top.probability, 0)} likely</p>}
              </div>
            </div>
          </div>
          <div className="relative border-t border-dashed border-star/15 p-7 md:border-l md:border-t-0">
            <span aria-hidden className="absolute -left-3 -top-3 hidden size-6 rounded-full bg-sky md:block" /><span aria-hidden className="absolute -bottom-3 -left-3 hidden size-6 rounded-full bg-sky md:block" />
            <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-dust">Its constellation</p>
            <div className="mt-2 aspect-[5/4]"><Sigil seed={a.id} genes={dna.genes} /></div>
            <p className="mt-2 text-[11px] text-dust">Drawn from the categories it buys: no two partners share one.</p>
            <div className="mt-6 space-y-2 text-xs">
              <p className="flex justify-between"><span className="text-dust">GSTIN</span><span className="num">{a.gstin}</span></p>
              <p className="flex justify-between"><span className="text-dust">Data quality</span><span className="num">{pct(a.data_quality ?? 1, 0)}</span></p>
              <p className="flex justify-between"><span className="text-dust">Open deals</span><span className="num">{(t.opportunities ?? []).length}</span></p>
              <p className="flex justify-between"><span className="text-dust">Issued</span><span className="num">{new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span></p>
            </div>
            <div aria-hidden className="mt-6 flex h-10 items-end gap-[2px]">{Array.from({ length: 42 }).map((_, i) => <span key={i} className="flex-1 bg-star/70" style={{ height: `${30 + (((a.id + 3) * (i + 7) * 37) % 70)}%`, opacity: i % 3 ? 0.9 : 0.4 }} />)}</div>
          </div>
        </div>
      </motion.article>
      <p className="mx-auto mt-4 max-w-4xl text-center text-xs text-dust print:hidden">Synthetic demo data. Use it as a meeting handout: everything a rep needs about this partner on one page.</p>
    </Page>
  )
}
