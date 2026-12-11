import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, EyeOff, Minus, Sparkles, Square, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { createPortal } from 'react-dom'
import { inr, pct } from '@/lib/format'
import { EASE } from '../motion'
import { useApi } from '../kit'
import { useLens, type Lens, type LensKey } from './store'

/* ------------------------------------------------------------------ the classic-desktop frame */

const FONT = 'Tahoma, "Segoe UI", Verdana, sans-serif'
const cell = 'border-b border-r border-[#c0c0c0] px-2 py-[3px] whitespace-nowrap'

function Window({ title, menu = ['File', 'Edit', 'View', 'Reports', 'Window', 'Help'], status, children, delay = 0 }: { title: string; menu?: string[]; status: string; children: ReactNode; delay?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35 }}
      className="overflow-hidden rounded-[3px] border border-[#808080] bg-[#d4d0c8] text-[12px] text-[#000000] shadow-[0_18px_50px_-20px_#000]" style={{ fontFamily: FONT }}>
      <div className="flex items-center justify-between bg-gradient-to-r from-[#0a246a] to-[#a6caf0] px-2 py-[3px] text-[12px] font-bold text-[#ffffff]">
        <span className="truncate">{title}</span>
        <span className="flex gap-[2px]">{[Minus, Square, X].map((I, i) => <span key={i} className="grid size-[16px] place-items-center border border-[#ffffff]/80 bg-[#d4d0c8] text-[#000000]"><I className="size-2.5" strokeWidth={3} /></span>)}</span>
      </div>
      <div className="flex gap-3 border-b border-[#808080] px-2 py-[2px]">{menu.map((m) => <span key={m}><u>{m[0]}</u>{m.slice(1)}</span>)}</div>
      <div className="max-h-[60vh] overflow-auto bg-[#ffffff]">{children}</div>
      <div className="flex justify-between border-t border-[#ffffff] px-2 py-[2px] text-[11px] text-[#333]"><span>{status}</span><span>NUM</span></div>
    </motion.div>
  )
}

function Grid({ cols, rows, align = [] }: { cols: string[]; rows: (string | number | null | undefined)[][]; align?: ('r' | 'l')[] }) {
  const letters = 'ABCDEFGHIJKLMNOP'
  return (
    <table className="w-full border-collapse text-[12px]">
      <thead>
        <tr className="bg-[#ece9d8] text-center text-[11px] text-[#555]"><th className={`${cell} w-8`} />{cols.map((_, i) => <th key={i} className={cell}>{letters[i]}</th>)}</tr>
        <tr className="bg-[#f3f3f3] font-bold"><td className={`${cell} bg-[#ece9d8] text-center text-[11px] text-[#555]`}>1</td>{cols.map((c, i) => <td key={c} className={`${cell} ${align[i] === 'r' ? 'text-right' : ''}`}>{c}</td>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, j) => (
          <tr key={j} className="bg-[#ffffff] text-[#000000] hover:bg-[#316ac5] hover:text-[#ffffff]">
            <td className={`${cell} bg-[#ece9d8] text-center text-[11px] text-[#555]`}>{j + 2}</td>
            {r.map((v, i) => <td key={i} className={`${cell} ${align[i] === 'r' ? 'text-right tabular-nums' : ''}`}>{v ?? ''}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const n = (v: number | null | undefined) => (v == null ? '' : Math.round(v).toLocaleString('en-IN'))
const d = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-') : '')

/* ------------------------------------------------------------------ what each "before" cannot do, and what "after" adds */

type Copy = { cant: string[]; gains: (a: any, x: any) => [string, string][]; steps: (a: any, x: any) => string[] }
const COPY: Record<LensKey, Copy> = {
  inbox: {
    cant: ['Sorted A to Z, not by value or urgency', 'Shows what was invoiced, never what to sell next', "Other divisions' sales to the same partner are invisible", 'No owner and no deadline, so a lead can sit for weeks'],
    gains: (a) => [[String(a.actions), 'ranked actions'], [inr(a.top10_value), 'in the top 10'], [String(a.escalated), 'escalated on SLA']],
    steps: (a, x) => [`Reading 4 ERPs and the CRM`, `Resolving ${x.total} customers to one record each`, `Scoring every partner on cross-sell, reorder and churn`, `Ranking ${a.actions} actions by cost of delay`],
  },
  accounts: {
    cant: ['One partner appears once per division, under different spellings', 'Many rows have no GSTIN, so nothing can be joined', 'No total spend, no wallet, no whitespace', 'Nothing says which partner to call first'],
    gains: (a) => [[String(a.records), 'ERP rows'], [String(a.partners), 'real partners'], [String(a.duplicates), 'duplicates merged']],
    steps: (a) => [`Reading ${a.records} records from 4 systems`, `Matching on GSTIN, phone, pincode and name`, `Merging ${a.duplicates} duplicates`, `Building ${a.partners} account twins`],
  },
  account: {
    cant: ['The same partner sits under a different name in each ledger', 'Each division sees only its own invoices', 'Nobody knows the total spend or the wallet left', 'Categories the partner never bought from CNL stay invisible'],
    gains: (a) => [[inr(a.spend_12m), 'spend, 12 months'], [pct(a.share, 1), 'share of wallet'], [String(a.whitespace), 'whitespace categories']],
    steps: (a, x) => [`Joining ${x.ledgers?.length ?? 0} ledgers into one twin`, `12-month spend across divisions: ${inr(a.spend_12m)}`, `Estimating the tech wallet: ${inr(a.wallet)}`, `Finding ${a.whitespace} categories they buy elsewhere`],
  },
  command: {
    cant: ['Compiled after month-end, so it only shows the past', 'Revenue only: no pipeline, no stalled deals', 'No view of which deal is stuck, or with whom', 'Stalled deals are found too late to save'],
    gains: (a) => [[String(a.open), 'open deals live'], [inr(a.open_value), 'pipeline'], [String(a.stalled), 'escalated on SLA']],
    steps: (a) => [`Streaming deals instead of waiting for month-end`, `${a.open} open deals worth ${inr(a.open_value)}`, `Flagging ${a.stalled} deals past their SLA`, `Ranking escalations by value at risk`],
  },
  data: {
    cant: ['Four systems, four spellings of the same partner', 'GSTIN missing on many rows', 'No link between records, so no single customer view', 'Every report double-counts or misses partners'],
    gains: (a) => [[String(a.records), 'raw records'], [String(a.partners), 'golden records'], [String(a.auto), 'merged automatically']],
    steps: (a) => [`Fingerprinting ${a.records} records`, `Matching on GSTIN, phone, pincode and fuzzy name`, `${a.auto} merged automatically, the rest to review`, `${a.partners} golden records, one per partner`],
  },
  solutions: {
    cant: ['One price list per division, in separate files', 'A campus project means stitching them together by hand', 'No compatibility check, no installation, no AMC', 'No margin view across the bundle'],
    gains: (a) => [[String(a.templates), 'solution templates'], [String(a.skus), 'SKUs in one catalogue'], [String(a.divisions), 'divisions in one BOM']],
    steps: (a) => [`Loading ${a.skus} SKUs across ${a.divisions} divisions`, `${a.templates} solution templates`, `Checking compatibility and install rules`, `Pricing margin and annuity per bundle`],
  },
  partner: {
    cant: ['A different CNL person to call for each category', 'Quotes arrive as separate PDFs by email', 'No view of what CNL could supply next', 'Service, rebates and orders all chased by phone'],
    gains: (a) => [[String(a.contacts), 'CNL contact'], [String(a.proposals), 'proposals for you'], [inr(a.value), 'worth']],
    steps: (a) => [`One CNL owner instead of five`, `${a.proposals} proposals shaped for your projects`, `Worth ${inr(a.value)}`, `Quotes, service and rebates in one place`],
  },
}

/* ------------------------------------------------------------------ the views */

function Body({ k, x }: { k: LensKey; x: any }) {
  if (k === 'inbox') return (
    <Window title={`${x.system}`} status={`${x.rows.length} of ${x.total} customers · sorted by name · last refreshed at month-end`}>
      <Grid cols={['Customer', 'City', 'Last invoice', 'Last item', 'Amount (₹)', 'Outstanding (₹)', 'Credit days']} align={['l', 'l', 'l', 'l', 'r', 'r', 'r']}
        rows={x.rows.map((r: any) => [r.customer, r.city, d(r.last_invoice), r.last_item, n(r.last_amount), n(r.outstanding), r.credit_days])} />
    </Window>
  )
  if (k === 'accounts') return (
    <Window title={`Customer master — ${x.system}`} status={`${x.rows.length} of ${x.total} rows · one row per ERP record`}>
      <Grid cols={['Customer name (as typed)', 'Division', 'System', 'GSTIN', 'City', 'Phone']}
        rows={x.rows.map((r: any) => [r.name, r.division, r.system, r.gstin ?? '— blank —', r.city, r.phone ?? ''])} />
    </Window>
  )
  if (k === 'account') return (
    <div className="grid gap-4 2xl:grid-cols-2">
      {x.ledgers.map((l: any, i: number) => (
        <Window key={i} delay={i * 0.06} title={`${l.system} — Customer ledger: ${l.name}`} menu={['File', 'Edit', 'Ledger', 'Help']} status={`${l.division} · ${l.count} invoices · ₹${n(l.total)} lifetime`}>
          <div className="border-b border-[#c0c0c0] bg-[#fffbe6] px-2 py-1 text-[11px]">Name on file: <b>{l.name}</b> · GSTIN: {l.gstin ?? '— blank —'} · {l.city}</div>
          {l.duplicate
            ? <div className="px-3 py-4 text-[12px] text-[#a00000]">Duplicate master record in the same division. No invoices posted against it, but it shows up in every customer list and count.</div>
            : <Grid cols={['Date', 'Item', 'Qty', 'Amount (₹)']} align={['l', 'l', 'r', 'r']} rows={l.invoices.map((t: any) => [d(t.date), t.item, t.qty, n(t.amount)])} />}
        </Window>
      ))}
    </div>
  )
  if (k === 'command') return (
    <div className="grid gap-4 2xl:grid-cols-[1.6fr_1fr]">
      <Window title={`${x.system} — Sheet: Division x Month`} status="Compiled from 4 ERP exports · revenue in ₹">
        <Grid cols={['Month', ...x.divisions, 'Total']} align={['l', 'r', 'r', 'r', 'r', 'r', 'r']}
          rows={x.months.map((m: any) => [m.month, ...x.divisions.map((dv: string) => n(m[dv])), n(x.divisions.reduce((s: number, dv: string) => s + m[dv], 0))])} />
      </Window>
      <div className="grid gap-4">
        <Window title="Sheet: Region" menu={['File', 'Edit', 'View']} status="Last 6 closed months" delay={0.08}>
          <Grid cols={['Region', 'Revenue (₹)']} align={['l', 'r']} rows={x.regions.map((r: any) => [r.region, n(r.revenue)])} />
        </Window>
        <Window title="Sheet: Top 10 customers" menu={['File', 'Edit', 'View']} status="Last 6 closed months" delay={0.14}>
          <Grid cols={['Customer', 'Revenue (₹)']} align={['l', 'r']} rows={x.top.map((r: any) => [r.customer, n(r.revenue)])} />
        </Window>
      </div>
    </div>
  )
  if (k === 'data') return (
    <Window title={`Raw customer records — ${x.system}`} status={`${x.rows.length} of ${x.total} rows · ${Object.entries(x.by_system).map(([s, c]) => `${s} ${c}`).join(' · ')}`}>
      <Grid cols={['System', 'Division', 'Customer name (as typed)', 'GSTIN', 'Phone', 'Pincode', 'City']}
        rows={x.rows.map((r: any) => [r.system, r.division, r.name, r.gstin ?? '— blank —', r.phone ?? '', r.pincode ?? '', r.city ?? ''])} />
    </Window>
  )
  if (k === 'solutions') return (
    <div className="grid gap-4 min-[1700px]:grid-cols-2">
      {x.lists.map((l: any, i: number) => (
        <Window key={l.division} delay={i * 0.06} title={`PriceList_${l.division.replace(/ /g, '')}_Q3.xlsx`} menu={['File', 'Edit', 'View']} status={`${l.count} SKUs · ask the ${l.division} desk for stock`}>
          <Grid cols={['SKU', 'Item', 'Price (₹)']} align={['l', 'l', 'r']} rows={l.items.map((p: any) => [p.sku, p.name, n(p.price)])} />
        </Window>
      ))}
    </div>
  )
  return (
    <div className="grid gap-4 2xl:grid-cols-[1fr_1.3fr]">
      <Window title="Contacts — who to call at CNL" menu={['File', 'Edit', 'View']} status={`${x.contacts.length} people for ${x.contacts.length} categories`}>
        <Grid cols={['Category', 'Contact', 'How', 'Quote']} rows={x.contacts.map((c: any) => [c.division, c.contact, c.via, c.quote])} />
      </Window>
      <Window title={`Inbox — invoices from Creative Newtech (${x.name})`} menu={['File', 'Edit', 'View', 'Message']} status="Invoices and quotes arrive by email, one division at a time" delay={0.08}>
        <Grid cols={['Date', 'From', 'Item', 'Amount (₹)']} align={['l', 'l', 'l', 'r']} rows={x.invoices.map((t: any) => [d(t.date), `CNL ${t.division}`, t.item, n(t.amount)])} />
      </Window>
    </div>
  )
}

export function LegacyView({ lens }: { lens: Lens }) {
  const q = useApi<any>(['legacy', lens.api], lens.api)
  const set = useLens((s) => s.set)
  const c = COPY[lens.key]
  return (
    <div className="mx-auto w-full max-w-[1920px] px-4 pb-28 pt-5 md:px-8 md:pt-7">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-dust"><EyeOff className="size-3.5" />Without Constella · {lens.today}</p>
          <h1 className="display mt-2 text-[clamp(1.8rem,3vw,2.6rem)] text-star/80">How this looks <em className="serif font-normal text-dust">today</em></h1>
          <p className="mt-1 max-w-2xl text-sm text-dust">The same records Constella uses, shown the way CNL's own tools show them: separate, unranked and after the fact.</p>
        </div>
      </div>
      {q.isLoading || !q.data ? (
        <div className="grid h-72 place-items-center rounded-xl border border-star/10 text-sm text-dust">{q.isError ? 'This view is not available for your seat.' : 'Opening the export…'}</div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
          <div className="min-w-0 [filter:saturate(0.85)]"><Body k={lens.key} x={q.data} /></div>
          <motion.aside initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25, duration: 0.5, ease: EASE }} className="grid content-start gap-4">
            <div className="rounded-2xl border border-alert/20 bg-alert/[0.04] p-5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-alert">What this view can't tell you</p>
              <ul className="mt-3 grid gap-2.5">{c.cant.map((t) => <li key={t} className="flex gap-2 text-sm text-star/85"><X className="mt-0.5 size-4 shrink-0 text-alert" />{t}</li>)}</ul>
            </div>
            <div className="rounded-2xl border border-polaris/25 bg-polaris/[0.05] p-5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris">Same data, with Constella</p>
              <div className="mt-3 grid grid-cols-3 gap-2">{c.gains(q.data.after, q.data).map(([v, l]) => <div key={l}><div className="num whitespace-nowrap text-[15px] font-bold text-star">{v}</div><div className="text-[11px] leading-tight text-dust">{l}</div></div>)}</div>
              <button onClick={() => set('with')} className="btn-polaris mt-4 flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm"><Sparkles className="size-4" />Switch on Constella<ArrowRight className="size-4" /></button>
            </div>
          </motion.aside>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ the switch */

export function LensToggle({ lens }: { lens: Lens }) {
  const { mode, set } = useLens()
  const qc = useQueryClient()
  const warm = () => qc.prefetchQuery({ queryKey: ['legacy', lens.api], queryFn: () => api(lens.api), staleTime: 60_000 })
  return (
    <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, ease: EASE }}
      className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-full border border-star/15 bg-[#0a0d22]/90 p-1 shadow-[0_20px_60px_-20px_#000,0_0_40px_-25px_#f6c66b] backdrop-blur-xl" role="radiogroup" aria-label="Before and after" onMouseEnter={warm} onFocus={warm}>
      <div className="relative flex items-center">
        {(['without', 'with'] as const).map((m) => (
          <button key={m} role="radio" aria-checked={mode === m} onClick={() => set(m)}
            className={`relative z-10 flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${mode === m ? (m === 'with' ? 'text-void' : 'text-star') : 'text-dust hover:text-star'}`}>
            {mode === m && <motion.span layoutId="lens-pill" className={`absolute inset-0 -z-10 rounded-full ${m === 'with' ? 'bg-polaris shadow-[0_0_24px_#f6c66b80]' : 'bg-[#3a3f55]'}`} transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
            {m === 'with' ? <Sparkles className="size-3.5" /> : <EyeOff className="size-3.5" />}
            {m === 'with' ? `With Constella · ${lens.screen}` : `Without · ${lens.today}`}
          </button>
        ))}
      </div>
    </motion.div>
  )
}

/** The switch-on transition: a scan sweeps the old view while Constella's steps tick through, then the new screen blooms in. */
export function LensReveal({ lens, onDone }: { lens: Lens; onDone: () => void }) {
  const q = useApi<any>(['legacy', lens.api], lens.api)
  const steps = q.data ? COPY[lens.key].steps(q.data.after, q.data) : ['Reading the source systems', 'Resolving partners', 'Scoring opportunities', 'Ranking actions']
  const [k, setK] = useState(0)
  useEffect(() => {
    const ts = steps.map((_, i) => setTimeout(() => setK(i + 1), 280 + i * 330))
    const end = setTimeout(onDone, 280 + steps.length * 330 + 420)
    return () => { ts.forEach(clearTimeout); clearTimeout(end) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <motion.div className="fixed inset-0 z-[85] grid place-items-center overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, filter: 'blur(10px)' }} transition={{ duration: 0.35 }}>
      <div className="absolute inset-0 bg-[#05061a]/85 backdrop-blur-[6px]" />
      <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(#f6c66b14_1px,transparent_1px),linear-gradient(90deg,#f6c66b14_1px,transparent_1px)] [background-size:44px_44px]" />
      <motion.div className="absolute inset-x-0 h-40 bg-gradient-to-b from-transparent via-polaris/25 to-transparent" initial={{ top: '-20%' }} animate={{ top: '110%' }} transition={{ duration: 1.6, ease: 'easeInOut' }} />
      <motion.div className="absolute inset-x-0 h-px bg-polaris shadow-[0_0_24px_4px_#f6c66b]" initial={{ top: '-2%' }} animate={{ top: '102%' }} transition={{ duration: 1.6, ease: 'easeInOut' }} />
      <div className="relative w-[min(92vw,520px)]">
        <div className="flex items-center gap-3">
          <span className="relative grid size-11 place-items-center">
            <motion.span className="absolute inset-0 rounded-full border-2 border-polaris/30 border-t-polaris" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }} />
            <Sparkles className="size-4 text-polaris" />
          </span>
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.24em] text-polaris">Switching on Constella</p>
            <p className="display text-2xl text-star">{lens.today} <span className="text-dust">→</span> <em className="serif font-normal text-polaris">{lens.screen}</em></p>
          </div>
        </div>
        <ul className="mt-6 grid gap-2.5">
          {steps.map((s, i) => (
            <motion.li key={s} initial={{ opacity: 0, x: -10 }} animate={{ opacity: k > i ? 1 : k === i ? 0.55 : 0.15, x: 0 }} transition={{ duration: 0.3 }}
              className="flex items-center gap-3 rounded-xl border border-star/[0.07] bg-star/[0.03] px-3.5 py-2.5 text-sm text-star">
              <span className={`grid size-5 place-items-center rounded-full ${k > i ? 'bg-good text-void' : 'border border-star/20'}`}>{k > i && <Check className="size-3" strokeWidth={3} />}</span>
              {s}
            </motion.li>
          ))}
        </ul>
        <div className="mt-5 h-1 overflow-hidden rounded-full bg-star/10"><motion.div className="h-full bg-gradient-to-r from-polaris to-[#ffd58a]" initial={{ width: 0 }} animate={{ width: `${(k / steps.length) * 100}%` }} /></div>
      </div>
    </motion.div>,
    document.body,
  )
}

export { AnimatePresence }
