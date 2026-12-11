import { ArrowUpRight, Clapperboard, CheckCircle2, Loader2, Pause, Play, RotateCcw, SkipForward, TriangleAlert } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { inr } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import { Card, DataBadge, Page, Reasoning, useApi } from '../kit'
import { EASE } from '../motion'
import { SCENARIOS, SEAT_ORDER, SEATS, type SeatKey, type StepResult } from '../relay/engine'
import { useSwitchSeat } from '../relay/seatSwitch'
import { useStory } from '../story/store'

type RunState = { status: 'idle' | 'running' | 'done' | 'error'; result?: StepResult; error?: string }

/* six seats on an arc, like stars across the dome */
const W = 1000, H = 380
const POS: Record<SeatKey, [number, number]> = Object.fromEntries(SEAT_ORDER.map((k, i) => {
  const t = i / (SEAT_ORDER.length - 1)
  const a = Math.PI * (0.96 - 0.92 * t)
  return [k, [W / 2 + Math.cos(a) * 430, 300 - Math.sin(a) * 210]]
})) as any

const initials = (n: string) => n.split(' ').map((w) => w[0]).join('')

function SeatSky({ path, active, comet, done, onSeat }: { path: SeatKey[]; active: SeatKey | null; comet: [SeatKey, SeatKey] | null; done: number; onSeat: (k: SeatKey) => void }) {
  const reduce = useReducedMotion()
  const me = useAuth((s) => s.user)
  const meKey = (Object.keys(SEATS) as SeatKey[]).find((k) => SEATS[k].name === me?.name)
  const segs = path.slice(1).map((k, i) => [path[i], k] as [SeatKey, SeatKey])
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Seats and the requests travelling between them">
      <defs>
        <radialGradient id="cometHead"><stop offset="0" stopColor="#fff" /><stop offset="0.4" stopColor="#f6c66b" /><stop offset="1" stopColor="#f6c66b" stopOpacity="0" /></radialGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      {/* faint web: every seat can reach every other */}
      {SEAT_ORDER.flatMap((a, i) => SEAT_ORDER.slice(i + 1).map((b) => (
        <line key={a + b} x1={POS[a][0]} y1={POS[a][1]} x2={POS[b][0]} y2={POS[b][1]} stroke="#ece4d6" strokeOpacity="0.05" />
      )))}
      {/* this scenario's constellation */}
      {segs.map(([a, b], i) => {
        const lit = i < done
        const d = `M${POS[a][0]},${POS[a][1]} Q${(POS[a][0] + POS[b][0]) / 2},${Math.max(POS[a][1], POS[b][1]) + 80} ${POS[b][0]},${POS[b][1]}`
        return (
          <g key={`${a}-${b}-${i}`}>
            <motion.path d={d} fill="none" stroke={lit ? '#f6c66b' : '#ece4d6'} strokeOpacity={lit ? 0.85 : 0.18} strokeWidth={lit ? 1.8 : 1}
              strokeDasharray={lit ? undefined : '3 6'} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: i * 0.12, ease: EASE }} />
            <text className="font-mono" fontSize="10" fill="#aba6bc" textAnchor="middle"
              x={(POS[a][0] + POS[b][0]) / 2} y={Math.max(POS[a][1], POS[b][1]) + 52}>{i + 1}</text>
          </g>
        )
      })}
      {/* the comet */}
      <AnimatePresence>
        {comet && !reduce && (() => {
          const [a, b] = comet
          const d = `M${POS[a][0]},${POS[a][1]} Q${(POS[a][0] + POS[b][0]) / 2},${Math.max(POS[a][1], POS[b][1]) + 80} ${POS[b][0]},${POS[b][1]}`
          return (
            <g key={`${a}${b}`}>
              <motion.path d={d} fill="none" stroke="#f6c66b" strokeWidth="3" strokeLinecap="round" filter="url(#glow)" initial={{ pathLength: 0, opacity: 1 }} animate={{ pathLength: 1, opacity: [1, 1, 0] }} exit={{ opacity: 0 }} transition={{ duration: 1.1, ease: EASE }} />
              <motion.circle r="9" fill="url(#cometHead)" style={{ offsetPath: `path("${d}")` } as any} initial={{ offsetDistance: '0%' } as any} animate={{ offsetDistance: '100%' } as any} transition={{ duration: 1.1, ease: EASE }} />
            </g>
          )
        })()}
      </AnimatePresence>
      {/* seats */}
      {SEAT_ORDER.map((k) => {
        const s = SEATS[k]
        const [x, y] = POS[k]
        const inPath = path.includes(k)
        const isActive = active === k
        return (
          <g key={k} transform={`translate(${x},${y})`} className="cursor-pointer" onClick={() => onSeat(k)} role="button" aria-label={`Open ${s.name}'s seat`}>
            {isActive && <motion.circle r="30" fill={s.tone} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} initial={{ scale: 0.85, opacity: 0.35 }} animate={{ scale: [0.85, 1.35, 0.85], opacity: [0.35, 0.05, 0.35] }} transition={{ duration: 1.6, repeat: Infinity }} />}
            <circle r="24" fill={s.tone} opacity={inPath ? 0.22 : 0.08} filter="url(#glow)" />
            <circle r="18" fill={inPath ? s.tone : '#151a38'} stroke={s.tone} strokeOpacity={inPath ? 1 : 0.4} />
            <text textAnchor="middle" dy="4" fontSize="11" fontWeight="700" fill={inPath ? '#05061a' : s.tone}>{initials(s.name)}</text>
            <text textAnchor="middle" y="40" fontSize="13" fontWeight="600" fill={inPath ? '#ece4d6' : '#aba6bc'}>{s.name}</text>
            <text textAnchor="middle" y="55" fontSize="10" className="font-mono" fill="#8a869e">{s.role.toUpperCase()}{meKey === k ? ' · YOU' : ''}</text>
          </g>
        )
      })}
    </svg>
  )
}

/** Recent hand-offs this seat can see, merged from the real queues. */
function Ledger() {
  const deals = useApi<any[]>(['relay-deals'], '/api/dealdesk/requests', { refetchInterval: 10_000 })
  const regs = useApi<any>(['relay-regs'], '/api/channel/registrations?limit=12', { refetchInterval: 10_000 })
  const claims = useApi<any>(['relay-claims'], '/api/rebates/claims?limit=12', { refetchInterval: 10_000 })
  const tix = useApi<any>(['relay-tix'], '/api/service/tickets?limit=12', { refetchInterval: 10_000 })
  const rows = useMemo(() => {
    const out: { k: string; kind: string; from: string; to: string; what: string; status: string; ts: string; tone: string }[] = []
    for (const d of deals.data ?? []) out.push({ k: `d${d.id}`, kind: 'Discount', from: d.requested_by, to: d.decided_by ?? `${String(d.approver_role).toUpperCase()} queue`, what: `${(d.discount_pct * 100).toFixed(1)}% · ${d.account}`, status: d.status, ts: d.decided_at ?? d.created_at, tone: '#f6c66b' })
    for (const r of regs.data?.items ?? []) out.push({ k: `r${r.id}`, kind: 'Project', from: r.partner ?? r.created_by ?? 'Partner', to: r.decided_by ?? 'ChannelGuard', what: `${r.end_customer}, ${r.city}`, status: r.status, ts: r.decided_at ?? r.created_at, tone: '#c39bff' })
    for (const c of claims.data?.items ?? []) out.push({ k: `c${c.id}`, kind: 'Rebate', from: c.submitted_by ?? c.account, to: c.decided_by ?? 'RebateIQ', what: `${inr(c.amount_claimed)} · ${c.account}`, status: c.status, ts: c.decided_at ?? c.submitted_at, tone: '#5fddb8' })
    for (const t of tix.data?.items ?? []) out.push({ k: `t${t.id}`, kind: 'Service', from: t.created_by ?? t.account, to: t.status === 'open' ? 'Service desk' : 'Resolved', what: t.summary, status: t.status, ts: t.updated_at ?? t.opened_at, tone: '#ff8a65' })
    return out.filter((x) => x.ts).sort((a, b) => String(b.ts).localeCompare(String(a.ts))).slice(0, 14)
  }, [deals.data, regs.data, claims.data, tix.data])
  return (
    <ul className="divide-y divide-star/[0.06]">
      <AnimatePresence initial={false}>
        {rows.map((r) => (
          <motion.li key={r.k} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 py-2.5 text-sm">
            <span className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider" style={{ color: r.tone }}><span className="size-1.5 rounded-full" style={{ background: r.tone, boxShadow: `0 0 8px ${r.tone}` }} />{r.kind}</span>
            <span className="min-w-0">
              <span className="block truncate text-star">{r.what}</span>
              <span className="block truncate text-[11.5px] text-dust">{r.from} <span className="text-polaris">→</span> {r.to}</span>
            </span>
            <span className="rounded-full border border-star/10 px-2 py-0.5 text-[11px] capitalize text-dust">{String(r.status).replace(/_/g, ' ')}</span>
          </motion.li>
        ))}
      </AnimatePresence>
      {!rows.length && <li className="py-6 text-center text-sm text-dust">No hand-offs yet. Play a scenario above.</li>}
    </ul>
  )
}

export default function Relay() {
  const [sid, setSid] = useState(SCENARIOS[0].id)
  const sc = SCENARIOS.find((s) => s.id === sid)!
  const [runs, setRuns] = useState<RunState[]>([])
  const [cursor, setCursor] = useState(0)
  const [auto, setAuto] = useState(false)
  const [comet, setComet] = useState<[SeatKey, SeatKey] | null>(null)
  const ctx = useRef<Record<string, any>>({})
  const switchSeat = useSwitchSeat()
  const startStory = useStory((s) => s.start)
  const path = sc.steps.map((s) => s.seat)

  const reset = () => { setRuns(sc.steps.map(() => ({ status: 'idle' }))); setCursor(0); setAuto(false); ctx.current = {}; setComet(null) }
  useEffect(reset, [sid]) // eslint-disable-line react-hooks/exhaustive-deps

  const step = async () => {
    const i = cursor
    if (i >= sc.steps.length) return
    setRuns((r) => r.map((x, j) => (j === i ? { status: 'running' } : x)))
    if (i > 0) { setComet([sc.steps[i - 1].seat, sc.steps[i].seat]); await new Promise((r) => setTimeout(r, 1100)) }
    try {
      const result = await sc.steps[i].run(ctx.current)
      setRuns((r) => r.map((x, j) => (j === i ? { status: 'done', result } : x)))
      setCursor(i + 1)
    } catch (e: any) {
      setRuns((r) => r.map((x, j) => (j === i ? { status: 'error', error: e.message } : x)))
      setAuto(false)
    }
    setComet(null)
  }
  useEffect(() => {
    if (!auto) return
    if (cursor >= sc.steps.length) { setAuto(false); return }
    if (runs[cursor]?.status === 'running') return
    const t = setTimeout(step, cursor === 0 ? 100 : 700)
    return () => clearTimeout(t)
  }, [auto, cursor, runs]) // eslint-disable-line react-hooks/exhaustive-deps

  const active = runs.findIndex((r) => r.status === 'running')
  const finished = cursor >= sc.steps.length

  return (
    <Page kicker="One request, many seats" title="Relay"
      actions={<><button onClick={() => startStory('cnl')} className="btn-polaris flex items-center gap-2 rounded-full px-4 py-2 text-xs text-void"><Clapperboard className="size-4" />Watch the whole story</button><DataBadge kind="synthetic" source="Runs the real API as each seat; writes to the demo database" /></>}>
      <Card pad={false} className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
          <p className="max-w-2xl text-sm text-dust">{sc.line}</p>
          <div className="flex items-center gap-2">
            <button onClick={() => startStory(sc.id)} className="btn-ghost flex items-center gap-1.5 rounded-full px-3 py-2 text-xs text-polaris"><Clapperboard className="size-3.5" />Walk through it in the product</button>
            <button onClick={reset} className="btn-ghost flex items-center gap-1.5 rounded-full px-3 py-2 text-xs"><RotateCcw className="size-3.5" />Reset</button>
            <button onClick={step} disabled={finished || active >= 0} className="btn-ghost flex items-center gap-1.5 rounded-full px-3 py-2 text-xs disabled:opacity-40"><SkipForward className="size-3.5" />Next hand-off</button>
            <button onClick={() => (finished ? (reset(), setTimeout(() => setAuto(true), 50)) : setAuto((v) => !v))} className="btn-polaris flex items-center gap-1.5 rounded-full px-4 py-2 text-xs">
              {auto ? <><Pause className="size-3.5" />Pause</> : <><Play className="size-3.5" />{finished ? 'Replay' : 'Play the relay'}</>}
            </button>
          </div>
        </div>
        <div className="px-2 pb-2 md:px-6">
          <SeatSky path={path} active={active >= 0 ? sc.steps[active].seat : null} comet={comet} done={Math.max(0, cursor - 1)} onSeat={(k) => switchSeat(k, sc.steps.find((s) => s.seat === k)?.screen)} />
        </div>
        <p className="border-t border-star/[0.06] px-5 py-2.5 text-[11.5px] text-dust">Click any seat to sign in as that person and see the request where they would see it.</p>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-[320px_1fr]">
        <div className="space-y-2">
          {SCENARIOS.map((s, i) => (
            <motion.button key={s.id} onClick={() => setSid(s.id)} whileHover={{ x: 3 }}
              className={`pane w-full p-4 text-left transition-colors ${s.id === sid ? '!border-polaris/40' : ''}`}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-dust">Case 0{i + 1}</span>
                <span className="flex -space-x-1.5">{s.steps.map((st, j) => <span key={j} className="grid size-5 place-items-center rounded-full text-[8px] font-bold text-void ring-2 ring-dome" style={{ background: SEATS[st.seat].tone }}>{initials(SEATS[st.seat].name)}</span>)}</span>
              </div>
              <p className="mt-2 font-display text-lg font-semibold tracking-tight">{s.title} <em className="text-polaris">{s.accent}</em></p>
              <p className="mt-1 line-clamp-2 text-xs text-dust">{s.line}</p>
            </motion.button>
          ))}
        </div>

        <Card title={<>{sc.title} <em className="text-polaris">{sc.accent}</em> · {sc.steps.length} hand-offs</>} sub="Each step runs as that seat. Open it in their seat to see it exactly where they work.">
          <ol className="relative space-y-3">
            <span aria-hidden className="absolute bottom-4 left-[19px] top-4 w-px bg-star/10" />
            {sc.steps.map((st, i) => {
              const r = runs[i] ?? { status: 'idle' }
              const s = SEATS[st.seat]
              return (
                <motion.li key={`${sid}-${i}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                  className={`relative grid grid-cols-[40px_1fr] gap-3 rounded-[14px] p-2 transition-colors ${r.status === 'running' ? 'bg-polaris/[0.06]' : ''}`}>
                  <span className="relative z-10 grid size-10 place-items-center rounded-full text-xs font-bold text-void" style={{ background: s.tone, boxShadow: r.status !== 'idle' ? `0 0 18px -2px ${s.tone}` : undefined, opacity: r.status === 'idle' ? 0.55 : 1 }}>{initials(s.name)}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold">{s.name}</span><span className="text-sm text-dust">{st.verb}</span>
                      <span className="ml-auto flex items-center gap-1 text-xs">
                        {r.status === 'running' && <><Loader2 className="size-3.5 animate-spin text-polaris" /><span className="text-polaris">in flight</span></>}
                        {r.status === 'done' && <><CheckCircle2 className="size-3.5 text-good" /><span className="text-good">delivered</span></>}
                        {r.status === 'error' && <><TriangleAlert className="size-3.5 text-alert" /><span className="text-alert">blocked</span></>}
                      </span>
                    </div>
                    <AnimatePresence>
                      {(r.result || r.error) && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
                          <div className="mt-2 rounded-xl border border-star/[0.07] bg-star/[0.025] p-3">
                            {r.error ? <p className="text-sm text-alert">{r.error}</p> : (<>
                              <p className="font-medium text-star">{r.result!.headline}</p>
                              {r.result!.detail && <p className="mt-0.5 text-xs text-dust">{r.result!.detail}</p>}
                              {!!r.result!.facts?.length && <div className="mt-2 flex flex-wrap gap-2">{r.result!.facts.map(([k, v]) => <span key={k} className="rounded-full bg-star/[0.05] px-2 py-0.5 text-[11px]"><span className="text-dust">{k}</span> <span className="num">{v}</span></span>)}</div>}
                            </>)}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <button onClick={() => switchSeat(st.seat, st.screen)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-polaris hover:underline">
                      Open in {s.name.split(' ')[0]}’s seat · {st.screenLabel}<ArrowUpRight className="size-3" />
                    </button>
                  </div>
                </motion.li>
              )
            })}
          </ol>
          <Reasoning how="Each step signs in as that seat with its own role token and calls the same endpoints the screens use (deal desk, ChannelGuard, RebateIQ, ServicePulse, proposal link). Role checks are enforced by the API, so a step fails if that seat is not allowed to do it."
            why="PS1 asks for one view across divisions. Relay shows the same request arriving in the next person's queue, with nobody re-keying it." />
        </Card>
      </div>

      <Card className="mt-4" title="Hand-off ledger" sub="Recent requests between seats, as this seat is allowed to see them. Updates every 10 s.">
        <Ledger />
      </Card>
    </Page>
  )
}
