import { motion, AnimatePresence } from 'motion/react'
import { ArrowRight, Check, EyeOff, Lock, Minus, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth, type Role } from '@/lib/auth'
import { EASE } from '../motion'
import { Card, Page } from '../kit'
import { NAV } from '../AppShell'
import { SEAT_ORDER, SEATS, type SeatKey } from '../relay/engine'
import { useSwitchSeat } from '../relay/seatSwitch'
import { LENS_SCREENS, SHOWCASE, useLens } from '../lens/store'
import { api } from '@/lib/api'

/**
 * Who does what. One page that defines each seat: what it may see and do (mirrors ROLE_PERMISSIONS on the
 * server), the path it walks through the product and what each step hands to the next, and a before/after
 * for the screens that replace something CNL already has.
 */

type Step = { to: string; name: string; does: string; hands: string }
type Seat = {
  city: string; goal: string; pain: string
  can: string[]; cannot: string[]
  journey: Step[]
  before: string[]; after: string[]
}

const P: Record<SeatKey, Seat> = {
  priya: {
    city: 'Mumbai · West', goal: 'Grow gross profit on her enterprise and SI accounts', pain: "Can't see what her accounts buy from other divisions",
    can: ['See every partner in the West and any deal she owns', 'Act on her own deals: accept, contact, propose, close', 'Capture a lead from a call, visit or WhatsApp', 'Check stock, service, rebates, registrations and margin', 'Send a discount request to the deal desk'],
    cannot: ['See partners in other regions', 'Approve discounts or reassign deals', 'Merge or edit master data', 'See full GSTIN or PAN (masked)'],
    journey: [
      { to: '/app/inbox', name: 'Mission inbox', does: 'Ten actions ranked by what each delay would cost', hands: 'Opens the partner behind the top action' },
      { to: SHOWCASE, name: 'Account twin', does: 'One partner across every division: spend, wallet, whitespace', hands: 'Sends a whitespace gap to the composer' },
      { to: '/app/solutions', name: 'Solutions', does: 'A priced bill of materials across divisions', hands: 'Pulls in Meera when the bundle needs design' },
      { to: '/app/dealdesk', name: 'Deal desk', does: 'Discount request with margin impact', hands: 'Goes to Rakesh, with an SLA' },
      { to: '/app/annuity', name: 'Annuity ledger', does: 'AMC and subscriptions that renew from the win', hands: 'Feeds the next reorder back into the inbox' },
    ],
    before: ['Opens the ERP customer list: A to Z, last invoice, outstanding', 'Sees only Enterprise Business invoices for a partner', 'Calls four division desks to price a campus bundle', 'Emails her manager for a discount and waits', 'Finds out about a renewal when the partner calls'],
    after: ['Starts from ten ranked actions with the reason and the deadline', 'Sees the partner whole, with the categories they buy elsewhere', 'Builds the bundle in one composer with margin shown', 'Discount goes to the deal desk with an SLA clock', 'Renewals and reorders arrive as actions before they lapse'],
  },
  arjun: {
    city: 'Pune · West', goal: 'Push gadget and experiential brands to about 180 retailers', pain: 'Too many accounts, no idea who is ready for what',
    can: ['See every partner in the West and any deal he owns', 'Act on his own deals and capture leads', 'Plan visits and check stock before he goes', 'Track scheme and rebate progress per retailer'],
    cannot: ['See other regions', 'Approve discounts or claims', 'Edit master data', 'See full GSTIN or PAN'],
    journey: [
      { to: '/app/inbox', name: 'Mission inbox', does: 'Reorders due and retailers ready for a new brand', hands: 'Builds today\'s route from the top actions' },
      { to: '/app/beat', name: 'Beat plan', does: 'Visits ordered by readiness and distance', hands: 'Opens each stop\'s account twin' },
      { to: '/app/accounts', name: 'Account twins', does: 'What each retailer buys, and from whom', hands: 'Checks scheme progress before the pitch' },
      { to: '/app/rebates', name: 'RebateIQ', does: 'How close each retailer is to the next slab', hands: 'Turns a near-slab into a reason to order' },
      { to: '/app/stock', name: 'StockSense', does: 'Whether the branch can fulfil before he promises', hands: 'Closes the order with stock confirmed' },
    ],
    before: ['Visits retailers by habit and memory', 'Scheme slabs tracked in a shared Excel', 'Promises stock, then checks with the branch', 'No signal of which retailer is slipping'],
    after: ['A route ordered by who is ready to buy', 'Each retailer\'s distance to the next slab, live', 'Stock checked before the visit', 'Fading partners flagged before they churn'],
  },
  rakesh: {
    city: 'Mumbai · National', goal: 'More gross profit per account and more solution mix, without hiring', pain: 'Finds stalled deals too late',
    can: ['See every partner and every deal, all regions', 'Act on any deal, reassign it, and run the SLA clock', 'Approve discounts, rebate claims and margin exceptions', 'Run the pilot and change routing rules', 'See full GSTIN and PAN, and the security audit'],
    cannot: ['Merge or edit master data (that stays with the data steward)'],
    journey: [
      { to: '/app/command', name: 'Command center', does: 'Pipeline, SLA breaches and value at risk, live', hands: 'Drills into the escalations' },
      { to: '/app/inbox', name: 'Mission inbox', does: 'Escalated deals on the SLA ladder', hands: 'Reassigns or nudges the owner' },
      { to: '/app/dealdesk', name: 'Deal desk', does: 'Discount requests with margin impact', hands: 'Approves; the rep is notified at once' },
      { to: '/app/pilot', name: 'Pilot lab', does: 'Uplift against a holdout group', hands: 'Proves the gain in the PS1 scorecard' },
      { to: '/app/scorecard', name: 'PS1 scorecard', does: 'Each PS1 point with live evidence', hands: 'Back to the command center' },
    ],
    before: ['Waits for the monthly MIS compiled from four ERPs', 'Sees revenue by division, not deals', 'Learns a deal stalled when it is already lost', 'Approves discounts by email, without margin context'],
    after: ['A live command center, updated as deals move', 'Every open deal, its owner and its deadline', 'Escalations reach him automatically on the SLA ladder', 'Approvals in the deal desk with the margin effect shown'],
  },
  meera: {
    city: 'Bengaluru · National', goal: 'Turn product baskets into solution proposals', pain: 'Manual bills of materials across four divisions',
    can: ['See every partner and deal', 'Act on solution deals', 'Compose bundles and bills of materials', 'Check stock and service, and capture leads'],
    cannot: ['Approve discounts or reassign deals', 'Edit master data', 'See full GSTIN or PAN'],
    journey: [
      { to: '/app/solutions', name: 'Solutions', does: 'Templates for campus, retail, smart warehouse and more', hands: 'Opens the site the bundle is for' },
      { to: SHOWCASE, name: 'Account twin', does: 'What the partner already has installed', hands: 'Sizes the bundle to the site' },
      { to: '/app/stock', name: 'StockSense', does: 'Availability per line before quoting', hands: 'Fixes lead times in the proposal' },
      { to: '/app/dealdesk', name: 'Deal desk', does: 'Bundle margin and any discount', hands: 'Hands the priced proposal to the rep' },
      { to: '/app/annuity', name: 'Annuity ledger', does: 'AMC and services attached to the bundle', hands: 'Recurring revenue the bundle leaves behind' },
    ],
    before: ['Opens five price lists, one per division', 'Builds the bill of materials by hand in Excel', 'Checks compatibility and installation by phone', 'No view of margin across the bundle'],
    after: ['Starts from a solution template', 'One composer across all divisions, with compatibility rules', 'Stock and lead time checked per line', 'Bundle margin and annuity shown as she builds'],
  },
  neha: {
    city: 'Mumbai · National', goal: 'One clean record per partner', pain: 'The same partner exists three to five times across the ERPs',
    can: ['Read every partner, record and event', 'Merge, split and correct master data', 'See full GSTIN and PAN', 'Review margin exceptions and run models'],
    cannot: ['Act on deals or compose solutions', 'Approve discounts or reassign deals'],
    journey: [
      { to: '/app/connect', name: 'Connect', does: 'Every source system and its sync health', hands: 'New records flow into the resolver' },
      { to: '/app/truth', name: 'Ground truth', does: 'Real CNL relationships, each with its source', hands: 'Calibrates the model against reported numbers' },
      { to: '/app/data', name: 'Data unifier', does: 'Duplicates merged into golden records', hands: 'Unsure matches go to her review queue' },
      { to: '/app/trust', name: 'Data trust', does: 'Quality and lineage per field', hands: 'Flags what the models should not trust' },
      { to: '/app/learning', name: 'Learning loop', does: 'Outcomes fed back into the models', hands: 'Better scores in every inbox' },
    ],
    before: ['Exports four systems side by side', 'Matches names by eye, one partner at a time', 'GSTIN missing on many rows', 'Reports double-count partners'],
    after: ['Records matched on GSTIN, phone, pincode and name', 'Most merged automatically, the rest in a review queue', 'Every field traced to its source', 'One ID per partner used by every screen'],
  },
  vikram: {
    city: 'Pune · TechNova Systems', goal: 'Win more school and campus projects', pain: 'Has to call four different CNL people for four categories',
    can: ['See his own company only', 'Shape, accept or decline proposals made for him', 'Raise and follow service tickets', 'Track and claim his rebates', 'Ask the assistant about his account'],
    cannot: ['See any other partner', 'See CNL\'s internal screens, scores or margins'],
    journey: [
      { to: '/app/partner', name: 'My proposals', does: 'Bundles shaped for his projects', hands: 'His response goes straight to Priya' },
      { to: '/app/partner', name: 'Service', does: 'Tickets on his installed base', hands: 'Routed to the service desk with an SLA' },
      { to: '/app/partner', name: 'Rebates', does: 'Progress to the next slab, and claims', hands: 'Claims go to the deal desk' },
    ],
    before: ['Calls a different CNL person for each category', 'Gets separate PDF quotes by email', 'Chases service and rebates on WhatsApp'],
    after: ['One workspace and one CNL owner', 'Proposals he can shape and accept', 'Service and rebates tracked in the same place'],
  },
}

/* capabilities in plain words, mirroring ROLE_PERMISSIONS in backend/app/core/security.py */
type V = [0 | 1 | 2, string?]
const ROLES: Role[] = ['rep', 'architect', 'steward', 'head', 'partner']
const ROLE_NAME: Record<Role, string> = { rep: 'Sales rep', architect: 'Solutions architect', steward: 'Data steward', head: 'Sales head', partner: 'Partner' }
const MATRIX: [string, Record<Role, V>][] = [
  ['See partners', { rep: [2, 'Own region'], architect: [1, 'All'], steward: [1, 'All'], head: [1, 'All'], partner: [2, 'Own company'] }],
  ['Act on deals', { rep: [2, 'Own deals'], architect: [2, 'Solution deals'], steward: [0], head: [1, 'Any deal'], partner: [2, 'Own proposals'] }],
  ['Capture leads', { rep: [1], architect: [1], steward: [0], head: [1], partner: [0] }],
  ['Compose solutions', { rep: [0], architect: [1], steward: [0], head: [1], partner: [0] }],
  ['Reassign and run the SLA clock', { rep: [0], architect: [0], steward: [0], head: [1], partner: [0] }],
  ['Approve discounts and claims', { rep: [0], architect: [0], steward: [0], head: [1], partner: [0] }],
  ['Review margin exceptions', { rep: [2, 'Read'], architect: [0], steward: [1], head: [1], partner: [0] }],
  ['Rebates', { rep: [2, 'Read'], architect: [0], steward: [2, 'Read'], head: [1], partner: [2, 'Own'] }],
  ['Stock and service', { rep: [1], architect: [1], steward: [2, 'Read'], head: [1], partner: [2, 'Own tickets'] }],
  ['Read raw data and events', { rep: [0], architect: [0], steward: [1], head: [1], partner: [0] }],
  ['Merge and edit master data', { rep: [0], architect: [0], steward: [1], head: [0], partner: [0] }],
  ['See full GSTIN and PAN', { rep: [0], architect: [0], steward: [1], head: [1], partner: [0] }],
  ['Run models', { rep: [1], architect: [1], steward: [1], head: [1], partner: [0] }],
  ['Pilot, rules and audit', { rep: [0], architect: [0], steward: [0], head: [1], partner: [0] }],
]

/* who hands what to whom */
const LINKS: { from: SeatKey; to: SeatKey; what: string }[] = [
  { from: 'neha', to: 'priya', what: 'One golden record per partner' },
  { from: 'neha', to: 'rakesh', what: 'Numbers he can trust' },
  { from: 'priya', to: 'meera', what: 'A whitespace gap to design for' },
  { from: 'meera', to: 'priya', what: 'A priced bill of materials' },
  { from: 'priya', to: 'rakesh', what: 'A discount request' },
  { from: 'rakesh', to: 'arjun', what: 'Escalation or reassignment' },
  { from: 'arjun', to: 'priya', what: 'A cross-division assist' },
  { from: 'priya', to: 'vikram', what: 'A proposal in his workspace' },
  { from: 'vikram', to: 'priya', what: 'Accepts, shapes or asks' },
]

function Value({ v }: { v: V }) {
  if (v[0] === 1) return <span className="inline-flex items-center gap-1 text-good"><Check className="size-4" />{v[1] && <span className="text-[11px] text-star/80">{v[1]}</span>}</span>
  if (v[0] === 2) return <span className="inline-flex items-center gap-1 text-caution"><Minus className="size-4" /><span className="text-[11px] text-star/80">{v[1]}</span></span>
  return <span className="text-dust/40"><X className="size-4" /></span>
}

function Network({ sel, onPick }: { sel: SeatKey; onPick: (k: SeatKey) => void }) {
  const W = 720, H = 480, cx = W / 2, cy = 225, R = 158
  const pos = Object.fromEntries(SEAT_ORDER.map((k, i) => {
    const a = -Math.PI / 2 + (i / SEAT_ORDER.length) * Math.PI * 2
    return [k, { x: cx + Math.cos(a) * R * 1.45, y: cy + Math.sin(a) * R }]
  })) as Record<SeatKey, { x: number; y: number }>
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Who hands what to whom">
      <defs>
        <marker id="pa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#f6c66b" /></marker>
        <marker id="pd" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#8b90b0" /></marker>
      </defs>
      <circle cx={cx} cy={cy} r="46" fill="#f6c66b10" stroke="#f6c66b40" />
      <text x={cx} y={cy - 3} textAnchor="middle" className="fill-polaris text-[13px] font-semibold">Constella</text>
      <text x={cx} y={cy + 14} textAnchor="middle" className="fill-dust text-[10px]">one record, one queue</text>
      {LINKS.map((l, i) => {
        const a = pos[l.from], b = pos[l.to]
        const on = l.from === sel || l.to === sel
        // bend each link to its own side of the chord, so A→B and B→A never share a path
        const cl = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / cl, ny = (b.x - a.x) / cl
        const mx = (a.x + b.x) / 2 + nx * cl * 0.16, my = (a.y + b.y) / 2 + ny * cl * 0.16
        const lx = 0.25 * a.x + 0.5 * mx + 0.25 * b.x, ly = 0.25 * a.y + 0.5 * my + 0.25 * b.y
        const dx = b.x - mx, dy = b.y - my, dl = Math.hypot(dx, dy), ex = b.x - (dx / dl) * 30, ey = b.y - (dy / dl) * 30
        const sx0 = a.x - mx, sy0 = a.y - my, sl = Math.hypot(sx0, sy0), sx = a.x - (sx0 / sl) * 30, sy = a.y - (sy0 / sl) * 30
        return (
          <g key={i} opacity={on ? 1 : 0.22} style={{ transition: 'opacity .4s' }}>
            <path d={`M${sx},${sy} Q${mx},${my} ${ex},${ey}`} fill="none" stroke={on ? '#f6c66b' : '#8b90b0'} strokeWidth={on ? 1.8 : 1} markerEnd={`url(#${on ? 'pa' : 'pd'})`}
              strokeDasharray="5 6" style={{ animation: 'flowdash 1.2s linear infinite' }} />
            {on && <text x={lx} y={ly + 4} textAnchor="middle" className="fill-star text-[11px]" style={{ paintOrder: 'stroke', stroke: '#05061a', strokeWidth: 4 }}>{l.what}</text>}
          </g>
        )
      })}
      {SEAT_ORDER.map((k) => {
        const s = SEATS[k], p = pos[k], on = k === sel
        return (
          <g key={k} onClick={() => onPick(k)} className="cursor-pointer" role="button" aria-label={s.name}>
            <circle cx={p.x} cy={p.y} r={on ? 28 : 24} fill="#0a0d22" stroke={s.tone} strokeWidth={on ? 3 : 1.5} style={{ filter: on ? `drop-shadow(0 0 12px ${s.tone})` : undefined, transition: 'all .3s' }} />
            <text x={p.x} y={p.y + 4} textAnchor="middle" className="text-[12px] font-bold" fill={s.tone}>{s.name.split(' ').map((w) => w[0]).join('')}</text>
            <text x={p.x} y={p.y + 44} textAnchor="middle" className="fill-star text-[12px] font-semibold">{s.name.split(' ')[0]}</text>
            <text x={p.x} y={p.y + 58} textAnchor="middle" className="fill-dust text-[10px]">{s.title.split('·')[0].trim()}</text>
          </g>
        )
      })}
    </svg>
  )
}

export default function Personas() {
  const me = useAuth((s) => s.user)!
  const mine = (Object.keys(SEATS) as SeatKey[]).find((k) => SEATS[k].name === me.name) ?? 'priya'
  const [sel, setSel] = useState<SeatKey>(mine)
  const s = SEATS[sel], p = P[sel], role = s.role as Role
  const switchSeat = useSwitchSeat()
  const nav = useNavigate()
  const setLens = useLens((x) => x.set)
  const lenses = LENS_SCREENS.filter((l) => l.roles.includes(role))
  const screens = useMemo(() => NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.includes(role)) })).filter((g) => g.items.length), [role])
  const lensTo = new Set(lenses.map((l) => l.to.replace(/\/\d+$/, '')))
  const fresh = screens.flatMap((g) => g.items).filter((i) => !lensTo.has(i.to) && i.to !== '/app/personas')

  const live = async (to: string, mode: 'with' | 'without') => {
    setLens(mode)
    if (to === SHOWCASE) {
      // pick the partner with the most ERP records that the chosen seat can see (asked as that seat)
      if (sel !== mine) await switchSeat(sel)
      const b = await api<{ id: number }>('/api/legacy/showcase').catch(() => ({ id: 1 }))
      nav(`/app/accounts/${b.id}`)
      return
    }
    if (sel === mine) nav(to)
    else await switchSeat(sel, to)
  }

  return (
    <Page kicker="Seats · what each persona does" title={<>Six seats, <em className="serif font-normal text-polaris">one revenue loop</em></>}
      actions={<span className="text-xs text-dust">Rules mirror the server's role permissions</span>}>
      {/* seat picker */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {SEAT_ORDER.map((k, i) => {
          const x = SEATS[k], on = k === sel
          return (
            <motion.button key={k} onClick={() => setSel(k)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.4, ease: EASE }}
              className={`relative overflow-hidden rounded-2xl border p-3.5 text-left transition-colors ${on ? 'bg-star/[0.05]' : 'border-star/[0.07] bg-star/[0.02] hover:border-star/15'}`} style={on ? { borderColor: x.tone } : undefined}>
              {on && <motion.span layoutId="seat-glow" className="absolute inset-x-0 top-0 h-0.5" style={{ background: x.tone, boxShadow: `0 0 16px ${x.tone}` }} />}
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold text-void" style={{ background: x.tone }}>{x.name.split(' ').map((w) => w[0]).join('')}</span>
                <div className="min-w-0"><div className="truncate text-sm font-semibold text-star">{x.name}{k === mine && <span className="ml-1.5 text-[10px] font-normal text-polaris">you</span>}</div><div className="truncate text-[11px] text-dust">{x.title}</div></div>
              </div>
            </motion.button>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={sel} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: EASE }} className="mt-5 grid gap-5">
          {/* identity + rights */}
          <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr_1fr]">
            <Card>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.2em]" style={{ color: s.tone }}>{ROLE_NAME[role]} · {p.city}</p>
              <h2 className="display mt-2 text-3xl text-star">{s.name}</h2>
              <p className="text-sm text-dust">{s.title}</p>
              <div className="mt-4 grid gap-3 text-sm">
                <div><span className="text-[11px] uppercase tracking-wider text-dust">Goal</span><p className="text-star">{p.goal}</p></div>
                <div><span className="text-[11px] uppercase tracking-wider text-dust">Pain today</span><p className="text-star">{p.pain}</p></div>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <button onClick={() => live(s.home, 'with')} className="btn-polaris flex items-center gap-1.5 rounded-full px-4 py-2 text-xs"><Sparkles className="size-3.5" />{sel === mine ? 'Open my home screen' : `Take ${s.name.split(' ')[0]}'s seat`}</button>
              </div>
            </Card>
            <Card title="Can do">
              <ul className="grid gap-2">{p.can.map((t) => <li key={t} className="flex gap-2 text-sm text-star"><Check className="mt-0.5 size-4 shrink-0 text-good" />{t}</li>)}</ul>
            </Card>
            <Card title="Cannot do">
              <ul className="grid gap-2">{p.cannot.map((t) => <li key={t} className="flex gap-2 text-sm text-star/85"><Lock className="mt-0.5 size-4 shrink-0 text-alert/80" />{t}</li>)}</ul>
              <p className="mt-4 text-xs text-dust">The server enforces these: a blocked screen or action answers 403, whatever the browser shows.</p>
            </Card>
          </div>

          {/* journey */}
          <Card title={<>{s.name.split(' ')[0]}'s path through Constella</>} sub="Each screen hands something to the next. Click any step to open it.">
            <div className="relative grid gap-3 lg:grid-cols-5" style={{ gridTemplateColumns: undefined }}>
              {p.journey.map((j, i) => (
                <motion.div key={j.name + i} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.08, duration: 0.45, ease: EASE }} className="relative">
                  <button onClick={() => live(j.to, 'with')} className="group block h-full w-full rounded-2xl border border-star/[0.08] bg-star/[0.02] p-4 text-left transition-colors hover:border-polaris/40">
                    <div className="flex items-center gap-2"><span className="num grid size-6 place-items-center rounded-full text-[11px] font-bold text-void" style={{ background: s.tone }}>{i + 1}</span><span className="text-sm font-semibold text-star group-hover:text-polaris">{j.name}</span></div>
                    <p className="mt-2 text-[13px] text-star/85">{j.does}</p>
                    <p className="mt-3 flex items-start gap-1.5 border-t border-star/[0.06] pt-2.5 text-[12px] text-dust"><ArrowRight className="mt-0.5 size-3.5 shrink-0 text-polaris" />{j.hands}</p>
                  </button>
                  {i < p.journey.length - 1 && <span className="absolute -right-2.5 top-1/2 z-10 hidden size-5 -translate-y-1/2 place-items-center rounded-full border border-polaris/40 bg-[#0a0d22] text-polaris lg:grid"><ArrowRight className="size-3" /></span>}
                </motion.div>
              ))}
            </div>
          </Card>

          {/* before / after */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-[22px] border border-star/[0.08] bg-[#11131d] p-5 [filter:saturate(0.6)]">
              <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.2em] text-dust"><EyeOff className="size-3.5" />Before · without Constella</p>
              <ol className="mt-4 grid gap-2.5">{p.before.map((t, i) => <li key={t} className="flex gap-3 text-sm text-star/70"><span className="num mt-0.5 text-[11px] text-dust">{String(i + 1).padStart(2, '0')}</span>{t}</li>)}</ol>
            </div>
            <div className="rounded-[22px] border border-polaris/25 bg-polaris/[0.04] p-5 shadow-[0_0_60px_-40px_#f6c66b]">
              <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris"><Sparkles className="size-3.5" />After · with Constella</p>
              <ol className="mt-4 grid gap-2.5">{p.after.map((t, i) => <li key={t} className="flex gap-3 text-sm text-star"><span className="num mt-0.5 text-[11px] text-polaris">{String(i + 1).padStart(2, '0')}</span>{t}</li>)}</ol>
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
            <Card title="See the difference live" sub="These screens replace something that exists today, so each has a before. Open it in the old view, then switch Constella on.">
              <div className="grid gap-2.5">
                {lenses.map((l) => (
                  <div key={l.key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-star/[0.07] bg-star/[0.02] px-4 py-3">
                    <div className="text-sm"><span className="text-dust">{l.today}</span> <ArrowRight className="mx-1 inline size-3.5 text-polaris" /> <span className="font-semibold text-star">{l.screen}</span></div>
                    <button onClick={() => live(l.to, 'without')} className="flex items-center gap-1.5 rounded-full border border-polaris/40 px-3 py-1.5 text-xs font-semibold text-polaris hover:bg-polaris hover:text-void"><EyeOff className="size-3.5" />Open the before</button>
                  </div>
                ))}
              </div>
            </Card>
            <Card title="Other screens for this seat" sub="No before view: these are new with Constella, or today's version is a phone call or an email with no screen to compare.">
              <div className="flex flex-wrap gap-1.5">
                {fresh.map((i) => <Link key={i.to} to={i.to} onClick={(e) => { if (sel !== mine) { e.preventDefault(); live(i.to, 'with') } }} className="flex items-center gap-1.5 rounded-full border border-star/10 bg-star/[0.03] px-2.5 py-1 text-xs text-star hover:border-polaris/40 hover:text-polaris">{i.icon}{i.label}</Link>)}
              </div>
              <p className="mt-3 text-xs text-dust">{screens.flatMap((g) => g.items).length} screens in total for this seat.</p>
            </Card>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* network + matrix */}
      <div className="mt-5 grid gap-5 2xl:grid-cols-[1fr_1.1fr]">
        <Card title="How the seats connect" sub="Click a seat to see what it hands on and what it receives.">
          <Network sel={sel} onPick={setSel} />
        </Card>
        <Card title="Permissions by role" sub="Plain-language version of the server's role permissions" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-star/[0.07] text-left text-[11px] uppercase tracking-wider text-dust"><th className="py-2.5">Capability</th>{ROLES.map((r) => <th key={r} className={`py-2.5 ${r === role ? 'text-polaris' : ''}`}>{ROLE_NAME[r]}</th>)}</tr></thead>
              <tbody>{MATRIX.map(([cap, row]) => (
                <tr key={cap} className="border-b border-star/[0.04]">
                  <td className="py-2 text-star/90">{cap}</td>
                  {ROLES.map((r) => <td key={r} className={`py-2 ${r === role ? 'bg-polaris/[0.05]' : ''}`}><Value v={row[r]} /></td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      </div>
    </Page>
  )
}
