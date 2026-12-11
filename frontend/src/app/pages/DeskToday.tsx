import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowRight, Check, CircleDot, Clock, Lock, MousePointerClick, Play, RotateCcw, Sparkles, X, AppWindow, Repeat2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode, type PointerEvent as RPE } from 'react'
import { Link } from 'react-router-dom'
import { inr, pct } from '@/lib/format'
import { EASE } from '../motion'
import { Loading, Page, useApi } from '../kit'

/**
 * CNL's desk today, simulated and fully clickable, for one real (synthetic-network) partner: an enquiry arrives by email,
 * and the rep has to find the partner's history in four systems, price the ask from division price lists, chase stock
 * on WhatsApp, get a discount by email and book the order in SAP. Every step costs simulated time. Then Constella runs
 * the same task on top of the same records, and the two runs are compared.
 */

type AppId = 'outlook' | 'sap' | 'tally' | 'zoho' | 'excel' | 'whatsapp'
type Win = { open: boolean; min: boolean; x: number; y: number; z: number }
type Desk = {
  account: { id: number; name: string; city: string; vertical: string; type: string }
  mail: { from: string; name: string; subject: string; needs: { category: string; label: string; qty: number }[] }
  ledgers: { division: string; system: string; name: string; gstin: string | null; city: string; invoices: { date: string; item: string; qty: number; amount: number }[]; count: number; total: number; duplicate?: boolean }[]
  products: { sku: string; name: string; brand: string; category: string; label: string; division: string; price: number }[]
  constella: {
    names: string[]; systems: string[]; divisions: { name: string; spend: number }[]; spend_12m: number; wallet: number; share: number
    credit_limit: number; credit_used: number; headroom: number; pay_days: number
    solution: { name: string; lines: { category: string; label: string; division: string; owned: boolean; qty: number; sku: string; name: string; price: number; margin: number }[] }
    opportunities: { title: string; value: number; kind: string; lead: string | null }[]; owner: string | null
  }
}

const APPS: Record<AppId, { name: string; sys?: string; color: string; glyph: string; w: number; h: number; x: number; y: number }> = {
  outlook: { name: 'Outlook', color: '#0f6cbd', glyph: 'O', w: 560, h: 360, x: 30, y: 24 },
  sap: { name: 'SAP Business One', sys: 'SAP Business One', color: '#1f4e79', glyph: 'S', w: 560, h: 380, x: 120, y: 60 },
  tally: { name: 'Tally Prime', sys: 'Tally Prime', color: '#2b6b6b', glyph: 'T', w: 520, h: 360, x: 220, y: 90 },
  zoho: { name: 'Zoho Books', sys: 'Zoho Books', color: '#d13b2f', glyph: 'Z', w: 520, h: 340, x: 300, y: 50 },
  excel: { name: 'Excel', sys: 'Excel sheet', color: '#217346', glyph: 'X', w: 640, h: 400, x: 160, y: 30 },
  whatsapp: { name: 'WhatsApp', color: '#128c7e', glyph: 'W', w: 360, h: 380, x: 600, y: 40 },
}
const FONT = '"Segoe UI", Tahoma, sans-serif'
const START = new Date('2026-12-07T10:00:00')
const clock = (m: number) => new Date(START.getTime() + m * 60000)
const span = (m: number) => { const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = Math.round(m % 60); return [d && `${d}d`, h && `${h}h`, `${mm}m`].filter(Boolean).join(' ') }
const rs = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/* ------------------------------------------------------------------ one window */

function Window({ id, w, focus, close, min, move, children, title }: { id: AppId; w: Win; focus: () => void; close: () => void; min: () => void; move: (x: number, y: number) => void; children: ReactNode; title: string }) {
  const a = APPS[id]
  const drag = useRef<{ dx: number; dy: number } | null>(null)
  const down = (e: RPE) => { focus(); drag.current = { dx: e.clientX - w.x, dy: e.clientY - w.y }; (e.target as HTMLElement).setPointerCapture(e.pointerId) }
  const mv = (e: RPE) => { if (drag.current) move(Math.max(-a.w + 80, e.clientX - drag.current.dx), Math.max(0, e.clientY - drag.current.dy)) }
  if (!w.open || w.min) return null
  return (
    <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.16 }} onPointerDown={focus}
      className="absolute flex flex-col overflow-hidden rounded-[6px] border border-[#00000055] bg-[#f3f3f3] text-[12px] text-[#1b1b1b] shadow-[0_18px_40px_-8px_#0009]"
      style={{ left: w.x, top: w.y, width: a.w, height: a.h, zIndex: w.z, fontFamily: FONT }}>
      <div onPointerDown={down} onPointerMove={mv} onPointerUp={() => (drag.current = null)} className="flex cursor-move select-none items-center gap-2 px-2.5 py-1.5 text-[12px] text-[#ffffff]" style={{ background: a.color }}>
        <span className="grid size-4 place-items-center rounded-[3px] bg-[#ffffff33] text-[10px] font-bold">{a.glyph}</span>
        <span className="flex-1 truncate">{title}</span>
        <button onPointerDown={(e) => e.stopPropagation()} onClick={min} className="grid size-5 place-items-center hover:bg-[#ffffff22]" aria-label="Minimise">–</button>
        <button onPointerDown={(e) => e.stopPropagation()} onClick={close} className="grid size-5 place-items-center hover:bg-[#e81123]" aria-label="Close"><X className="size-3" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </motion.div>
  )
}

const Btn = ({ children, onClick, tone = '#1f4e79', disabled }: { children: ReactNode; onClick: () => void; tone?: string; disabled?: boolean }) => (
  <button onClick={onClick} disabled={disabled} className="rounded-[3px] border px-2.5 py-1 text-[12px] font-semibold text-[#ffffff] disabled:opacity-40" style={{ background: tone, borderColor: tone }}>{children}</button>
)
const th = 'border-b border-[#d0d0d0] bg-[#e9e9e9] px-2 py-1 text-left font-semibold'
const td = 'border-b border-[#e3e3e3] px-2 py-1'

/* ------------------------------------------------------------------ the page */

export default function DeskToday() {
  const q = useApi<Desk>(['desk'], '/api/legacy/desk')
  return (
    <Page kicker="Pitch · CNL's desk today, then with Constella" title={<>The same job, <em className="serif font-normal text-polaris">two ways</em></>}
      actions={<span className="max-w-sm text-right text-xs text-dust">A simulation of today's tools on real prototype records. Times are simulated, so a 26-hour wait takes one click.</span>}>
      {q.isLoading || !q.data ? <Loading /> : <Sim d={q.data} />}
    </Page>
  )
}

function Sim({ d }: { d: Desk }) {
  const [phase, setPhase] = useState<'intro' | 'legacy' | 'constella' | 'compare'>('intro')
  const [wins, setWins] = useState<Record<AppId, Win>>(() => Object.fromEntries((Object.keys(APPS) as AppId[]).map((k) => [k, { open: false, min: false, x: APPS[k].x, y: APPS[k].y, z: 1 }])) as Record<AppId, Win>)
  const [top, setTop] = useState(10)
  const [mins, setMins] = useState(0)
  const [clicks, setClicks] = useState(0)
  const [switches, setSwitches] = useState(0)
  const [used, setUsed] = useState<Set<AppId>>(new Set())
  const [log, setLog] = useState<{ t: number; text: string; bad?: boolean }[]>([])
  const [read, setRead] = useState(false)
  const [found, setFound] = useState<Set<number>>(new Set())
  const [quote, setQuote] = useState<{ sku: string; qty: number }[]>([])
  const [stock, setStock] = useState<'none' | 'asked' | 'replied'>('none')
  const [disc, setDisc] = useState(8)
  const [appr, setAppr] = useState<'none' | 'sent' | 'replied'>('none')
  const [order, setOrder] = useState<'none' | 'blocked'>('none')
  const last = useRef<AppId | null>(null)
  const legacyRun = useRef<{ mins: number; clicks: number; switches: number; apps: number; found: number; covered: number; order: string } | null>(null)

  const minsRef = useRef(0)
  const spend = (m: number, text: string, bad = false) => {
    minsRef.current += m
    const t = minsRef.current
    setMins(t)
    setLog((l) => [{ t, text, bad }, ...l].slice(0, 30))
  }
  const click = () => setClicks((c) => c + 1)
  const focus = (id: AppId) => {
    setTop((t) => t + 1)
    setWins((w) => ({ ...w, [id]: { ...w[id], z: top + 1 } }))
    if (last.current && last.current !== id) setSwitches((s) => s + 1)
    last.current = id
  }
  const open = (id: AppId) => {
    click()
    if (!wins[id].open) { setUsed((u) => new Set(u).add(id)); spend(1, `Opened ${APPS[id].name}`) }
    setWins((w) => ({ ...w, [id]: { ...w[id], open: true, min: false } }))
    focus(id)
  }
  const reset = () => {
    setWins((w) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, { ...v, open: false, min: false, x: APPS[k as AppId].x, y: APPS[k as AppId].y }])) as Record<AppId, Win>)
    minsRef.current = 0; setMins(0); setClicks(0); setSwitches(0); setUsed(new Set()); setLog([]); setRead(false); setFound(new Set()); setQuote([]); setStock('none'); setAppr('none'); setOrder('none'); last.current = null
  }

  const byKey = useMemo(() => Object.fromEntries(d.products.map((p) => [p.sku, p])), [d.products])
  const total = quote.reduce((a, l) => a + (byKey[l.sku]?.price ?? 0) * l.qty, 0)
  const covered = d.mail.needs.filter((n) => quote.some((l) => byKey[l.sku]?.category === n.category)).length
  const realLedgers = d.ledgers.map((l, i) => ({ ...l, i })).filter((l) => l.system !== 'No master record')
  const net = total * (1 - (appr === 'replied' ? Math.min(disc, 6) : 0) / 100)

  const steps = [
    { label: 'Read the enquiry', done: read },
    { label: `Find their history in every division (${found.size}/${realLedgers.length} records)`, done: found.size === realLedgers.length },
    { label: `Price what they asked for (${covered}/${d.mail.needs.length})`, done: covered === d.mail.needs.length },
    { label: 'Confirm stock with the branch', done: stock === 'replied' },
    { label: 'Get the discount approved', done: appr === 'replied' },
    { label: 'Book the sales order', done: order !== 'none' },
  ]

  const finishLegacy = () => {
    legacyRun.current = { mins, clicks, switches, apps: used.size, found: found.size, covered, order: order === 'blocked' ? 'Blocked: credit limit' : 'Not booked' }
    setPhase('constella')
  }

  if (phase === 'intro') return <Intro d={d} start={() => { reset(); setPhase('legacy') }} />
  if (phase === 'compare' && legacyRun.current) return <Compare d={d} before={legacyRun.current} again={() => { reset(); setPhase('legacy') }} />

  return (
    <div className="grid gap-4 2xl:grid-cols-[1fr_340px]">
      <div className="relative h-[660px] overflow-hidden rounded-[18px] border border-star/10" style={{ background: 'radial-gradient(1200px 500px at 70% 0%, #2a6fb0, #174a80 55%, #0e2f57)' }}>
        {/* desktop icons */}
        <div className="absolute left-3 top-3 grid gap-3">
          {(Object.keys(APPS) as AppId[]).map((k) => (
            <button key={k} onDoubleClick={() => phase === 'legacy' && open(k)} onClick={() => phase === 'legacy' && open(k)} className="grid w-16 justify-items-center gap-1 rounded p-1 text-[11px] text-[#ffffff] hover:bg-[#ffffff22]" style={{ fontFamily: FONT, textShadow: '0 1px 2px #000' }}>
              <span className="grid size-9 place-items-center rounded-[6px] text-sm font-bold shadow" style={{ background: APPS[k].color }}>{APPS[k].glyph}</span>{APPS[k].name.split(' ')[0]}
            </button>
          ))}
        </div>

        {/* windows */}
        <Window id="outlook" w={wins.outlook} title={`Inbox - priya.nair@creativenewtech (simulated)`} focus={() => focus('outlook')} close={() => setWins((w) => ({ ...w, outlook: { ...w.outlook, open: false } }))} min={() => setWins((w) => ({ ...w, outlook: { ...w.outlook, min: true } }))} move={(x, y) => setWins((w) => ({ ...w, outlook: { ...w.outlook, x, y } }))}>
          <Outlook d={d} read={read} onRead={() => { if (!read) { setRead(true); spend(3, 'Read the enquiry') } click() }} disc={disc} setDisc={setDisc} appr={appr} total={total}
            send={() => { click(); setAppr('sent'); spend(4, `Emailed Rakesh for a ${disc}% discount`) }}
            wait={() => { click(); setAppr('replied'); spend(26 * 60, `Waited for Rakesh's reply: ${Math.min(disc, 6)}% approved`, true) }} />
        </Window>
        {(['sap', 'tally', 'zoho'] as AppId[]).map((id) => (
          <Window key={id} id={id} w={wins[id]} title={`${APPS[id].name} - Customer ledgers`} focus={() => focus(id)} close={() => setWins((w) => ({ ...w, [id]: { ...w[id], open: false } }))} min={() => setWins((w) => ({ ...w, [id]: { ...w[id], min: true } }))} move={(x, y) => setWins((w) => ({ ...w, [id]: { ...w[id], x, y } }))}>
            <Ledgers app={id} d={d} found={found} onFind={(i, how) => { click(); setFound((f) => new Set(f).add(i)); spend(how === 'search' ? 2 : 6, `Found "${d.ledgers[i].name}" in ${APPS[id].name}${how === 'browse' ? ' by browsing' : ''}`) }}
              onMiss={(n) => { click(); spend(4, `No match for "${n}" in ${APPS[id].name}`, true) }}
              order={id === 'sap' ? { quoteTotal: net, headroom: d.constella.headroom, state: order, book: () => { click(); setOrder('blocked'); spend(5, `Sales order blocked: credit limit exceeded`, true) } } : undefined} />
          </Window>
        ))}
        <Window id="excel" w={wins.excel} title="Excel - PriceLists_Q3.xlsx" focus={() => focus('excel')} close={() => setWins((w) => ({ ...w, excel: { ...w.excel, open: false } }))} min={() => setWins((w) => ({ ...w, excel: { ...w.excel, min: true } }))} move={(x, y) => setWins((w) => ({ ...w, excel: { ...w.excel, x, y } }))}>
          <Excel d={d} quote={quote} total={total} found={found}
            add={(sku) => { click(); setQuote((q) => q.some((l) => l.sku === sku) ? q : [...q, { sku, qty: d.mail.needs.find((n) => n.category === byKey[sku].category)?.qty ?? 1 }]); spend(3, `Copied ${byKey[sku].name} into the quote`) }}
            setQty={(sku, qty) => setQuote((q) => q.map((l) => (l.sku === sku ? { ...l, qty } : l)))} remove={(sku) => setQuote((q) => q.filter((l) => l.sku !== sku))}
            onFind={(i) => { click(); setFound((f) => new Set(f).add(i)); spend(5, `Found "${d.ledgers[i].name}" in the services register`) }} />
        </Window>
        <Window id="whatsapp" w={wins.whatsapp} title="WhatsApp - Pune branch stores" focus={() => focus('whatsapp')} close={() => setWins((w) => ({ ...w, whatsapp: { ...w.whatsapp, open: false } }))} min={() => setWins((w) => ({ ...w, whatsapp: { ...w.whatsapp, min: true } }))} move={(x, y) => setWins((w) => ({ ...w, whatsapp: { ...w.whatsapp, x, y } }))}>
          <WhatsApp quote={quote} byKey={byKey} stock={stock} ask={() => { click(); setStock('asked'); spend(3, 'Asked the branch about stock on WhatsApp') }} wait={() => { click(); setStock('replied'); spend(3 * 60, 'Waited for the branch to check stock', true) }} />
        </Window>

        {/* Constella, docked on top of the same desk */}
        <AnimatePresence>{phase === 'constella' && <ConstellaDock d={d} done={() => setPhase('compare')} />}</AnimatePresence>

        {/* taskbar */}
        <div className="absolute inset-x-0 bottom-0 z-[500] flex h-10 items-center gap-1 bg-[#0b1626]/95 px-2 text-[12px] text-[#ffffff]" style={{ fontFamily: FONT }}>
          <span className="mr-2 grid size-7 place-items-center rounded bg-[#ffffff14]">⊞</span>
          {(Object.keys(APPS) as AppId[]).filter((k) => wins[k].open).map((k) => (
            <button key={k} onClick={() => { click(); setWins((w) => ({ ...w, [k]: { ...w[k], min: false } })); focus(k) }} className="flex h-8 items-center gap-1.5 rounded px-2 hover:bg-[#ffffff14]" style={{ borderBottom: `2px solid ${APPS[k].color}` }}>
              <span className="grid size-4 place-items-center rounded-[3px] text-[9px] font-bold" style={{ background: APPS[k].color }}>{APPS[k].glyph}</span>{APPS[k].name.split(' ')[0]}
            </button>
          ))}
          <span className="ml-auto text-right leading-tight"><div>{clock(mins).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div><div className="text-[10px] opacity-70">{clock(mins).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })}</div></span>
        </div>
      </div>

      {/* mission panel */}
      <div className="grid content-start gap-3">
        <div className="rounded-[18px] border border-star/10 bg-star/[0.03] p-4">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris">{phase === 'legacy' ? 'Your task, the way it is done today' : 'Same task, with Constella'}</p>
          <p className="mt-1.5 text-sm text-star">Price {d.account.name}'s enquiry across divisions, get it approved and book it.</p>
          <ol className="mt-3 grid gap-1.5">
            {steps.map((s, i) => (
              <li key={i} className={`flex items-start gap-2 text-[12.5px] ${s.done ? 'text-star' : 'text-dust'}`}>
                {s.done ? <Check className="mt-0.5 size-3.5 shrink-0 text-good" /> : <CircleDot className="mt-0.5 size-3.5 shrink-0" />}{s.label}
              </li>
            ))}
          </ol>
          {order === 'blocked' && <p className="mt-3 flex gap-2 rounded-lg border border-alert/30 bg-alert/[0.07] p-2.5 text-[12px] text-star"><Lock className="mt-0.5 size-3.5 shrink-0 text-alert" />SAP blocked the order: {rs(net)} against {rs(d.constella.headroom)} of credit left. Nobody saw it until now.</p>}
          {phase === 'legacy' && <button onClick={() => { click(); finishLegacy() }} className="btn-polaris mt-4 flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm"><Sparkles className="size-4" />{order === 'blocked' ? 'Now run it with Constella' : 'Stop here, run it with Constella'}</button>}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[[Clock, 'Elapsed', span(mins)], [AppWindow, 'Apps opened', used.size], [Repeat2, 'Window switches', switches], [MousePointerClick, 'Clicks', clicks]].map(([Icon, l, v]: any) => (
            <div key={l} className="rounded-xl border border-star/[0.07] bg-star/[0.02] p-3"><div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-dust"><Icon className="size-3" />{l}</div><div className="num mt-1 text-lg font-bold text-star">{v}</div></div>
          ))}
        </div>
        <div className="max-h-56 overflow-auto rounded-[14px] border border-star/[0.07] bg-star/[0.02] p-3">
          <p className="text-[10.5px] uppercase tracking-wider text-dust">Activity</p>
          {log.length === 0 && <p className="mt-2 text-xs text-dust">Open Outlook on the desktop to read the enquiry.</p>}
          {log.map((e, i) => <p key={i} className={`mt-1.5 flex gap-2 text-[11.5px] ${e.bad ? 'text-caution' : 'text-star/80'}`}><span className="num shrink-0 text-dust">{clock(e.t).toLocaleString('en-IN', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</span>{e.text}</p>)}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ apps */

function Outlook({ d, read, onRead, disc, setDisc, appr, total, send, wait }: { d: Desk; read: boolean; onRead: () => void; disc: number; setDisc: (n: number) => void; appr: string; total: number; send: () => void; wait: () => void }) {
  const [tab, setTab] = useState<'lead' | 'compose'>('lead')
  return (
    <div className="grid h-full grid-cols-[170px_1fr]">
      <div className="border-r border-[#d0d0d0] bg-[#ffffff]">
        <button onClick={() => { setTab('lead'); onRead() }} className={`block w-full border-b border-[#e3e3e3] px-2.5 py-2 text-left ${tab === 'lead' ? 'bg-[#cfe4fa]' : ''}`}>
          <div className={`truncate ${read ? '' : 'font-bold'}`}>{d.mail.name}</div><div className="truncate text-[11px] text-[#555]">{d.mail.subject}</div>
        </button>
        {appr === 'replied' && <div className="border-b border-[#e3e3e3] px-2.5 py-2"><div className="font-bold">Rakesh Iyer</div><div className="text-[11px] text-[#555]">RE: Discount approval</div></div>}
        <button onClick={() => setTab('compose')} className={`m-2 rounded-[3px] bg-[#0f6cbd] px-2 py-1 text-[11px] font-semibold text-[#ffffff]`}>+ New mail</button>
      </div>
      <div className="overflow-auto bg-[#ffffff] p-3">
        {tab === 'lead' ? (
          <div>
            <div className="text-[14px] font-semibold">{d.mail.subject}</div>
            <div className="mt-0.5 text-[11px] text-[#555]">From: {d.mail.name} &lt;{d.mail.from}&gt; · Mon 09:52</div>
            <div className="mt-3 space-y-2 leading-relaxed">
              <p>Dear CNL team,</p>
              <p>Our client is opening a new {d.account.vertical} property in {d.account.city}. Please quote at the earliest for:</p>
              <ul className="list-disc pl-5">{d.mail.needs.map((n) => <li key={n.category}>{n.label} × {n.qty}</li>)}</ul>
              <p>Please share your best price and delivery timeline. We need to confirm to the client by Wednesday.</p>
              <p>Regards,<br />Purchase, {d.mail.name}</p>
            </div>
            {appr === 'replied' && <div className="mt-4 rounded border border-[#d0d0d0] bg-[#f7f7f7] p-2.5"><b>Rakesh Iyer:</b> Approved {Math.min(disc, 6)}%, not {disc}%. Please check their credit before booking. Sent Tue 12:14.</div>}
          </div>
        ) : (
          <div className="grid gap-2">
            <div className="border-b border-[#e3e3e3] pb-1">To: rakesh.iyer@creativenewtech</div>
            <div className="border-b border-[#e3e3e3] pb-1">Subject: Discount approval - {d.mail.name}</div>
            <div>Quote value (from Excel): <b>{total ? rs(total) : 'no quote yet'}</b></div>
            <label className="flex items-center gap-2">Discount asked: <select value={disc} onChange={(e) => setDisc(+e.target.value)} className="border border-[#bbb] px-1">{[4, 6, 8, 10, 12].map((x) => <option key={x}>{x}</option>)}</select>%</label>
            <p className="text-[11px] text-[#777]">No margin figure: the price list has no cost column.</p>
            <div className="flex gap-2">
              <Btn tone="#0f6cbd" onClick={send} disabled={appr !== 'none' || !total}>Send</Btn>
              {appr === 'sent' && <Btn tone="#555" onClick={wait}>Wait for reply (about a day)</Btn>}
              {appr === 'replied' && <span className="text-[#107c10]">Reply received</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Ledgers({ app, d, found, onFind, onMiss, order }: { app: AppId; d: Desk; found: Set<number>; onFind: (i: number, how: 'search' | 'browse') => void; onMiss: (n: string) => void; order?: { quoteTotal: number; headroom: number; state: string; book: () => void } }) {
  const sys = APPS[app].sys!
  const mine = d.ledgers.map((l, i) => ({ ...l, i })).filter((l) => l.system === sys)
  const [qText, setQ] = useState('')
  const [browse, setBrowse] = useState(false)
  const [miss, setMiss] = useState<string | null>(null)
  const [tab, setTab] = useState<'bp' | 'so'>('bp')
  const [openI, setOpenI] = useState<number | null>(null)
  const go = () => {
    const hit = mine.find((l) => norm(l.name) === norm(qText))
    if (hit) { setMiss(null); setOpenI(hit.i); if (!found.has(hit.i)) onFind(hit.i, 'search') } else { setMiss(qText); onMiss(qText) }
  }
  const first = d.account.name.split(' ')[0]
  const led = openI != null ? d.ledgers[openI] : null
  return (
    <div className="flex h-full flex-col bg-[#ffffff]">
      {order && <div className="flex gap-1 border-b border-[#d0d0d0] bg-[#eef2f7] px-2 pt-1.5">{(['bp', 'so'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`rounded-t px-2.5 py-1 ${tab === t ? 'bg-[#ffffff] font-semibold' : ''}`}>{t === 'bp' ? 'Business partners' : 'Sales order'}</button>)}</div>}
      {tab === 'so' && order ? (
        <div className="grid gap-2 p-3">
          <div>Customer: <b>{d.ledgers.find((l) => l.system === sys)?.name ?? d.account.name}</b></div>
          <div>Order value (Excel quote, after approved discount): <b>{order.quoteTotal ? rs(order.quoteTotal) : '—'}</b></div>
          <div><Btn onClick={order.book} disabled={!order.quoteTotal || order.state !== 'none'}>Add sales order</Btn></div>
          {order.state === 'blocked' && (
            <div className="mt-1 border border-[#c50f1f] bg-[#fde7e9] p-2.5 text-[#a4262c]">
              <b>Credit limit exceeded.</b> Available credit {rs(order.headroom)}, document total {rs(order.quoteTotal)}. The document cannot be added. Contact finance to raise the limit.
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 border-b border-[#d0d0d0] bg-[#f6f6f6] p-2">
            <span>Find:</span>
            <input value={qText} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} placeholder="Exact customer name" className="flex-1 border border-[#bbb] px-1.5 py-0.5" />
            <Btn onClick={go} tone={APPS[app].color}>Search</Btn>
          </div>
          {miss != null && !led && (
            <div className="m-2 border border-[#e0b252] bg-[#fff4ce] p-2">No customer named "{miss}". Names must match exactly.
              <button onClick={() => setBrowse(true)} className="ml-1 underline">Browse names starting with "{first}"</button>
            </div>
          )}
          {browse && !led && (
            <table className="m-2 w-[calc(100%-16px)]"><thead><tr><th className={th}>Customer name</th><th className={th}>City</th></tr></thead>
              <tbody>{mine.length === 0 ? <tr><td className={td} colSpan={2}>No customers starting with "{first}" in this system.</td></tr> : mine.map((l) => (
                <tr key={l.i} onClick={() => { setOpenI(l.i); if (!found.has(l.i)) onFind(l.i, 'browse') }} className="cursor-pointer hover:bg-[#cfe4fa]"><td className={td}>{l.name}</td><td className={td}>{l.city}</td></tr>
              ))}</tbody></table>
          )}
          {led && (
            <div className="p-2">
              <div className="mb-1.5 flex items-center justify-between"><b>{led.name}</b><button onClick={() => setOpenI(null)} className="underline">Back</button></div>
              <div className="mb-1.5 text-[11px] text-[#555]">{led.division} · GSTIN {led.gstin ?? 'blank'} · {led.count} invoices · {rs(led.total)} lifetime</div>
              {led.duplicate ? <div className="text-[#a4262c]">Duplicate master record: no invoices on this one.</div> : (
                <table className="w-full"><thead><tr><th className={th}>Date</th><th className={th}>Item</th><th className={th}>Qty</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                  <tbody>{led.invoices.map((t, j) => <tr key={j}><td className={td}>{t.date}</td><td className={td}>{t.item}</td><td className={td}>{t.qty}</td><td className={`${td} text-right`}>{rs(t.amount)}</td></tr>)}</tbody></table>
              )}
            </div>
          )}
          {!led && !browse && miss == null && <p className="p-3 text-[#666]">Type the customer's name exactly as it is saved in {APPS[app].name}. Each division keys names its own way.</p>}
        </>
      )}
    </div>
  )
}

function Excel({ d, quote, total, add, setQty, remove, found, onFind }: { d: Desk; quote: { sku: string; qty: number }[]; total: number; add: (sku: string) => void; setQty: (sku: string, q: number) => void; remove: (sku: string) => void; found: Set<number>; onFind: (i: number) => void }) {
  const divs = [...new Set(d.products.map((p) => p.division))]
  const [sheet, setSheet] = useState<string>('Quote')
  const reg = d.ledgers.map((l, i) => ({ ...l, i })).filter((l) => l.system === 'Excel sheet')
  const sheets = ['Quote', ...divs, 'Services register']
  const byKey = Object.fromEntries(d.products.map((p) => [p.sku, p]))
  return (
    <div className="flex h-full flex-col bg-[#ffffff]">
      <div className="flex items-center gap-2 border-b border-[#d0d0d0] bg-[#f3f3f3] px-2 py-1 text-[11px]"><span className="rounded bg-[#ffffff] px-1.5 font-mono">fx</span><span className="text-[#555]">{sheet === 'Quote' ? '=SUM(E2:E20)' : sheet === 'Services register' ? '' : '=VLOOKUP(A2, PriceList, 3)'}</span></div>
      <div className="min-h-0 flex-1 overflow-auto">
        {sheet === 'Quote' ? (
          <table className="w-full"><thead><tr><th className={th}>SKU</th><th className={th}>Item</th><th className={th}>Qty</th><th className={`${th} text-right`}>Rate</th><th className={`${th} text-right`}>Amount</th><th className={th} /></tr></thead>
            <tbody>
              {quote.length === 0 && <tr><td className={`${td} text-[#777]`} colSpan={6}>Empty. Open a division's price list sheet below and copy items in.</td></tr>}
              {quote.map((l) => { const p = byKey[l.sku]; return (
                <tr key={l.sku}><td className={td}>{l.sku}</td><td className={td}>{p.name}</td><td className={td}><input type="number" min={1} value={l.qty} onChange={(e) => setQty(l.sku, Math.max(1, +e.target.value))} className="w-14 border border-[#bbb] px-1" /></td><td className={`${td} text-right`}>{rs(p.price)}</td><td className={`${td} text-right`}>{rs(p.price * l.qty)}</td><td className={td}><button onClick={() => remove(l.sku)} className="text-[#a4262c]">×</button></td></tr>
              ) })}
              <tr><td className={`${td} font-bold`} colSpan={4}>Total (before discount)</td><td className={`${td} text-right font-bold`}>{rs(total)}</td><td className={td} /></tr>
              <tr><td className={`${td} text-[#777]`} colSpan={6}>Margin: not available (cost sits with each division). Stock: ask the branch.</td></tr>
            </tbody></table>
        ) : sheet === 'Services register' ? (
          <table className="w-full"><thead><tr><th className={th}>Customer (as typed)</th><th className={th}>City</th><th className={th}>AMC value</th></tr></thead>
            <tbody>{reg.length === 0 ? <tr><td className={td} colSpan={3}>No entries.</td></tr> : reg.map((l) => (
              <tr key={l.i} onClick={() => !found.has(l.i) && onFind(l.i)} className={`cursor-pointer hover:bg-[#e2efda] ${found.has(l.i) ? 'bg-[#e2efda]' : ''}`}><td className={td}>{l.name}</td><td className={td}>{l.city}</td><td className={td}>{rs(l.total)}</td></tr>
            ))}</tbody></table>
        ) : (
          <table className="w-full"><thead><tr><th className={th}>SKU</th><th className={th}>Item</th><th className={th}>Category</th><th className={`${th} text-right`}>Price</th><th className={th} /></tr></thead>
            <tbody>{d.products.filter((p) => p.division === sheet).sort((a, b) => a.label.localeCompare(b.label)).map((p) => (
              <tr key={p.sku} className="hover:bg-[#e2efda]"><td className={td}>{p.sku}</td><td className={td}>{p.name}</td><td className={td}>{p.label}</td><td className={`${td} text-right`}>{rs(p.price)}</td>
                <td className={td}><button onClick={() => add(p.sku)} disabled={quote.some((l) => l.sku === p.sku)} className="rounded-[3px] bg-[#217346] px-1.5 text-[11px] text-[#ffffff] disabled:opacity-30">Copy to quote</button></td></tr>
            ))}</tbody></table>
        )}
      </div>
      <div className="flex gap-px overflow-x-auto border-t border-[#d0d0d0] bg-[#e9e9e9] text-[11px]">
        {sheets.map((s) => <button key={s} onClick={() => setSheet(s)} className={`shrink-0 px-3 py-1 ${sheet === s ? 'bg-[#ffffff] font-semibold text-[#217346]' : 'hover:bg-[#f3f3f3]'}`}>{s}</button>)}
      </div>
    </div>
  )
}

function WhatsApp({ quote, byKey, stock, ask, wait }: { quote: { sku: string; qty: number }[]; byKey: Record<string, Desk['products'][number]>; stock: string; ask: () => void; wait: () => void }) {
  const bubble = 'max-w-[85%] rounded-lg px-2.5 py-1.5 shadow-sm'
  return (
    <div className="flex h-full flex-col" style={{ background: '#e5ddd5' }}>
      <div className="flex-1 space-y-2 overflow-auto p-3">
        <div className={`${bubble} bg-[#ffffff]`}>Sir pls send item list for stock check 🙏</div>
        {stock !== 'none' && <div className={`${bubble} ml-auto bg-[#dcf8c6]`}>Need stock for: {quote.length ? quote.map((l) => `${byKey[l.sku].name} ×${l.qty}`).join(', ') : 'the enquiry items'}. Urgent pls</div>}
        {stock === 'asked' && <div className="text-center text-[11px] text-[#667]">typing… (branch is checking the godown)</div>}
        {stock === 'replied' && <div className={`${bubble} bg-[#ffffff]`}>Checked. Most items ok. Some lines need transfer from Bhiwandi, 7-10 days. Will confirm exact qty tomorrow.</div>}
      </div>
      <div className="flex gap-2 border-t border-[#cfc6bd] bg-[#f0f0f0] p-2">
        {stock === 'none' && <Btn tone="#128c7e" onClick={ask}>Send item list</Btn>}
        {stock === 'asked' && <Btn tone="#555" onClick={wait}>Wait for reply (about 3 hours)</Btn>}
        {stock === 'replied' && <span className="text-[11px] text-[#667]">A vague answer: no quantities, no date you can promise.</span>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Constella, docked over the same desk */

function ConstellaDock({ d, done }: { d: Desk; done: () => void }) {
  const c = d.constella
  const [k, setK] = useState(0)
  const [routed, setRouted] = useState(false)
  useEffect(() => { const t = [1, 2, 3, 4, 5].map((n) => setTimeout(() => setK(n), n * 700)); return () => t.forEach(clearTimeout) }, [])
  const lines = c.solution.lines.filter((l) => d.mail.needs.some((n) => n.category === l.category))
  const tot = lines.reduce((a, l) => a + l.price * l.qty, 0)
  const gp = lines.reduce((a, l) => a + l.price * l.qty * l.margin, 0)
  const over = tot - c.headroom
  const max = Math.max(...c.divisions.map((x) => x.spend), 1)
  const card = 'rounded-xl border border-star/10 bg-[#0d1030]/95 p-3'
  return (
    <motion.div initial={{ x: 460, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 460, opacity: 0 }} transition={{ duration: 0.6, ease: EASE }}
      className="absolute bottom-10 right-0 top-0 z-[400] w-[440px] overflow-auto border-l border-polaris/30 bg-[#070920]/95 p-3 text-star shadow-[-30px_0_80px_-20px_#000] backdrop-blur-xl">
      <div className="flex items-center gap-2"><Sparkles className="size-4 text-polaris" /><span className="text-sm font-semibold">Constella</span><span className="ml-auto font-mono text-[10px] text-dust">on top of SAP · Tally · Zoho · Excel</span></div>
      <motion.div className="mt-3 h-px bg-gradient-to-r from-transparent via-polaris to-transparent" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.6 }} />
      <div className="mt-3 grid gap-2.5">
        {k >= 1 && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={card}>
          <p className="text-[10.5px] uppercase tracking-wider text-polaris">1 · One partner</p>
          <div className="mt-2 flex flex-wrap gap-1">{c.names.map((n, i) => <motion.span key={i} initial={{ opacity: 1 }} animate={{ opacity: 0.45 }} transition={{ delay: 0.6 }} className="rounded bg-star/[0.06] px-1.5 py-0.5 text-[11px] line-through decoration-dust/50">{n}</motion.span>)}</div>
          <p className="mt-2 text-sm"><b>{d.account.name}</b> <span className="text-dust">· {c.names.length} records in {c.systems.length} systems merged</span></p>
        </motion.div>}
        {k >= 2 && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={card}>
          <p className="text-[10.5px] uppercase tracking-wider text-polaris">2 · What they already buy</p>
          {c.divisions.map((x) => <div key={x.name} className="mt-1.5 flex items-center gap-2 text-[11.5px]"><span className="w-32 truncate text-dust">{x.name}</span><span className="h-1.5 flex-1 rounded bg-star/10"><motion.span className="block h-full rounded bg-polaris" initial={{ width: 0 }} animate={{ width: `${(x.spend / max) * 100}%` }} /></span><span className="num w-14 text-right">{inr(x.spend)}</span></div>)}
          <p className="mt-2 text-[12px] text-dust">{inr(c.spend_12m)} in 12 months · {pct(c.share, 1)} of an estimated {inr(c.wallet)} wallet</p>
        </motion.div>}
        {k >= 3 && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={card}>
          <p className="text-[10.5px] uppercase tracking-wider text-polaris">3 · The ask, priced as one {c.solution.name} bill</p>
          <table className="mt-2 w-full text-[11.5px]"><tbody>{lines.map((l) => <tr key={l.sku} className="border-b border-star/[0.06]"><td className="py-1">{l.name}<div className="text-[10px] text-dust">{l.division}</div></td><td className="num text-right">×{l.qty}</td><td className="num text-right">{inr(l.price * l.qty)}</td><td className="num text-right text-good">{pct(l.margin, 0)}</td></tr>)}</tbody></table>
          <p className="mt-2 text-[12px]">Total <b>{inr(tot)}</b> · gross profit <b className="text-good">{inr(gp)}</b> ({pct(gp / Math.max(tot, 1), 1)})</p>
          {c.solution.lines.some((l) => l.owned) && <p className="mt-1 text-[11.5px] text-dust">Already installed: {c.solution.lines.filter((l) => l.owned).map((l) => l.label).join(', ')}. Bundle the service on top.</p>}
        </motion.div>}
        {k >= 4 && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`${card} ${over > 0 ? 'border-caution/40' : ''}`}>
          <p className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider text-caution"><AlertTriangle className="size-3" />4 · Caught before quoting</p>
          <p className="mt-1.5 text-[12.5px]">Credit left: <b>{inr(c.headroom)}</b> of {inr(c.credit_limit)}, paying in {c.pay_days} days on average. {over > 0 ? <>This order is <b>{inr(over)}</b> over: ask for an advance or split the delivery.</> : 'This order fits.'}</p>
        </motion.div>}
        {k >= 5 && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={card}>
          <p className="text-[10.5px] uppercase tracking-wider text-polaris">5 · Also worth raising</p>
          {c.opportunities.slice(0, 3).map((o) => <p key={o.title} className="mt-1.5 text-[12px]">{o.title} <span className="text-dust">· {inr(o.value)}{o.lead ? ` · led by ${o.lead}` : ''}</span></p>)}
          <div className="mt-3 flex gap-2">
            <button onClick={() => setRouted(true)} disabled={routed} className="btn-polaris flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs disabled:opacity-60">{routed ? <><Check className="size-3.5" />Sent to deal desk · 4 h SLA</> : 'Send to deal desk with margin'}</button>
            <button onClick={done} className="flex items-center gap-1 rounded-full border border-polaris/40 px-3 py-2 text-xs text-polaris">Compare <ArrowRight className="size-3.5" /></button>
          </div>
        </motion.div>}
      </div>
    </motion.div>
  )
}

/* ------------------------------------------------------------------ intro and comparison */

function Intro({ d, start }: { d: Desk; start: () => void }) {
  return (
    <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
      <div className="rounded-[22px] border border-star/10 bg-star/[0.03] p-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-polaris">The scenario</p>
        <h2 className="display mt-2 text-3xl text-star">An enquiry from <em className="serif font-normal text-polaris">{d.account.name}</em></h2>
        <p className="mt-3 text-sm leading-relaxed text-dust">A {d.account.type} in {d.account.city} emails for {d.mail.needs.map((n) => `${n.label.toLowerCase()} ×${n.qty}`).join(', ')}. You are the account manager. Do it the way CNL does it today: find what they buy in each division's system, build the quote from the price lists in Excel, check stock with the branch, get the discount approved by email, and book the order in SAP.</p>
        <p className="mt-3 text-sm leading-relaxed text-dust">Then Constella runs the same task on top of the same records, and the two runs are compared.</p>
        <button onClick={start} className="btn-polaris mt-5 flex items-center gap-2 rounded-full px-6 py-3 text-sm"><Play className="size-4 fill-current" />Start the desk</button>
      </div>
      <div className="grid content-start gap-2.5">
        {[['Real records', `${d.ledgers.length} master records for this partner, as the prototype's ERPs hold them`], ['Real catalogue', `${d.products.length} SKUs, priced as in the division price lists`], ['Simulated time', 'Each action costs the time it takes today; waiting for a reply is one click'], ['Fully clickable', 'Search, browse, copy lines, change quantities, email, chat, book']].map(([a, b]) => (
          <div key={a} className="rounded-xl border border-star/[0.07] bg-star/[0.02] p-3.5"><div className="text-sm font-semibold text-star">{a}</div><div className="text-[12.5px] text-dust">{b}</div></div>
        ))}
      </div>
    </div>
  )
}

function Compare({ d, before, again }: { d: Desk; before: { mins: number; clicks: number; switches: number; apps: number; found: number; covered: number; order: string }; again: () => void }) {
  const c = d.constella
  const real = d.ledgers.filter((l) => l.system !== 'No master record').length
  const rows: [string, string, string, boolean][] = [
    ['Time to a priced, checked quote', span(before.mins), '6m', true],
    ['Apps opened', String(before.apps), '1', true],
    ['Window switches', String(before.switches), '0', true],
    ['Clicks', String(before.clicks), '3', true],
    ['Partner records found', `${before.found} of ${real}`, `${real} of ${real}, merged`, true],
    ['Items priced', `${before.covered} of ${d.mail.needs.length}`, `${d.mail.needs.length} of ${d.mail.needs.length}`, before.covered < d.mail.needs.length],
    ['Margin visible', 'No', 'Yes, per line', true],
    ['Credit problem found', before.order.startsWith('Blocked') ? 'At booking, after approval' : 'Not found', 'Before quoting', true],
    ['Other opportunities raised', '0', String(c.opportunities.length), true],
    ['Order', before.order, 'Routed to deal desk with SLA', true],
  ]
  return (
    <div className="grid gap-5">
      <div className="overflow-hidden rounded-[22px] border border-star/10">
        <div className="grid grid-cols-[1.2fr_1fr_1fr] bg-star/[0.04] text-[11px] uppercase tracking-[0.16em]"><div className="p-3.5 text-dust">Same task</div><div className="p-3.5 text-dust">CNL desk today</div><div className="p-3.5 text-polaris">With Constella</div></div>
        {rows.map(([l, a, b, win], i) => (
          <motion.div key={l} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05, duration: 0.4, ease: EASE }} className="grid grid-cols-[1.2fr_1fr_1fr] border-t border-star/[0.06] text-sm">
            <div className="p-3.5 text-star">{l}</div><div className="p-3.5 text-star/60">{a}</div><div className={`p-3.5 ${win ? 'font-semibold text-polaris' : 'text-star'}`}>{b}</div>
          </motion.div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={again} className="btn-ghost flex items-center gap-2 rounded-full px-5 py-2.5 text-sm"><RotateCcw className="size-4" />Run the desk again</button>
        <Link to={`/app/accounts/${d.account.id}`} className="btn-polaris flex items-center gap-2 rounded-full px-5 py-2.5 text-sm"><Sparkles className="size-4" />Open this partner's twin</Link>
      </div>
      <p className="text-xs text-dust">The "today" column is your own run. The Constella column uses the prototype's live twin, solution templates and credit data for the same partner; its time is the few minutes to read and send.</p>
    </div>
  )
}
