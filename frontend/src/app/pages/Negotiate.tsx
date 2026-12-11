import { useMutation } from '@tanstack/react-query'
import { Handshake, RotateCcw, Send, ShieldQuestion } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { inr, pct } from '@/lib/format'
import { Card, DataBadge, Loading, Page, Reasoning, useApi } from '../kit'

type MoveT = { discount: number; credit_days: number; amc: boolean; express: boolean }
type Turn = { who: 'partner' | 'you'; text: string; move?: MoveT }

const describe = (m: MoveT) => [`${(m.discount * 100).toFixed(1)}% off`, m.credit_days ? `${m.credit_days} extra credit days` : null, m.amc ? 'AMC bundled' : null, m.express ? 'guaranteed delivery' : null].filter(Boolean).join(' · ')

/** The partner's face: a ring that cools from gold to red as patience runs out. */
function Mood({ mood, name, status }: { mood: number; name: string; status: string }) {
  const tone = status === 'deal' ? '#5fddb8' : status === 'walked' ? '#ff6b7a' : mood > 0.65 ? '#f6c66b' : mood > 0.4 ? '#ff8a65' : '#ff6b7a'
  const mouth = status === 'deal' ? 'M30 46 Q40 54 50 46' : mood > 0.55 ? 'M31 48 Q40 50 49 48' : 'M31 50 Q40 44 49 50'
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 80 80" className="size-20 shrink-0" aria-label={`${name}'s mood ${Math.round(mood * 100)}%`}>
        <circle cx="40" cy="40" r="36" fill="none" stroke="rgba(236,228,214,0.08)" strokeWidth="5" />
        <motion.circle cx="40" cy="40" r="36" fill="none" stroke={tone} strokeWidth="5" strokeLinecap="round" strokeDasharray={226} animate={{ strokeDashoffset: 226 * (1 - mood) }} transform="rotate(-90 40 40)" style={{ filter: `drop-shadow(0 0 8px ${tone})` }} />
        <circle cx="40" cy="40" r="26" fill="#151a38" />
        <circle cx="32" cy="36" r="2.6" fill="#ece4d6" /><circle cx="48" cy="36" r="2.6" fill="#ece4d6" />
        <motion.path d={mouth} animate={{ d: mouth }} fill="none" stroke="#ece4d6" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <div>
        <p className="font-display text-lg font-semibold">{name}</p>
        <p className="text-xs" style={{ color: tone }}>{status === 'deal' ? 'Agreed' : status === 'walked' ? 'Walked away' : mood > 0.65 ? 'Open to a deal' : mood > 0.4 ? 'Getting impatient' : 'About to walk'}</p>
      </div>
    </div>
  )
}

function Arena({ oid, onBack }: { oid: number; onBack: () => void }) {
  const [moves, setMoves] = useState<MoveT[]>([])
  const [turns, setTurns] = useState<Turn[]>([])
  const [m, setM] = useState<MoveT>({ discount: 0.02, credit_days: 0, amc: false, express: false })
  const [res, setRes] = useState<any>(null)
  const end = useRef<HTMLDivElement>(null)
  const run = useMutation({
    mutationFn: (mv: MoveT[]) => api(`/api/arena/negotiate/${oid}`, { method: 'POST', json: { moves: mv } }),
    onSuccess: (r: any, mv) => { setRes(r); setTurns((t) => (mv.length ? [...t, { who: 'partner', text: r.line }] : [{ who: 'partner', text: r.line }])) },
  })
  useEffect(() => { run.mutate([]) }, [oid]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [turns.length])
  const offer = () => {
    const mv = [...moves, m]
    setMoves(mv)
    setTurns((t) => [...t, { who: 'you', text: describe(m), move: m }])
    run.mutate(mv)
  }
  const reset = () => { setMoves([]); setTurns([]); setRes(null); run.mutate([]) }
  if (!res) return <Loading rows={6} />
  const v = res.deal.value
  const cost = m.discount * v + v * 0.12 * m.credit_days / 365 + (m.amc ? 0.003 * v - 0.3 * Math.max(v * 0.05, 0) * 0.5 : 0) + (m.express ? 0.0025 * v : 0)
  const over = res.status !== 'open'
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)]">
      <Card pad={false}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-star/[0.06] p-5">
          <Mood mood={res.mood} name={res.partner.name} status={res.status} />
          <div className="text-right">
            <p className="font-mono text-[10.5px] uppercase tracking-wider text-dust">{res.deal.title}</p>
            <p className="num mt-1 text-xl">{inr(v)} <span className="text-sm text-dust">· margin {inr(res.deal.margin)}</span></p>
            <div className="mt-2 flex justify-end gap-1" aria-label={`Round ${res.round} of ${res.patience + 1}`}>
              {Array.from({ length: res.patience + 1 }).map((_, i) => <span key={i} className={`h-1.5 w-6 rounded-full ${i < res.round ? 'bg-polaris' : 'bg-star/10'}`} />)}
            </div>
          </div>
        </div>
        <div className="h-[380px] space-y-3 overflow-y-auto p-5" data-lenis-prevent>
          <AnimatePresence initial={false}>
            {turns.map((t, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={`flex ${t.who === 'you' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${t.who === 'you' ? 'rounded-br-md bg-polaris text-void' : 'rounded-bl-md border border-star/[0.08] bg-star/[0.04]'}`}>
                  {t.who === 'partner' && <p className="mb-0.5 text-[10.5px] font-semibold text-dust">{res.partner.first}</p>}
                  {t.text}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {run.isPending && <p className="text-xs text-dust">{res.partner.first} is typing…</p>}
          <div ref={end} />
        </div>
        {!over ? (
          <div className="border-t border-star/[0.06] p-5">
            <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
              <label className="block">
                <span className="flex justify-between text-sm"><span className="text-dust">Discount</span><b className="num text-lg">{(m.discount * 100).toFixed(1)}%</b></span>
                <input type="range" min={0} max={0.12} step={0.005} value={m.discount} onChange={(e) => setM({ ...m, discount: +e.target.value })} className="mt-2 w-full accent-[#f6c66b]" />
              </label>
              <div>
                <span className="text-sm text-dust">Extra credit</span>
                <div className="mt-2 flex gap-1.5">{[0, 15, 30].map((d) => <button key={d} onClick={() => setM({ ...m, credit_days: d })} className={`flex-1 rounded-xl border px-2 py-1.5 text-xs ${m.credit_days === d ? 'border-polaris/50 bg-polaris/15 text-polaris' : 'border-star/10 text-dust'}`}>{d ? `+${d} days` : 'None'}</button>)}</div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {([['amc', 'Bundle the AMC'], ['express', 'Guarantee delivery']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setM({ ...m, [k]: !m[k] })} aria-pressed={m[k]} className={`rounded-full border px-3 py-1.5 text-xs ${m[k] ? 'border-good/50 bg-good/15 text-good' : 'border-star/10 text-dust'}`}>{m[k] ? '✓ ' : ''}{l}</button>
              ))}
              <span className="ml-auto text-xs text-dust">Costs CNL <b className="num text-star">{inr(cost)}</b> · margin left <b className={`num ${res.deal.margin - cost > 0 ? 'text-good' : 'text-alert'}`}>{inr(res.deal.margin - cost)}</b></span>
              <button onClick={offer} disabled={run.isPending} className="btn-polaris flex items-center gap-1.5 rounded-full px-4 py-2 text-sm text-void disabled:opacity-50"><Send className="size-3.5" />Make offer</button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 border-t border-star/[0.06] p-4">
            <button onClick={reset} className="btn-polaris flex items-center gap-1.5 rounded-full px-4 py-2 text-sm text-void"><RotateCcw className="size-3.5" />Try again</button>
            <button onClick={onBack} className="btn-ghost rounded-full px-4 py-2 text-sm">Another deal</button>
          </div>
        )}
      </Card>
      <div className="space-y-4">
        <AnimatePresence>
          {res.reveal && (
            <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="feature rounded-[20px] p-5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris">The reveal</p>
              <div className="mt-3 flex items-center gap-4">
                <svg viewBox="0 0 80 80" className="size-24 shrink-0">
                  <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(236,228,214,0.1)" strokeWidth="7" />
                  <motion.circle cx="40" cy="40" r="34" fill="none" stroke="#f6c66b" strokeWidth="7" strokeLinecap="round" strokeDasharray={214} initial={{ strokeDashoffset: 214 }} animate={{ strokeDashoffset: 214 * (1 - res.reveal.score / 100) }} transition={{ duration: 1.2 }} transform="rotate(-90 40 40)" />
                  <text x="40" y="46" textAnchor="middle" fontSize="20" fontWeight="700" fill="#ece4d6" className="font-mono">{res.reveal.score}</text>
                </svg>
                <p className="text-sm">{res.reveal.verdict}</p>
              </div>
              <dl className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between"><dt className="text-dust">They would have signed for a package worth</dt><dd className="num">{pct(res.reveal.reservation, 1)} off</dd></div>
                <div className="flex justify-between"><dt className="text-dust">Cheapest winning mix</dt><dd className="text-right">{describe(res.reveal.best)}</dd></div>
                {(['your_margin', 'best_margin'] as const).map((k) => (
                  <div key={k}>
                    <div className="flex justify-between"><dt className="text-dust">{k === 'your_margin' ? 'Margin you kept' : 'Best possible margin'}</dt><dd className="num">{inr(res.reveal[k])}</dd></div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-star/[0.06]"><motion.div className={`h-full rounded-full ${k === 'your_margin' ? 'bg-polaris' : 'bg-good'}`} initial={{ width: 0 }} animate={{ width: `${Math.max(0, res.reveal[k] / Math.max(res.reveal.best_margin, 1)) * 100}%` }} transition={{ duration: 0.9 }} /></div>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs text-dust">What each concession was worth to {res.partner.first}, in discount points: credit +15 days = {pct(res.reveal.worth.credit15, 1)}, AMC = {pct(res.reveal.worth.amc, 1)}, delivery = {pct(res.reveal.worth.express, 1)}.</p>
            </motion.div>
          )}
        </AnimatePresence>
        <Card title={<span className="flex items-center gap-2"><ShieldQuestion className="size-4" />What you know about {res.partner.first}</span>} sub="Pulled from CNL's own notes, credit and payment records">
          <ul className="space-y-2">{res.partner.hints.map((h: string) => <li key={h} className="rounded-xl border border-star/[0.06] bg-star/[0.02] px-3 py-2 text-sm">{h}</li>)}</ul>
        </Card>
        <Card title="How the partner thinks">
          <Reasoning how="The partner has a hidden walk-away point between 1% and 9%, set by how often they mention competitors, the mood of recent conversations and their tier. Each concession is worth something different to them: extra credit matters most to partners who pay late, an AMC to schools, hospitals and offices, a delivery guarantee when the customer's date is close. Every round below their line costs patience, and offering less than last time costs more."
            why="Reps reach for discount first. Practising against a partner built from real records shows which concession buys the deal for the least margin, before the real call." />
        </Card>
      </div>
    </div>
  )
}

export default function Negotiate() {
  const list = useApi<any[]>(['neg-deals'], '/api/arena/negotiate')
  const [oid, setOid] = useState<number | null>(null)
  return (
    <Page kicker="Rehearse the call before you make it" title="Negotiation simulator" actions={<DataBadge kind="synthetic" />}>
      {oid ? <Arena key={oid} oid={oid} onBack={() => setOid(null)} /> : !list.data ? <Loading rows={6} /> : (
        <>
          <div className="feature mb-5 flex flex-wrap items-center gap-4 rounded-[18px] p-5">
            <Handshake className="size-6 text-polaris" />
            <p className="flex-1 text-base">Pick a live deal. The partner bargains back the way their own history says they would. Close it while keeping as much margin as you can.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {list.data.map((d, i) => (
              <motion.button key={d.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} onClick={() => setOid(d.id)}
                className="pane group p-5 text-left transition hover:-translate-y-1 hover:border-polaris/30">
                <p className="font-mono text-[10px] uppercase tracking-wider text-dust">{d.status} · {d.city}</p>
                <p className="mt-2 line-clamp-2 font-medium">{d.title}</p>
                <p className="mt-1 text-xs text-dust">{d.account}</p>
                <div className="mt-4 flex items-end justify-between"><span className="num text-xl text-polaris">{inr(d.value)}</span><span className="text-xs text-dust group-hover:text-polaris">Negotiate →</span></div>
              </motion.button>
            ))}
          </div>
        </>
      )}
    </Page>
  )
}
