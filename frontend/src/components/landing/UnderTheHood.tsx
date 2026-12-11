import { ArrowUpRight } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'

const EASE = [0.2, 0.7, 0.2, 1] as const
const SOURCES = [['Tally Prime', '#f6c66b'], ['SAP Business One', '#7c9bff'], ['Zoho Books / CRM', '#ff8a65'], ['Excel & Sheets', '#5fddb8'], ['WhatsApp Business', '#5fddb8'], ['CRM call notes', '#c39bff'], ['deals@ mailbox', '#ff6b7a']] as const
const DAYS = ['Read-only exports', 'Golden records', 'Conversations', 'Pilot with holdout', 'Go live']

/* a miniature of the real schema: six domain columns of table cards joined by curves */
const MINI = [
  { x: 14, c: '#8fb8ff', h: [40, 30, 34, 26] }, { x: 96, c: '#5fddb8', h: [30, 36, 28] }, { x: 178, c: '#f6c66b', h: [58, 34, 30, 26] },
  { x: 260, c: '#c39bff', h: [36, 44, 28, 30] }, { x: 342, c: '#ff8a65', h: [38, 34, 30] }, { x: 424, c: '#aba6bc', h: [26, 26, 30, 24, 22] },
]
function MiniSchema() {
  const reduce = useReducedMotion()
  const boxes = MINI.flatMap((col, ci) => { let y = 14; return col.h.map((h, i) => { const b = { x: col.x, y, w: 66, h, c: col.c, k: `${ci}-${i}` }; y += h + 10; return b }) })
  const account = boxes.find((b) => b.k === '2-0')!
  const links = boxes.filter((b) => b.k !== '2-0' && !b.k.startsWith('5')).filter((_, i) => i % 2 === 0)
  return (
    <svg viewBox="0 0 504 230" className="h-auto w-full" aria-hidden>
      {links.map((b, i) => {
        const right = b.x > account.x
        const sx = right ? b.x : b.x + b.w, ex = right ? account.x + account.w : account.x
        const d = `M${sx},${b.y + 9} C${(sx + ex) / 2},${b.y + 9} ${(sx + ex) / 2},${account.y + 12} ${ex},${account.y + 12}`
        return <motion.path key={b.k} d={d} fill="none" stroke="#f6c66b" strokeOpacity="0.45" strokeWidth="1" strokeDasharray={i % 3 ? '3 4' : undefined}
          initial={reduce ? false : { pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.2, delay: 0.3 + i * 0.06, ease: EASE }} />
      })}
      {boxes.map((b, i) => (
        <motion.g key={b.k} initial={reduce ? false : { opacity: 0, y: 6 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.025 }}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="5" fill="#151a38" stroke={b.k === '2-0' ? '#f6c66b' : 'rgba(236,228,214,0.12)'} />
          <circle cx={b.x + 7} cy={b.y + 7} r="2.2" fill={b.c} />
          <rect x={b.x + 13} y={b.y + 5} width={b.w * 0.5} height="3.5" rx="1.5" fill="rgba(236,228,214,0.55)" />
          {Array.from({ length: Math.floor((b.h - 14) / 6) }).map((_, j) => <rect key={j} x={b.x + 6} y={b.y + 14 + j * 6} width={b.w * (0.45 + ((i + j) % 4) * 0.1)} height="2" rx="1" fill="rgba(236,228,214,0.16)" />)}
        </motion.g>
      ))}
    </svg>
  )
}

export function UnderTheHood() {
  return (
    <section id="hood" className="mx-auto max-w-6xl px-5 py-24" aria-labelledby="hood-h">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="hood-h" className="display text-[clamp(2.4rem,5vw,4.4rem)]">Under the <em className="starlight">hood.</em></h2>
        <p className="max-w-sm text-sm text-dust">The data model, and how it plugs into the systems CNL already runs. Read-only, no rip-and-replace.</p>
      </div>
      <div className="mt-10 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <a href="/schema.html" target="_blank" rel="noreferrer" className="group pane lift relative block overflow-hidden p-5 transition-colors hover:border-polaris/40" aria-label="Open the interactive database design in a new tab">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris">Database design</p>
              <p className="mt-1.5 text-xl font-semibold tracking-tight">31 tables around one golden record</p>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full border border-star/10 transition-all group-hover:rotate-45 group-hover:border-polaris/50 group-hover:bg-polaris group-hover:text-void"><ArrowUpRight className="size-4" /></span>
          </div>
          <div className="relative mt-4 rounded-2xl border border-star/[0.06] bg-[#080a1c] p-3">
            <MiniSchema />
            <span className="absolute inset-0 grid place-items-center rounded-2xl bg-[#05061a]/0 opacity-0 transition-all group-hover:bg-[#05061a]/55 group-hover:opacity-100">
              <span className="rounded-full bg-polaris px-4 py-2 text-sm font-semibold text-void">Open the interactive blueprint ↗</span>
            </span>
          </div>
          <p className="mt-3 text-xs text-dust">Drag tables, zoom, search columns, and click any table to see what points to it. Built straight from the backend models.</p>
        </a>
        <div className="pane relative overflow-hidden p-5">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris">Plugs into</p>
          <p className="mt-1.5 text-xl font-semibold tracking-tight">Every system CNL already runs</p>
          <ul className="mt-4 grid grid-cols-2 gap-2">
            {SOURCES.map(([n, c], i) => (
              <motion.li key={n} initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }}
                className="flex items-center gap-2 rounded-xl border border-star/[0.07] px-3 py-2 text-sm">
                <span className="size-2 rounded-full" style={{ background: c, boxShadow: `0 0 10px ${c}` }} />{n}
              </motion.li>
            ))}
            <li className="flex items-center gap-2 rounded-xl border border-polaris/30 bg-polaris/[0.06] px-3 py-2 text-sm text-polaris">✦ one account twin each</li>
          </ul>
          <ol className="mt-5 flex flex-wrap items-center gap-1.5 text-[11px]">
            {DAYS.map((d, i) => (
              <li key={d} className="flex items-center gap-1.5">
                <span className="rounded-full border border-star/10 px-2 py-1"><span className="font-mono text-polaris">D{i + 1}</span> {d}</span>
                {i < DAYS.length - 1 && <span className="text-dust">→</span>}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-dust">Signed in as the head, architect or steward, open <b className="text-star">Connect</b> to drop a Tally export or send a WhatsApp message and watch it resolve.</p>
        </div>
      </div>
    </section>
  )
}
