import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCheck, Database, FileUp, Mail, MessageCircle, NotebookPen, Phone, Send, Sparkles, Upload } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { Card, DataBadge, Loading, Page, Reasoning, Stat, useApi } from '../kit'
import { AnimatedValue, EASE } from '../motion'

const SRC_TONE: Record<string, string> = { sap_b1: '#7c9bff', tally: '#f6c66b', zoho: '#ff8a65', excel: '#5fddb8', whatsapp: '#5fddb8', call: '#c39bff', visit: '#8fb8ff', email: '#ff6b7a' }
const OUTS = [['Opportunities', '/app/inbox'], ['ChannelGuard', '/app/channel'], ['RebateIQ', '/app/rebates'], ['Collections', '/app/collections'], ['Account twins', '/app/accounts']] as const

/* ---------------------------------------------------------------- the river: sources → golden record → outcomes */
function River({ d }: { d: any }) {
  const reduce = useReducedMotion()
  const left = [...(d?.erp ?? []).map((e: any) => ({ id: e.id, name: e.name, n: e.records, sub: e.kind })), ...(d?.channels ?? []).map((c: any) => ({ id: c.id, name: c.name, n: c.records, sub: 'engagement' }))]
  const W = 1000, H = Math.max(360, left.length * 46 + 30)
  const cx = 560, cy = H / 2
  const ly = (i: number) => 30 + i * ((H - 60) / Math.max(1, left.length - 1))
  const ry = (i: number) => 50 + i * ((H - 100) / (OUTS.length - 1))
  const max = Math.max(1, ...left.map((l) => l.n))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Data flowing from CNL systems into one golden record and out to every module">
      <defs>
        <radialGradient id="core"><stop offset="0" stopColor="#fff7e0" /><stop offset="0.35" stopColor="#f6c66b" /><stop offset="1" stopColor="#f6c66b" stopOpacity="0" /></radialGradient>
        <filter id="rg"><feGaussianBlur stdDeviation="5" /></filter>
      </defs>
      {left.map((l, i) => {
        const y = ly(i), c = SRC_TONE[l.id] ?? '#8fb8ff'
        const path = `M200,${y} C380,${y} 420,${cy} ${cx - 50},${cy}`
        const w = 1 + (l.n / max) * 7
        return (
          <g key={l.id}>
            <motion.path d={path} fill="none" stroke={c} strokeOpacity="0.22" strokeWidth={w} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, delay: i * 0.07, ease: EASE }} />
            {!reduce && [0, 1, 2].map((k) => (
              <circle key={k} r={1.6 + w / 4} fill={c} style={{ offsetPath: `path("${path}")`, animation: `flow ${2.6 + (i % 3) * 0.5}s linear ${k * 0.9 + i * 0.13}s infinite` } as any} />
            ))}
            <circle cx="186" cy={y} r="5" fill={c} />
            <text x="172" y={y - 3} textAnchor="end" fontSize="13" fontWeight="600" fill="#ece4d6">{l.name}</text>
            <text x="172" y={y + 13} textAnchor="end" fontSize="10.5" className="font-mono" fill="#8a869e">{l.n.toLocaleString('en-IN')} · {l.sub}</text>
          </g>
        )
      })}
      {OUTS.map(([name], i) => {
        const y = ry(i)
        const path = `M${cx + 50},${cy} C${cx + 160},${cy} ${cx + 180},${y} 800,${y}`
        return (
          <g key={name}>
            <motion.path d={path} fill="none" stroke="#f6c66b" strokeOpacity="0.3" strokeWidth="2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, delay: 0.8 + i * 0.08, ease: EASE }} />
            {!reduce && <circle r="2.6" fill="#f6c66b" style={{ offsetPath: `path("${path}")`, animation: `flow 2.2s linear ${i * 0.4}s infinite` } as any} />}
            <circle cx="812" cy={y} r="5" fill="#f6c66b" />
            <text x="826" y={y + 4} fontSize="13" fontWeight="600" fill="#ece4d6">{name}</text>
          </g>
        )
      })}
      <circle cx={cx} cy={cy} r="78" fill="url(#core)" opacity="0.35" filter="url(#rg)" />
      <motion.circle cx={cx} cy={cy} r="52" fill="#0e1128" stroke="#f6c66b" strokeOpacity="0.6" animate={reduce ? undefined : { strokeOpacity: [0.3, 0.9, 0.3] }} transition={{ duration: 3, repeat: Infinity }} />
      <text x={cx} y={cy - 8} textAnchor="middle" fontSize="11" className="font-mono" fill="#aba6bc">GOLDEN RECORD</text>
      <text x={cx} y={cy + 14} textAnchor="middle" fontSize="22" fontWeight="700" fill="#f6c66b">{(d?.golden?.accounts ?? 0).toLocaleString('en-IN')}</text>
      <text x={cx} y={cy + 30} textAnchor="middle" fontSize="10" fill="#8a869e">account twins</text>
    </svg>
  )
}

/* ---------------------------------------------------------------- ERP drop-in */
function ErpDrop() {
  const user = useAuth((s) => s.user)!
  const [system, setSystem] = useState<'tally' | 'sap_b1' | 'zoho' | 'excel'>('tally')
  const [csv, setCsv] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const qc = useQueryClient()
  const sample = useMutation({ mutationFn: () => api(`/api/connect/sample/${system}`), onSuccess: (r: any) => setCsv(r.csv) })
  const run = useMutation({
    mutationFn: (commit: boolean) => api('/api/connect/erp/preview', { method: 'POST', json: { system, csv, commit } }),
    onSuccess: (r: any) => { if (r.committed) { toast.success(`${r.committed} rows committed as source records`); qc.invalidateQueries({ queryKey: ['connect'] }) } },
    onError: (e: any) => toast.error(e.message),
  })
  const r: any = run.data
  const onFile = (f?: File) => { if (!f) return; if (f.size > 300_000) return toast.error('Keep exports under 300 KB for the demo'); f.text().then(setCsv) }
  const PILL: Record<string, string> = { gstin_exact: '#5fddb8', pan_match: '#5fddb8', fuzzy_name_city: '#8fb8ff', phone_match: '#c39bff', review_queue: '#ffb45e', unmatched: '#ff6b7a' }
  return (
    <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
      <div>
        <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-star/10 p-1.5">
          {(['tally', 'sap_b1', 'zoho', 'excel'] as const).map((s) => (
            <button key={s} onClick={() => { setSystem(s); run.reset() }} className={`rounded-xl px-2 py-2 text-xs font-semibold transition-colors ${system === s ? 'text-void' : 'text-dust hover:text-star'}`} style={system === s ? { background: SRC_TONE[s] } : undefined}>
              {{ tally: 'Tally', sap_b1: 'SAP B1', zoho: 'Zoho', excel: 'Excel' }[s]}
            </button>
          ))}
        </div>
        <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]) }}
          className="mt-3 rounded-2xl border border-dashed border-star/15 bg-star/[0.02] p-3 transition-colors hover:border-polaris/40">
          <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={9} spellCheck={false} aria-label="CSV export"
            placeholder="Drop a CSV export here, paste it, or load a sample from this system…" className="w-full resize-none bg-transparent font-mono text-[11px] leading-relaxed text-star outline-none placeholder:text-dust/70" />
          <div className="flex flex-wrap gap-2">
            <button onClick={() => sample.mutate()} className="btn-ghost flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs"><Database className="size-3.5" />Load a sample export</button>
            <button onClick={() => file.current?.click()} className="btn-ghost flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs"><FileUp className="size-3.5" />Choose file</button>
            <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <button disabled={csv.length < 10 || run.isPending} onClick={() => run.mutate(false)} className="btn-polaris flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm text-void disabled:opacity-40"><Sparkles className="size-4" />{run.isPending ? 'Resolving…' : 'Resolve to golden records'}</button>
          {user.role === 'steward' && r && !r.committed && <button onClick={() => run.mutate(true)} className="btn-ghost rounded-full px-4 py-2.5 text-sm">Commit</button>}
        </div>
        <p className="mt-2 text-[11px] text-dust">Preview is read-only. Only the data steward can commit rows.</p>
      </div>
      <div className="min-w-0">
        {!r ? (
          <div className="grid h-full min-h-[260px] place-items-center rounded-2xl border border-star/[0.06] text-center text-sm text-dust">
            <div><Upload className="mx-auto mb-3 size-7 text-polaris/70" />Columns are mapped by name (Ledger Name, CardName, Display Name…),<br />then each row is matched by GSTIN, PAN, phone or fuzzy name in the same city.</div>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="grid grid-cols-3 gap-2">
              {[['Matched', r.matched, '#5fddb8'], ['Needs review', r.review, '#ffb45e'], ['New partners', r.new, '#ff6b7a']].map(([l, v, c]) => (
                <div key={l as string} className="rounded-2xl border border-star/[0.07] p-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-dust">{l}</p>
                  <p className="num mt-1 text-2xl font-semibold" style={{ color: c as string }}><AnimatedValue value={String(v)} /></p>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-star/[0.06]"><motion.div className="h-full" style={{ background: c as string }} initial={{ width: 0 }} animate={{ width: `${(Number(v) / Math.max(1, r.rows)) * 100}%` }} transition={{ duration: 0.9, ease: EASE }} /></div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(r.mapping).map(([f, h]) => <span key={f} className="rounded-full border border-star/10 px-2 py-0.5 font-mono text-[10.5px]"><span className="text-dust">{h as string}</span> <span className="text-polaris">→</span> {f.replace('raw_', '')}</span>)}
            </div>
            <ul className="mt-3 max-h-[300px] space-y-1 overflow-auto pr-1">
              {r.items.slice(0, 60).map((x: any, i: number) => (
                <motion.li key={i} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 20) * 0.03 }}
                  className="grid grid-cols-[1fr_auto_1fr_64px] items-center gap-3 rounded-xl bg-star/[0.02] px-3 py-2 text-xs">
                  <span className="truncate"><span className="text-star">{x.raw_name}</span><span className="block truncate text-[10.5px] text-dust">{x.city ?? '—'} · {x.raw_gstin ?? 'no GSTIN'}</span></span>
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-void" style={{ background: PILL[x.rule] ?? '#aba6bc' }}>{x.rule.replace(/_/g, ' ')}</span>
                  <span className="truncate">{x.account ? <Link to={`/app/accounts/${x.account_id}`} className="text-star hover:text-polaris">{x.account}</Link> : <span className="text-alert">new partner</span>}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-star/[0.06]"><span className="block h-full rounded-full bg-polaris" style={{ width: `${x.confidence * 100}%` }} /></span>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- WhatsApp: a phone, a message, a signal */
const QUICK = ['Hi, we need 40 classrooms with interactive panels next month. Redington also quoted.', 'Opening 6 new stores this quarter, need billing PCs and CCTV', 'Hospital wing ready next week, pollution is bad, need air purifiers and signage', 'Can we rent 25 laptops on subscription for the new batch?']
function WhatsApp() {
  const accs = useApi<any>(['acc-wa'], '/api/accounts?limit=40&sort=name')
  const [aid, setAid] = useState(1)
  const [text, setText] = useState(QUICK[0])
  const [thread, setThread] = useState<{ me: boolean; text: string; r?: any }[]>([])
  const [create, setCreate] = useState(false)
  const [showJson, setShowJson] = useState(false)
  const acc = (accs.data?.items ?? []).find((a: any) => a.id === aid)
  const payload = useMemo(() => ({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { contacts: [{ wa_id: '91XXXXXXXXXX', profile: { name: acc?.name ?? 'Partner' } }], messages: [{ from: '91XXXXXXXXXX', type: 'text', text: { body: text } }] } }] }] }), [text, acc])
  const send = useMutation({
    mutationFn: () => api('/api/connect/whatsapp/webhook', { method: 'POST', json: { account_id: aid, text, create } }),
    onMutate: () => setThread((t) => [...t, { me: true, text }]),
    onSuccess: (r: any) => { setThread((t) => [...t, { me: false, text: '', r: r.messages[0] }]); setText('') },
    onError: (e: any) => toast.error(e.message),
  })
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[320px_1fr]">
      {/* the phone */}
      <div className="mx-auto w-[300px] rounded-[42px] border border-star/15 bg-[#05061a] p-2.5 shadow-[0_40px_80px_-30px_rgba(246,198,107,0.25)]">
        <div className="overflow-hidden rounded-[34px] bg-[#0b141a]">
          <div className="flex items-center gap-2.5 bg-[#1f2c34] px-4 pb-2.5 pt-6">
            <span className="grid size-8 place-items-center rounded-full bg-[#5fddb8] text-[11px] font-bold text-void">CN</span>
            <span className="min-w-0"><span className="block truncate text-[13px] font-semibold">Creative Newtech</span><span className="block text-[10px] text-[#8696a0]">Business account · Constella</span></span>
          </div>
          <div className="h-[380px] space-y-2 overflow-auto bg-[radial-gradient(circle_at_30%_20%,#13202a,#0b141a)] p-3">
            {thread.length === 0 && <p className="mt-24 text-center text-[11px] text-[#8696a0]">Send a message as {acc?.name ?? 'the partner'}</p>}
            <AnimatePresence initial={false}>
              {thread.map((m, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={`flex ${m.me ? 'justify-end' : 'justify-start'}`}>
                  {m.me ? (
                    <span className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#005c4b] px-3 py-2 text-[12px] leading-snug text-[#e9edef]">{m.text}<CheckCheck className="ml-1 inline size-3 text-[#53bdeb]" /></span>
                  ) : (
                    <span className="max-w-[90%] rounded-2xl rounded-tl-sm bg-[#1f2c34] px-3 py-2 text-[11.5px] leading-snug text-[#e9edef]">
                      <span className="mb-1 block font-mono text-[9.5px] uppercase tracking-wider text-[#f6c66b]">Constella heard</span>
                      {m.r.parsed.categories.slice(0, 4).map((c: any) => c.label).join(', ') || 'No clear intent'}
                      {m.r.parsed.quantities[0] && <> · {m.r.parsed.quantities[0].span}</>}
                      {m.r.parsed.competitor && <span className="mt-1 block text-[#ff6b7a]">{m.r.parsed.competitor} also quoting</span>}
                    </span>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          <div className="flex items-center gap-2 bg-[#1f2c34] p-2">
            <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && text.trim().length > 2 && send.mutate()} aria-label="Message" className="min-w-0 flex-1 rounded-full bg-[#2a3942] px-3 py-2 text-[12px] text-[#e9edef] outline-none" placeholder="Message" />
            <button aria-label="Send" disabled={send.isPending || text.trim().length < 3} onClick={() => send.mutate()} className="grid size-9 place-items-center rounded-full bg-[#00a884] text-void disabled:opacity-50"><Send className="size-4" /></button>
          </div>
        </div>
      </div>
      {/* what Constella does with it */}
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select value={aid} onChange={(e) => setAid(Number(e.target.value))} className="btn-ghost rounded-full px-3 py-2 text-xs" aria-label="Partner sending the message">
            {(accs.data?.items ?? []).map((a: any) => <option key={a.id} value={a.id}>{a.name} · {a.city}</option>)}
          </select>
          <label className="flex items-center gap-2 text-xs text-dust"><input type="checkbox" checked={create} onChange={(e) => setCreate(e.target.checked)} className="accent-[#f6c66b]" />Create a signal and opportunity</label>
          <button onClick={() => setShowJson((v) => !v)} className="ml-auto text-xs text-polaris hover:underline">{showJson ? 'Hide' : 'Show'} webhook JSON</button>
        </div>
        <div className="flex flex-wrap gap-1.5">{QUICK.map((q) => <button key={q} onClick={() => setText(q)} className="rounded-full border border-star/10 px-2.5 py-1 text-[11px] text-dust hover:border-polaris/40 hover:text-star">{q.slice(0, 38)}…</button>)}</div>
        {showJson && <pre className="max-h-48 overflow-auto rounded-xl border border-star/[0.07] bg-void p-3 font-mono text-[10.5px] text-ice">{JSON.stringify(payload, null, 2)}</pre>}
        {(() => {
          const last = [...thread].reverse().find((m) => m.r)?.r
          if (!last) return <p className="rounded-2xl border border-star/[0.06] p-6 text-sm text-dust">Messages land on the WhatsApp Business webhook, the sender's phone is matched to a partner, and the text is read for what they want, how many, how soon and who else is quoting.</p>
          const p = last.parsed
          return (
            <motion.div key={thread.length} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-star/[0.07] p-4">
                <p className="label">Intent</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{p.categories.map((c: any) => <span key={c.category} className="rounded-full px-2 py-0.5 text-[11px] font-medium text-void" style={{ background: { EB: '#7c9bff', HON: '#f6c66b', FMSG: '#ff8a65', FMCT: '#c39bff', SVC: '#5fddb8' }[c.division as string] ?? '#aba6bc' }}>{c.label}</span>)}</div>
                {p.solutions[0] && <p className="mt-3 text-xs text-dust">Looks like a <span className="text-polaris">{p.solutions[0].name}</span> ({Math.round(p.solutions[0].coverage * 100)}% of its parts)</p>}
              </div>
              <div className="rounded-2xl border border-star/[0.07] p-4 text-sm">
                <p className="label">Read</p>
                <dl className="mt-2 grid grid-cols-[90px_1fr] gap-y-1 text-xs">
                  <dt className="text-dust">Scale</dt><dd>{p.quantities.map((q: any) => q.span).join(', ') || '—'}</dd>
                  <dt className="text-dust">Timing</dt><dd className="capitalize">{p.timing.replace('_', ' ')}</dd>
                  <dt className="text-dust">Competitor</dt><dd className={p.competitor ? 'text-alert' : ''}>{p.competitor ?? 'none'}</dd>
                  <dt className="text-dust">Strength</dt><dd className="num">{Math.round(p.strength * 100)}%</dd>
                </dl>
              </div>
              {(last.opportunity || last.merged_into) && (
                <div className="rounded-2xl border border-polaris/30 bg-polaris/[0.05] p-4 text-sm sm:col-span-2">
                  {last.merged_into ? <>Merged into an open deal, no duplicate: <b>{last.merged_into.title}</b></> : <>New opportunity created: <b>{last.opportunity.title}</b></>}
                </div>
              )}
            </motion.div>
          )
        })()}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- CRM notes */
const NOTES = `TechNova Systems | Principal says the new CBSE block needs smart boards in 24 rooms by January
TechNova Systems | Visited site. They also want wifi and structured cabling, Savex quoted lower last time
Om Sai Hotels | Asked about AMC for the panels in the banquet halls, warranty ends in March
Apex Vision Industries | Planning a boardroom refresh this quarter, video conferencing and audio
Lotus Kaveri Group | Smog season again, GM asked for air purifiers and filter subscription for 3 floors`
function CrmNotes() {
  const accs = useApi<any>(['acc-notes'], '/api/accounts?limit=600&sort=name')
  const [txt, setTxt] = useState(NOTES)
  const run = useMutation({
    mutationFn: () => {
      const byName = new Map((accs.data?.items ?? []).map((a: any) => [a.name.toLowerCase(), a.id]))
      const notes = txt.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 100).map((l) => {
        const [a, ...rest] = l.split('|')
        return rest.length ? { account_id: byName.get(a.trim().toLowerCase()) ?? null, text: rest.join('|').trim() } : { text: l }
      })
      return api('/api/connect/crm/notes', { method: 'POST', json: { notes } })
    },
    onError: (e: any) => toast.error(e.message),
  })
  const r: any = run.data
  const max = Math.max(1, ...(r?.categories ?? []).map((c: any) => c[1]))
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <div>
        <textarea value={txt} onChange={(e) => setTxt(e.target.value)} rows={10} aria-label="CRM notes, one per line as Partner | note" className="w-full rounded-2xl border border-star/10 bg-star/[0.02] p-3 font-mono text-[11.5px] leading-relaxed outline-none focus:border-polaris/40" />
        <button onClick={() => run.mutate()} disabled={run.isPending} className="btn-polaris mt-2 flex items-center gap-2 rounded-full px-4 py-2.5 text-sm text-void"><NotebookPen className="size-4" />{run.isPending ? 'Reading…' : 'Read the notes'}</button>
        {r && (
          <div className="mt-4 space-y-1.5">
            <p className="label">What partners are asking for</p>
            {r.categories.map(([l, n]: [string, number], i: number) => (
              <div key={l} className="grid grid-cols-[150px_1fr_24px] items-center gap-2 text-xs">
                <span className="truncate text-dust">{l}</span>
                <span className="h-2 overflow-hidden rounded-full bg-star/[0.05]"><motion.span className="block h-full rounded-full bg-polaris" initial={{ width: 0 }} animate={{ width: `${(n / max) * 100}%` }} transition={{ delay: i * 0.05, duration: 0.7, ease: EASE }} /></span>
                <span className="num text-right">{n}</span>
              </div>
            ))}
            {r.competitors.length > 0 && <p className="pt-2 text-xs text-alert">Competitors mentioned: {r.competitors.map(([c, n]: [string, number]) => `${c} (${n})`).join(', ')}</p>}
          </div>
        )}
      </div>
      <div className="max-h-[480px] space-y-2 overflow-auto pr-1">
        {!r ? <p className="rounded-2xl border border-star/[0.06] p-6 text-sm text-dust">Paste call and visit notes from any CRM export. Each one is read for product intent, quantity, timing and competitor mentions. Nothing is written.</p> :
          r.items.map((n: any, i: number) => (
            <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="rounded-2xl border border-star/[0.07] p-3">
              <div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{n.account ?? 'Unmatched partner'}</span><span className="num rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-void" style={{ background: n.strength >= 0.6 ? '#5fddb8' : '#aba6bc' }}>{Math.round(n.strength * 100)}%</span></div>
              <p className="mt-1 text-xs text-dust">{n.text}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {n.categories.map((c: string) => <span key={c} className="rounded-full bg-star/[0.06] px-2 py-0.5 text-[10.5px]">{c}</span>)}
                {n.timing !== 'unspecified' && <span className="rounded-full bg-ice/15 px-2 py-0.5 text-[10.5px] text-ice">{n.timing.replace('_', ' ')}</span>}
                {n.competitor && <span className="rounded-full bg-alert/15 px-2 py-0.5 text-[10.5px] text-alert">{n.competitor}</span>}
                {n.solutions[0] && <span className="rounded-full bg-polaris/15 px-2 py-0.5 text-[10.5px] text-polaris">{n.solutions[0]}</span>}
              </div>
            </motion.div>
          ))}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- plug-in plan */
const PLAN = [
  ['Day 1', 'Read-only exports', 'Scheduled CSV/XML from Tally, SAP B1 Service Layer and Zoho. No write access to any ERP, nothing to install on their servers.'],
  ['Day 2', 'Golden records', 'Resolver collapses division duplicates by GSTIN, PAN, phone and name. The steward clears the review queue once.'],
  ['Day 3', 'Conversations', 'Point the WhatsApp Business number’s webhook here and forward a deals@ mailbox. CRM notes come in as a nightly file.'],
  ['Day 4', 'Pilot with holdout', '10% of partners stay untouched so the uplift is measured, not claimed. Reps work from the Mission inbox.'],
  ['Day 5', 'Go live', 'Head, rep, architect, steward and partner seats switched on. Role checks and audit log are already enforced.'],
] as const
function PlugIn() {
  return (
    <ol className="relative grid gap-3 md:grid-cols-5">
      <span aria-hidden className="absolute left-0 right-0 top-[22px] hidden h-px bg-gradient-to-r from-polaris/0 via-polaris/40 to-polaris/0 md:block" />
      {PLAN.map(([d, t, x], i) => (
        <motion.li key={d} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, ease: EASE }} className="relative">
          <span className="relative z-10 grid size-11 place-items-center rounded-full border border-polaris/40 bg-dome font-mono text-[11px] text-polaris shadow-[0_0_24px_-6px_#f6c66b]">{i + 1}</span>
          <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-dust">{d}</p>
          <p className="mt-0.5 font-semibold">{t}</p>
          <p className="mt-1 text-xs leading-relaxed text-dust">{x}</p>
        </motion.li>
      ))}
    </ol>
  )
}

export default function Connect() {
  const d = useApi<any>(['connect'], '/api/connect/sources')
  const [tab, setTab] = useState<'erp' | 'wa' | 'crm'>('erp')
  const x = d.data
  return (
    <Page kicker="Plugs into what CNL already runs" title="Connect"
      actions={<><Link to="/app/truth" className="btn-ghost rounded-full px-3 py-2 text-xs">Real companies &amp; sources →</Link><a href="/schema.html" target="_blank" rel="noreferrer" className="btn-ghost rounded-full px-3 py-2 text-xs">Database design ↗</a><DataBadge kind="synthetic" /></>}>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Raw records" value={x ? x.golden.raw_records.toLocaleString('en-IN') : '—'} sub="across 4 ERPs and sheets" tone="#8fb8ff" />
        <Stat label="Golden accounts" value={x ? x.golden.accounts.toLocaleString('en-IN') : '—'} sub={x ? `${x.golden.collapse}× duplicates collapsed` : ''} />
        <Stat label="Conversations" value={x ? x.channels.reduce((a: number, c: any) => a + c.records, 0).toLocaleString('en-IN') : '—'} sub="WhatsApp, calls, visits, email" tone="#5fddb8" />
        <Stat label="Signals read" value={x ? x.golden.signals.toLocaleString('en-IN') : '—'} sub="intent, tenders, competitor quotes" tone="#c39bff" />
      </div>
      <Card pad={false} title={<span className="px-5 pt-1">Everything flows into one record</span>} sub={<span className="px-5">Line width is the volume each system sends. Click a module on the right to see what it does with it.</span>}>
        <div className="px-3 pb-3 md:px-6">{!x ? <Loading rows={6} /> : <River d={x} />}</div>
        <div className="flex flex-wrap gap-2 border-t border-star/[0.06] px-5 py-3">
          {OUTS.map(([n, to]) => <Link key={n} to={to} className="rounded-full border border-star/10 px-3 py-1 text-xs text-dust hover:border-polaris/40 hover:text-polaris">{n} →</Link>)}
        </div>
      </Card>

      {x && (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {x.erp.map((e: any, i: number) => (
            <motion.div key={e.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="pane lift p-4">
              <div className="flex items-center justify-between"><span className="flex items-center gap-2 font-semibold"><span className="size-2 rounded-full" style={{ background: SRC_TONE[e.id], boxShadow: `0 0 10px ${SRC_TONE[e.id]}` }} />{e.name}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] ${e.status === 'healthy' ? 'bg-good/15 text-good' : 'bg-caution/15 text-caution'}`}>{e.status}</span></div>
              <p className="mt-1 text-[11px] text-dust">{Object.keys(e.by_division).join(' · ')} · synced {new Date(e.last_sync).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div><p className="num text-lg">{e.records.toLocaleString('en-IN')}</p><p className="text-[10px] text-dust">records</p></div>
                <div><p className="num text-lg">{Math.round(e.gstin_coverage * 100)}%</p><p className="text-[10px] text-dust">GSTIN</p></div>
                <div><p className="num text-lg">{Math.round(e.avg_confidence * 100)}%</p><p className="text-[10px] text-dust">match</p></div>
              </div>
              <p className="mt-3 border-t border-star/[0.06] pt-2 text-[11px] leading-relaxed text-dust">{e.method}</p>
            </motion.div>
          ))}
        </div>
      )}

      <Card className="mt-4" title="Try it with real-shaped data" sub="Each tab calls the same API a live connector would."
        right={<div className="flex rounded-full border border-star/10 p-1 text-xs" role="tablist">
          {([['erp', 'ERP export', <Database key="d" className="size-3.5" />], ['wa', 'WhatsApp', <MessageCircle key="m" className="size-3.5" />], ['crm', 'CRM notes', <Phone key="p" className="size-3.5" />]] as const).map(([k, l, ic]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium ${tab === k ? 'bg-polaris text-void' : 'text-dust hover:text-star'}`}>{ic}{l}</button>
          ))}
        </div>}>
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
            {tab === 'erp' ? <ErpDrop /> : tab === 'wa' ? <WhatsApp /> : <CrmNotes />}
          </motion.div>
        </AnimatePresence>
        <Reasoning how="ERP rows are resolved by the same rules the nightly pipeline uses: exact GSTIN, PAN inside the GSTIN, a known phone number, then fuzzy name within the same city (86+ auto, 72–86 review). Messages and notes go through whisper capture: a keyword lexicon for products, regex for quantities and timing, and a list of competing distributors."
          why="CNL's five divisions run different ERPs, so the same partner exists up to five times. Intent lives in WhatsApp and call notes, not in the ERP." />
      </Card>

      <Card className="mt-4" title={<>How CNL plugs in, <em className="text-polaris">in five days</em></>} sub="No rip-and-replace. Read-only to every ERP. Runs on free-tier hosting.">
        <PlugIn />
        <div className="mt-6 grid gap-3 text-xs md:grid-cols-3">
          {[[<Mail key="m" className="size-4" />, 'Security', 'Signed tokens per seat, role checks on every endpoint, PII masked unless the seat may see it, every change in the audit log.'],
            [<Database key="d" className="size-4" />, 'Your data stays yours', 'Exports in, insights out. Swap SQLite for CNL’s Postgres by changing one connection string.'],
            [<Sparkles key="s" className="size-4" />, 'Cost', 'Runs inside 512 MB on Render and the Vercel free tier today. Models are small and run on the CPU.']].map(([ic, t, s]) => (
            <div key={t as string} className="rounded-2xl border border-star/[0.07] p-4"><p className="flex items-center gap-2 font-semibold text-star"><span className="text-polaris">{ic}</span>{t}</p><p className="mt-1.5 leading-relaxed text-dust">{s}</p></div>
          ))}
        </div>
      </Card>
    </Page>
  )
}
