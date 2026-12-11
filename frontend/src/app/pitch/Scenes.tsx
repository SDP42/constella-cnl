import { AnimatePresence, motion } from 'motion/react'
import { Check, EyeOff, Hourglass, RotateCcw, Users, X } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { inr } from '@/lib/format'
import { EASE } from '../motion'
import { DIV_COLORS_MAP } from '../theme'
import { SCENES, type Overlay } from './script'

/** Full-screen scenes of the pitch: the problem as it is today, the "solved" stamps, and the before/after finale. */

export type PilotData = { kpis: Record<string, { uplift_pct: number; treatment: { mean: number }; control: { mean: number } }> } | null

const rise = (d = 0) => ({ initial: { opacity: 0, y: 22, filter: 'blur(8px)' }, animate: { opacity: 1, y: 0, filter: 'blur(0px)' }, exit: { opacity: 0, y: -12, filter: 'blur(6px)' }, transition: { duration: 0.8, ease: EASE, delay: d } })

function StarDust() {
  const dots = useMemo(() => {
    let s = 7
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: 90 }, () => ({ x: r() * 100, y: r() * 100, z: r() < 0.12 ? 2 : 1, d: r() * 5, o: 0.25 + r() * 0.6 }))
  }, [])
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute -left-40 -top-40 size-[640px] rounded-full bg-[#232a63] opacity-40 blur-[120px]" />
      <div className="absolute -bottom-52 right-[-10%] size-[720px] rounded-full bg-[#f6c66b] opacity-[0.07] blur-[140px]" />
      {dots.map((p, i) => (
        <span key={i} className="absolute rounded-full bg-star" style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.z, height: p.z, opacity: p.o, animation: `twinkle ${3 + p.d}s ease-in-out ${p.d}s infinite` }} />
      ))}
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_40%,transparent_55%,#05061a_100%)]" />
    </div>
  )
}

function Stage({ children }: { children: ReactNode }) {
  return (
    <motion.div className="fixed inset-0 z-[70] overflow-hidden bg-[#05061a]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, ease: EASE }}>
      <StarDust />
      <div className="relative mx-auto flex h-full w-full max-w-[1440px] flex-col justify-center px-8 pb-44 pt-14 md:px-14">{children}</div>
    </motion.div>
  )
}

function Kicker({ children, d = 0 }: { children: ReactNode; d?: number }) {
  return (
    <motion.p {...rise(d)} className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.28em] text-polaris">
      <span className="size-1.5 rotate-45 bg-polaris shadow-[0_0_10px_#f6c66b]" />{children}
    </motion.p>
  )
}

function Symptom({ on, children, tone = '#ff6b7a' }: { on: boolean; children: ReactNode; tone?: string }) {
  return (
    <AnimatePresence>
      {on && (
        <motion.li initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, ease: EASE }}
          className="flex items-start gap-3 rounded-2xl border border-star/[0.07] bg-star/[0.03] px-4 py-3 text-[15px] leading-snug text-star/90">
          <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: tone, boxShadow: `0 0 12px ${tone}` }} />{children}
        </motion.li>
      )}
    </AnimatePresence>
  )
}

function ProblemFrame({ n, emits, keys, symptoms, children }: { n: 1 | 2 | 3; emits: Set<string>; keys: string[]; symptoms: ReactNode[]; children: ReactNode }) {
  const sc = SCENES[n]
  return (
    <Stage>
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div>
          <Kicker>Problem {sc.n} · as it is today</Kicker>
          <motion.h2 {...rise(0.1)} className="display mt-5 text-[clamp(2.6rem,4.6vw,4.6rem)] text-star">
            {sc.title} <em className="serif font-normal text-polaris">{sc.accent}</em>
          </motion.h2>
          <motion.p {...rise(0.25)} className="mt-4 inline-flex rounded-full border border-polaris/30 bg-polaris/[0.06] px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris">{sc.ps}</motion.p>
          <ul className="mt-7 space-y-2.5">{symptoms.map((s, i) => <Symptom key={i} on={emits.has(keys[i])}>{s}</Symptom>)}</ul>
        </div>
        <motion.div {...rise(0.35)} className="relative min-h-[420px]">{children}</motion.div>
      </div>
    </Stage>
  )
}

// ── problem 1: five ledgers, five names ──────────────────────────────────────────────────
const LEDGERS = [
  { sys: 'SAP Business One', div: 'EB', name: 'Om Sai Sahyadri Peripherals', gst: '27AABCO4••••1Z5' },
  { sys: 'Tally Prime', div: 'HON', name: 'Om Sai Sahyadri Peripherals - Pune', gst: '27AABCO4••••1Z5' },
  { sys: 'Zoho Books', div: 'FMSG', name: 'Om Sai Peripherals - Pune', gst: '—' },
  { sys: 'Tally Prime', div: 'FMCT', name: 'Om SSP', gst: '27AABCO4••••1Z8' },
  { sys: 'Excel sheet', div: 'SVC', name: 'om sai sahyadri peripherals private limited', gst: '—' },
]
const FILL = ['Galaxy Tech Systems', 'Zenith Infosys Traders', 'Prime Spark Hospitals', 'Orbit Everest Solutions', 'Silverline Computers', 'Pixel Solutions', 'Aryan Peripherals']

function Problem1({ emits }: { emits: Set<string> }) {
  const on = emits.has('ledgers'), dup = emits.has('dupes'), blind = emits.has('blind')
  return (
    <ProblemFrame n={1} emits={emits} keys={['ledgers', 'dupes', 'blind']} symptoms={[
      <>Five divisions, <b className="text-star">five separate customer lists</b>: SAP, Tally, Zoho, Excel</>,
      <>The same partner appears <b className="text-star">3–5 times</b>, spelt differently</>,
      <>Nobody sees the whole wallet: about <b className="text-star">86%</b> of a partner’s tech spend goes elsewhere</>,
    ]}>
      <div className="relative h-[460px]">
        {LEDGERS.map((l, i) => {
          const c = DIV_COLORS_MAP[l.div]
          return (
            <motion.div key={i} className="absolute w-[min(360px,40vw)] rounded-2xl border border-star/10 bg-[#0e1128] shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)]"
              initial={{ opacity: 0, x: 60, y: 40, rotate: 0 }}
              animate={on ? { opacity: 1, x: (i % 3) * 70 + (i > 2 ? 35 : 0), y: i * 72, rotate: (i - 2) * 2.2 } : { opacity: 0, x: 60, y: 40 }}
              transition={{ duration: 0.9, ease: EASE, delay: i * 0.12 }} style={{ zIndex: i }}>
              <div className="flex items-center gap-2 border-b border-star/[0.07] px-3.5 py-2">
                <span className="flex gap-1">{[0, 1, 2].map((d) => <span key={d} className="size-2 rounded-full bg-star/15" />)}</span>
                <span className="ml-1 text-[12px] font-semibold text-star">{l.sys}</span>
                <span className="ml-auto rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold" style={{ background: `${c}22`, color: c }}>{l.div}</span>
              </div>
              <div className="px-3.5 py-2 text-[11.5px]">
                <div className="grid grid-cols-[1fr_120px] gap-2 pb-1 font-mono text-[9.5px] uppercase tracking-wider text-dust/70"><span>Customer</span><span>GSTIN</span></div>
                <div className="grid grid-cols-[1fr_120px] gap-2 py-1 text-dust/60"><span className="truncate">{FILL[i]}</span><span className="num">27AAC••••</span></div>
                <motion.div className="grid grid-cols-[1fr_120px] gap-2 rounded-lg px-1.5 py-1"
                  animate={dup ? { backgroundColor: 'rgba(255,107,122,0.16)', color: '#ffd1d6' } : { backgroundColor: 'rgba(0,0,0,0)', color: '#ece4d6' }} transition={{ duration: 0.5, delay: i * 0.1 }}>
                  <span className="truncate font-medium">{l.name}</span><span className="num">{l.gst}</span>
                </motion.div>
                <div className="grid grid-cols-[1fr_120px] gap-2 py-1 text-dust/60"><span className="truncate">{FILL[i + 1]}</span><span className="num">29AAD••••</span></div>
              </div>
            </motion.div>
          )
        })}
        <AnimatePresence>
          {dup && (
            <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: EASE, delay: 0.4 }}
              className="absolute right-0 top-0 z-10 rounded-2xl border border-alert/40 bg-[#2a1020]/90 px-4 py-2.5 text-sm text-[#ffd1d6] backdrop-blur">
              <b className="num text-lg text-alert">5</b> records · <b>1</b> real partner
            </motion.div>
          )}
          {blind && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}
              className="absolute bottom-0 left-1/2 z-10 flex -translate-x-1/2 items-center gap-4 rounded-[22px] border border-star/10 bg-[#0c0f26]/95 px-6 py-4 shadow-[0_30px_80px_-20px_#000] backdrop-blur">
              <EyeOff className="size-7 text-alert" />
              <div><p className="num text-3xl tracking-[-0.04em] text-star">~86%</p><p className="text-xs text-dust">of the partner’s tech wallet, invisible to every division</p></div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ProblemFrame>
  )
}

// ── problem 2: two boxes and a classroom nobody sees ─────────────────────────────────────
function Plan({ show, value }: { show: boolean; value: boolean }) {
  const desks: [number, number][] = []
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) desks.push([92 + c * 96, 130 + r * 70])
  const ghost = { fill: 'none', stroke: '#f6c66b', strokeDasharray: '6 6' }
  return (
    <svg viewBox="0 0 520 380" className="w-full">
      <defs><filter id="pglow"><feGaussianBlur stdDeviation="3" /><feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
      <motion.rect x="20" y="40" width="480" height="320" rx="18" fill="#0e1128" stroke="rgba(236,228,214,.12)" initial={{ opacity: 0 }} animate={{ opacity: show ? 1 : 0.3 }} />
      {/* panel on the front wall (owned) */}
      <rect x="170" y="48" width="180" height="16" rx="4" fill={DIV_COLORS_MAP.EB} />
      <text x="260" y="88" textAnchor="middle" className="fill-star text-[11px]">Interactive panel · owned</text>
      {/* projector (owned) */}
      <rect x="420" y="70" width="34" height="18" rx="4" fill={DIV_COLORS_MAP.EB} opacity="0.85" />
      <text x="437" y="104" textAnchor="middle" className="fill-dust text-[10px]">Projector</text>
      {desks.map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 30} y={y - 12} width="60" height="22" rx="5" fill="#1c2246" />
          <rect x={x - 8} y={y - 8} width="16" height="12" rx="2" fill={DIV_COLORS_MAP.EB} opacity="0.9" />
        </g>
      ))}
      {/* missing: cabling backbone + hubs + AMC */}
      <motion.g initial={{ opacity: 0 }} animate={show ? { opacity: [0.45, 1, 0.45] } : { opacity: 0 }} transition={{ duration: 2.2, repeat: Infinity }} filter="url(#pglow)">
        <path d="M40,330 L40,118 M40,118 L470,118 M40,188 L470,188 M40,258 L470,258" {...ghost} strokeWidth="2.5" />
        {[118, 188, 258].map((y) => <rect key={y} x="474" y={y - 9} width="18" height="18" rx="4" {...ghost} strokeWidth="2" />)}
        <circle cx="70" cy="330" r="20" {...ghost} strokeWidth="2" />
        <text x="70" y="334" textAnchor="middle" className="fill-polaris text-[10px] font-bold">AMC</text>
      </motion.g>
      {show && (
        <g>
          <text x="130" y="350" className="fill-polaris text-[11px]">Cabling · hubs · service plan: missing</text>
        </g>
      )}
      <AnimatePresence>
        {value && (
          <motion.g initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <rect x="300" y="298" width="196" height="50" rx="12" fill="#f6c66b" />
            <text x="398" y="318" textAnchor="middle" className="fill-void text-[11px] font-bold">Missing third ≈ ₹8 L hardware</text>
            <text x="398" y="336" textAnchor="middle" className="fill-void text-[11px] font-bold">+ ₹5 L / yr annuity</text>
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  )
}

function Problem2({ emits }: { emits: Set<string> }) {
  const slips = emits.has('slips'), plan = emits.has('plan'), value = emits.has('value')
  const SLIPS = [
    { team: 'Team A · Enterprise', item: 'Interactive flat panels', qty: '× 12', c: DIV_COLORS_MAP.EB },
    { team: 'Team B · Enterprise', item: 'Mini PCs', qty: '× 12', c: DIV_COLORS_MAP.EB },
    { team: 'Team B · Enterprise', item: 'Projectors', qty: '× 2', c: DIV_COLORS_MAP.EB },
  ]
  return (
    <ProblemFrame n={2} emits={emits} keys={['slips', 'plan', 'value']} symptoms={[
      <>Partners buy <b className="text-star">box by box</b>, from different teams, on different invoices</>,
      <>Together they are <b className="text-star">two thirds of a Smart Classroom</b>, and nobody notices</>,
      <>The missing third plus a service contract is <b className="text-star">the bigger sale</b>; services are ~1% of revenue today</>,
    ]}>
      <div className="grid items-center gap-5 md:grid-cols-[200px_1fr]">
        <div className="space-y-3">
          {SLIPS.map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, x: -30, rotate: -4 }} animate={slips ? { opacity: 1, x: 0, rotate: (i - 1) * 1.5 } : {}} transition={{ duration: 0.7, ease: EASE, delay: i * 0.15 }}
              className="rounded-xl border border-dashed border-star/15 bg-[#0e1128] p-3 shadow-[0_20px_40px_-20px_#000]">
              <p className="font-mono text-[9.5px] uppercase tracking-wider text-dust">Invoice · {s.team}</p>
              <p className="mt-1 text-[13px] font-medium text-star">{s.item} <span className="num text-dust">{s.qty}</span></p>
              <span className="mt-1.5 block h-0.5 w-10 rounded-full" style={{ background: s.c }} />
            </motion.div>
          ))}
        </div>
        <div className="relative">
          <Plan show={plan} value={value} />
          <AnimatePresence>
            {plan && (
              <motion.div initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: EASE }} className="absolute -top-3 right-2 flex items-center gap-3 rounded-2xl bg-[#0c0f26]/95 px-4 py-2.5 ring-1 ring-polaris/30 backdrop-blur">
                <svg viewBox="0 0 40 40" className="size-11 -rotate-90"><circle cx="20" cy="20" r="16" fill="none" stroke="rgba(236,228,214,.1)" strokeWidth="5" /><motion.circle cx="20" cy="20" r="16" fill="none" stroke="#7c9bff" strokeWidth="5" strokeLinecap="round" strokeDasharray="100.5" initial={{ strokeDashoffset: 100.5 }} animate={{ strokeDashoffset: 100.5 * 0.33 }} transition={{ duration: 1.2, ease: EASE }} /></svg>
                <div><p className="num text-xl text-star">67%</p><p className="text-[11px] text-dust">of a Smart Classroom</p></div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </ProblemFrame>
  )
}

// ── problem 3: a lead bouncing between divisions, decaying ───────────────────────────────
function Problem3({ emits }: { emits: Set<string> }) {
  const bounce = emits.has('bounce'), stale = emits.has('stale'), hire = emits.has('hire')
  const lanes = ['EB', 'HON', 'FMSG', 'FMCT', 'SVC']
  return (
    <ProblemFrame n={3} emits={emits} keys={['bounce', 'stale', 'hire']} symptoms={[
      <>A solution spans divisions, so <b className="text-star">no one owns it</b> and no one shares credit</>,
      <>Leads go stale: each rep juggles <b className="text-star">40–180 accounts</b> with no ranking</>,
      <>Headcount <b className="text-star">cannot grow</b> with a 5,000-product portfolio</>,
    ]}>
      <div className="relative h-[440px]">
        <div className="grid h-[300px] grid-cols-5 gap-2.5">
          {lanes.map((d) => (
            <div key={d} className="relative rounded-2xl border border-star/[0.06] bg-star/[0.02]">
              <p className="px-3 pt-2.5 font-mono text-[10px] font-bold tracking-wider" style={{ color: DIV_COLORS_MAP[d] }}>{d}</p>
              <p className="px-3 text-[10px] text-dust">“not mine”</p>
            </div>
          ))}
        </div>
        <motion.div className="absolute top-[110px] w-[19%] rounded-2xl border border-polaris/50 bg-[#151a38] p-3 shadow-[0_0_40px_-8px_#f6c66b]"
          initial={{ left: '0%', opacity: 0 }}
          animate={bounce ? { left: ['0%', '40.5%', '20.2%', '81%', '60.7%', '0%'], opacity: 1, rotate: [0, -4, 3, -3, 4, 0] } : { opacity: 0 }}
          transition={{ duration: 6, ease: 'easeInOut', repeat: Infinity }}>
          <p className="font-mono text-[9px] uppercase tracking-wider text-polaris">Solution lead</p>
          <p className="mt-0.5 text-[12.5px] font-semibold leading-tight text-star">Smart Classroom · TechNova</p>
          <p className="mt-1 text-[11px] text-dust">Owner: <b className="text-alert">?</b></p>
        </motion.div>
        <div className="mt-5 grid grid-cols-[1fr_auto] items-center gap-4">
          <div>
            <div className="flex items-center justify-between text-xs"><span className="flex items-center gap-1.5 text-dust"><Hourglass className="size-3.5 text-caution" />Value-at-stake, decaying</span><span className="num text-caution">≈ ₹4.5 L / day network-wide</span></div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-star/[0.06]">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-caution to-alert" initial={{ width: '100%' }} animate={bounce ? { width: ['100%', '18%'] } : {}} transition={{ duration: 9, ease: 'easeOut', repeat: Infinity, repeatDelay: 0.6 }} />
            </div>
          </div>
          <AnimatePresence>
            {stale && (
              <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="flex items-center gap-3 rounded-2xl bg-[#151a38] px-4 py-2.5 ring-1 ring-star/10">
                <Users className="size-5 text-ice" /><div><p className="num text-lg leading-none text-star">40–180</p><p className="text-[10.5px] text-dust">accounts per rep</p></div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {hire && (
            <motion.svg initial={{ opacity: 0 }} animate={{ opacity: 1 }} viewBox="0 0 400 70" className="mt-4 w-full">
              <motion.path d="M10,62 C120,58 200,40 390,6" fill="none" stroke="#f6c66b" strokeWidth="2.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: EASE }} />
              <motion.path d="M10,56 L390,52" fill="none" stroke="#aba6bc" strokeWidth="2" strokeDasharray="5 5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: EASE }} />
              <text x="300" y="14" className="fill-polaris text-[11px]">Portfolio · SKUs</text>
              <text x="300" y="46" className="fill-dust text-[11px]">Sales headcount</text>
            </motion.svg>
          )}
        </AnimatePresence>
      </div>
    </ProblemFrame>
  )
}

// ── solved stamps ───────────────────────────────────────────────────────────────────────
const SOLVED: Record<1 | 2 | 3, { points: string[]; ps: string }> = {
  1: { ps: 'PS1 point 1 · Model the data', points: ['1,698 raw records → 600 golden partners, 99% precision', 'Wallet gap in plain sight: ~1% share, ₹3+ crore leaking', 'Next best product, with peer adoption and reasons'] },
  2: { ps: 'PS1 point 2 · Detect the opportunity', points: ['Smart Classroom 67% owned → the gap is detected and drawn', 'Bill of materials + 3-year annuity on one PO, stock-checked', '79% of future gross profit captured vs 51% for popularity'] },
  3: { ps: 'PS1 points 3 & 4 · Capture, route, scale', points: ['One owner, 70/30 split credit, overlaps merged', 'SLA ladder L1 → L4: no lead dies silently', '~2/3 of the workflow automated: no new headcount'] },
}

function Solved({ n }: { n: 1 | 2 | 3 }) {
  const s = SOLVED[n], sc = SCENES[n]
  return (
    <Stage>
      <div className="grid items-center gap-12 md:grid-cols-[auto_1fr]">
        <div className="relative mx-auto grid size-56 place-items-center">
          <motion.div className="absolute inset-0 rounded-full bg-polaris/20 blur-3xl" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.2, ease: EASE }} />
          <svg viewBox="0 0 120 120" className="relative size-full">
            <motion.circle cx="60" cy="60" r="54" fill="none" stroke="#f6c66b" strokeWidth="3" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: EASE }} />
            <motion.path d="M36 62 L53 78 L86 44" fill="none" stroke="#f6c66b" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, ease: EASE, delay: 0.7 }} />
          </svg>
        </div>
        <div>
          <Kicker>Problem {sc.n} · {s.ps}</Kicker>
          <motion.h2 {...rise(0.2)} className="display mt-4 text-[clamp(3rem,6vw,6rem)] text-star">Solved<span className="text-polaris">.</span></motion.h2>
          <motion.p {...rise(0.3)} className="mt-2 text-lg text-dust">{sc.title} <em className="serif text-star">{sc.accent}</em>, no longer.</motion.p>
          <ul className="mt-7 grid gap-2.5 md:max-w-2xl">
            {s.points.map((p, i) => (
              <motion.li key={p} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, ease: EASE, delay: 0.9 + i * 0.35 }}
                className="flex items-center gap-3 rounded-2xl border border-polaris/15 bg-polaris/[0.04] px-4 py-3 text-[15px] text-star">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-polaris text-void"><Check className="size-3.5" strokeWidth={3} /></span>{p}
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </Stage>
  )
}

// ── intro ───────────────────────────────────────────────────────────────────────────────
function Intro({ emits }: { emits: Set<string> }) {
  const brand = emits.has('brand')
  return (
    <Stage>
      <AnimatePresence mode="wait">
        {!brand ? (
          <motion.div key="facts" className="mx-auto w-full max-w-5xl text-center" exit={{ opacity: 0, y: -30, filter: 'blur(10px)' }} transition={{ duration: 0.6, ease: EASE }}>
            <Kicker><span className="mx-auto">Creative Newtech × E-Cell IIT Bombay · Problem Statement 1</span></Kicker>
            <motion.h1 {...rise(0.15)} className="display mt-6 text-[clamp(2.8rem,5.4vw,5.4rem)] text-star">Beyond <em className="serif font-normal text-polaris">distribution</em></motion.h1>
            <div className="mt-10 grid grid-cols-3 gap-4">
              {[['5,000+', 'products'], ['25+', 'brands'], ['10,000+', 'B2B partners']].map(([v, l], i) => (
                <AnimatePresence key={l}>{emits.has('stats') && (
                  <motion.div {...rise(i * 0.18)} className="rounded-[22px] border border-star/[0.08] bg-star/[0.03] px-4 py-6">
                    <p className="num text-[clamp(2rem,3.6vw,3.4rem)] tracking-[-0.04em] text-star">{v}</p><p className="mt-1 text-sm text-dust">{l}</p>
                  </motion.div>
                )}</AnimatePresence>
              ))}
            </div>
            <AnimatePresence>
              {emits.has('divs') && (
                <motion.div {...rise(0)} className="mx-auto mt-10 max-w-3xl">
                  <div className="grid grid-cols-5 gap-2">
                    {Object.entries(DIV_COLORS_MAP).map(([d, c], i) => {
                      const fill = Math.max(0, Math.min(1, 1.44 - i))
                      return (
                        <div key={d} className="relative h-14 overflow-hidden rounded-xl border" style={{ borderColor: `${c}55` }}>
                          <motion.div className="absolute inset-y-0 left-0" style={{ background: `linear-gradient(90deg, ${c}, ${c}aa)`, boxShadow: `0 0 30px ${c}` }} initial={{ width: 0 }} animate={{ width: `${fill * 100}%` }} transition={{ duration: 1, ease: EASE, delay: 0.3 + i * 0.25 }} />
                          <span className="absolute left-3 top-2 font-mono text-[10px] font-bold" style={{ color: fill > 0.5 ? '#05061a' : c }}>{d}</span>
                        </div>
                      )
                    })}
                  </div>
                  <p className="mt-4 text-lg text-dust">The average partner buys from <b className="num text-star">1.44</b> of <b className="num text-star">5</b> divisions</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div key="brand" className="mx-auto w-full max-w-6xl text-center">
            <motion.p {...rise(0)} className="font-mono text-[11px] uppercase tracking-[0.34em] text-polaris">Account-twin revenue intelligence</motion.p>
            <motion.h1 initial={{ opacity: 0, scale: 0.92, filter: 'blur(14px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={{ duration: 1.1, ease: EASE }}
              className="display mt-4 bg-gradient-to-b from-star to-star/60 bg-clip-text text-[clamp(4.5rem,11vw,10rem)] text-transparent">Constella</motion.h1>
            <motion.p {...rise(0.4)} className="mt-2 text-[clamp(1.1rem,1.8vw,1.6rem)] text-dust">One partner. Every division. <em className="serif text-polaris">One view.</em></motion.p>
            <div className="mt-12 grid gap-3 md:grid-cols-4">
              {SCENES.slice(1).map((s, i) => (
                <AnimatePresence key={s.key}>{emits.has('chapters') && (
                  <motion.div {...rise(i * 0.2)} className="rounded-[20px] border border-star/[0.08] bg-[#0e1128]/80 p-4 text-left">
                    <p className="num text-sm text-polaris">{s.n}</p>
                    <p className="mt-2 text-[15px] font-semibold leading-snug text-star">{s.title} <em className="serif font-normal text-polaris">{s.accent}</em></p>
                    <p className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.16em] text-dust">{s.ps}</p>
                  </motion.div>
                )}</AnimatePresence>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Stage>
  )
}

// ── finale: before / after ──────────────────────────────────────────────────────────────
const ROWS = [
  { dim: 'Customer view', before: 'Five ledgers · each partner duplicated 3–5×', after: 'One golden record per partner · 99% match precision' },
  { dim: 'What gets sold', before: 'Box by box · services ~1% of revenue', after: 'Solutions + annuity ranked by profit · 79% of GP captured' },
  { dim: 'Ownership', before: 'Cross-division leads with no owner, decaying', after: 'One owner, split credit, SLA ladder L1 → L4' },
  { dim: 'Proof', before: 'No control group · results cannot be proven', after: '20% randomised control · written scale-or-stop rule' },
]

function Compare({ emits }: { emits: Set<string> }) {
  return (
    <Stage>
      <Kicker>Proof · PS1 point 5</Kicker>
      <motion.h2 {...rise(0.1)} className="display mt-4 text-[clamp(2.6rem,4.8vw,4.8rem)] text-star">Before <em className="serif font-normal text-polaris">and after</em></motion.h2>
      <div className="mt-9 grid grid-cols-[170px_1fr_1fr] gap-x-4 gap-y-3">
        <span />
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-dust"><span className="size-2 rounded-full bg-alert" />Today, in silos</p>
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-polaris"><span className="size-2 rounded-full bg-polaris shadow-[0_0_10px_#f6c66b]" />With Constella</p>
        {ROWS.map((r, i) => (
          <div key={r.dim} className="contents">
            <p className="self-center text-[15px] font-semibold text-star">{r.dim}</p>
            <div className="min-h-[68px]"><AnimatePresence>{emits.has(`b${i + 1}`) && (
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.55, ease: EASE }}
                className="flex h-full items-center gap-3 rounded-2xl border border-alert/20 bg-alert/[0.05] px-4 py-3 text-[14.5px] text-star/75">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-alert/15 text-alert"><X className="size-3.5" strokeWidth={3} /></span>{r.before}
              </motion.div>
            )}</AnimatePresence></div>
            <div className="min-h-[68px]"><AnimatePresence>{emits.has(`a${i + 1}`) && (
              <motion.div initial={{ opacity: 0, x: -20, filter: 'blur(6px)' }} animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }} transition={{ duration: 0.6, ease: EASE }}
                className="flex h-full items-center gap-3 rounded-2xl border border-polaris/35 bg-gradient-to-r from-polaris/[0.12] to-polaris/[0.03] px-4 py-3 text-[14.5px] font-medium text-star shadow-[0_0_40px_-18px_#f6c66b]">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-polaris text-void"><Check className="size-3.5" strokeWidth={3} /></span>{r.after}
              </motion.div>
            )}</AnimatePresence></div>
          </div>
        ))}
      </div>
    </Stage>
  )
}

const KPI = [
  { k: 'cross_sell_rate', label: 'Cross-sell rate', emit: 'k1', rate: true },
  { k: 'solution_attach_rate', label: 'Solution attach', emit: 'k2', rate: true },
  { k: 'arr_per_account', label: 'Annuity per partner', emit: 'k3', rate: false },
  { k: 'gp_per_account', label: 'Gross profit per partner', emit: 'k3', rate: false },
  { k: 'revenue_per_account', label: 'Revenue per partner', emit: 'k3', rate: false },
]
const FALLBACK = { cross_sell_rate: [0.225, 0.295, 31.2], solution_attach_rate: [0.268, 0.383, 42.9], arr_per_account: [108635, 167938, 54.6], gp_per_account: [95695, 147189, 53.8], revenue_per_account: [341978, 537193, 57.1] } as Record<string, number[]>

function Impact({ emits, pilot }: { emits: Set<string>; pilot: PilotData }) {
  const rows = KPI.map((x) => {
    const p = pilot?.kpis?.[x.k]
    const [c, t, u] = p ? [p.control.mean, p.treatment.mean, p.uplift_pct] : FALLBACK[x.k]
    return { ...x, c, t, u }
  })
  const fmt = (v: number, rate: boolean) => (rate ? `${(v * 100).toFixed(1)}%` : inr(v))
  return (
    <Stage>
      <Kicker>Proof · 6-month pilot vs randomised control</Kicker>
      <motion.h2 {...rise(0.1)} className="display mt-4 text-[clamp(2.6rem,4.8vw,4.8rem)] text-star">What it brings <em className="serif font-normal text-polaris">to the table</em></motion.h2>
      <div className="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-3.5">
          {rows.map((r) => {
            const on = emits.has(r.emit), max = Math.max(r.c, r.t) || 1
            return (
              <motion.div key={r.k} animate={{ opacity: on ? 1 : 0.18 }} transition={{ duration: 0.5 }} className="grid grid-cols-[170px_1fr_86px] items-center gap-4">
                <p className="text-[14px] font-medium text-star">{r.label}</p>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2"><motion.div className="h-3 rounded-full bg-star/25" initial={{ width: 0 }} animate={{ width: on ? `${(r.c / max) * 100}%` : 0 }} transition={{ duration: 0.9, ease: EASE }} /><span className="num shrink-0 text-[11px] text-dust">{fmt(r.c, r.rate)}</span></div>
                  <div className="flex items-center gap-2"><motion.div className="h-3 rounded-full bg-gradient-to-r from-polaris to-good shadow-[0_0_18px_-2px_#f6c66b]" initial={{ width: 0 }} animate={{ width: on ? `${(r.t / max) * 100}%` : 0 }} transition={{ duration: 1.1, ease: EASE, delay: 0.15 }} /><span className="num shrink-0 text-[11px] text-star">{fmt(r.t, r.rate)}</span></div>
                </div>
                <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={on ? { scale: 1, opacity: 1 } : {}} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.5 }}
                  className="num justify-self-end rounded-full bg-good/15 px-3 py-1 text-sm font-semibold text-good">+{r.u.toFixed(0)}%</motion.span>
              </motion.div>
            )
          })}
          <p className="flex gap-4 pt-1 text-[11px] text-dust"><span className="flex items-center gap-1.5"><span className="h-2 w-5 rounded-full bg-star/25" />Control (no Constella)</span><span className="flex items-center gap-1.5"><span className="h-2 w-5 rounded-full bg-gradient-to-r from-polaris to-good" />With Constella</span><span>· month 6, 300 Monte-Carlo runs, synthetic network</span></p>
        </div>
        <AnimatePresence>
          {emits.has('be') && (
            <motion.div {...rise(0)} className="feature flex flex-col justify-center rounded-[26px] p-7">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris">Economics</p>
              <p className="num mt-3 text-[clamp(2.4rem,4vw,3.6rem)] leading-none tracking-[-0.04em] text-star">&lt; 0.5%</p>
              <p className="mt-2 text-[15px] text-star/85">wallet-share gain to break even</p>
              <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-star/[0.04] p-3"><p className="num text-xl text-star">₹17.7 Cr</p><p className="text-[11px] text-dust">revenue per 1% wallet gain</p></div>
                <div className="rounded-xl bg-star/[0.04] p-3"><p className="num text-xl text-star">3–4 mo</p><p className="text-[11px] text-dust">pilot payback</p></div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {emits.has('tag') && (
          <motion.div initial={{ opacity: 0, y: 24, filter: 'blur(10px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.9, ease: EASE }} className="mt-10 text-center">
            <p className="display text-[clamp(2rem,4vw,3.8rem)] text-star">Constella<span className="text-polaris">.</span> <span className="text-dust">One partner. Every division.</span> <em className="serif font-normal text-polaris">One view.</em></p>
          </motion.div>
        )}
      </AnimatePresence>
    </Stage>
  )
}

export function EndCard({ partial, onReplay, onChoose, onExplore, onHome }: { partial?: boolean; onReplay: () => void; onChoose: () => void; onExplore: () => void; onHome: () => void }) {
  return (
    <Stage>
      <div className="mx-auto max-w-3xl text-center">
        <Kicker><span className="mx-auto">Team Outliers · Constella</span></Kicker>
        <motion.h2 {...rise(0.1)} className="display mt-5 text-[clamp(3rem,6vw,6rem)] text-star">Thank <em className="serif font-normal text-polaris">you</em></motion.h2>
        <motion.p {...rise(0.25)} className="mx-auto mt-4 max-w-xl text-lg text-dust">Everything you just saw is the working prototype, running on live data. Take any seat and try it yourself.</motion.p>
        <motion.div {...rise(0.4)} className="mt-9 flex flex-wrap justify-center gap-3">
          <button onClick={onExplore} className="btn-polaris rounded-full px-6 py-3 text-sm">Explore the prototype</button>
          <button onClick={onReplay} className="btn-ghost flex items-center gap-2 rounded-full px-6 py-3 text-sm"><RotateCcw className="size-4" />{partial ? 'Replay this chapter' : 'Replay the pitch'}</button>
          <button onClick={onChoose} className="btn-ghost rounded-full px-6 py-3 text-sm">Choose another chapter</button>
          <button onClick={onHome} className="btn-ghost rounded-full px-6 py-3 text-sm">Back to the landing page</button>
        </motion.div>
      </div>
    </Stage>
  )
}

export function SceneOverlay({ kind, emits, pilot }: { kind: Overlay; emits: Set<string>; pilot: PilotData }) {
  switch (kind) {
    case 'intro': return <Intro emits={emits} />
    case 'problem1': return <Problem1 emits={emits} />
    case 'problem2': return <Problem2 emits={emits} />
    case 'problem3': return <Problem3 emits={emits} />
    case 'solved1': return <Solved n={1} />
    case 'solved2': return <Solved n={2} />
    case 'solved3': return <Solved n={3} />
    case 'compare': return <Compare emits={emits} />
    case 'impact': return <Impact emits={emits} pilot={pilot} />
  }
}
