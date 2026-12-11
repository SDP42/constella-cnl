import { ArrowUpRight, Sun, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { inr } from '@/lib/format'
import { useApi } from './kit'
import { EASE } from './motion'

const KEY = 'constella-brief-dismissed'

/** Top three actions for this seat, shown once per session on the seat's home screen. */
export function MorningBrief() {
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(KEY) === '1')
  const d = useApi<any>(['brief'], hidden ? null : '/api/brief')
  const show = !hidden && !!d.data?.items?.length
  const first = d.data?.name?.split(' ')[0]
  return (
    <AnimatePresence>
      {show && (
        <motion.section aria-label="Morning brief" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginTop: 0 }}
          transition={{ duration: 0.5, ease: EASE }} className="tile-cobalt relative mx-4 mt-2 overflow-hidden p-5 md:mx-8 md:p-6">
          <div aria-hidden className="dots pointer-events-none absolute inset-0 opacity-30 [background-image:radial-gradient(rgb(255_255_255/.35)_1px,transparent_1.2px)]" />
          <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-coral/40 blur-3xl" />
          <div className="relative flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.2em] text-white/75"><Sun className="size-3.5" />Morning brief</p>
              <h2 className="mt-1.5 font-display text-[clamp(1.25rem,2.2vw,1.75rem)] font-bold tracking-[-0.03em]">Good morning, {first}. Three things worth your time today.</h2>
            </div>
            <button onClick={() => { sessionStorage.setItem(KEY, '1'); setHidden(true) }} aria-label="Dismiss the morning brief" className="rounded-full p-2 text-white/70 hover:bg-white/15 hover:text-white"><X className="size-4" /></button>
          </div>
          <ol className="relative mt-5 grid gap-3 md:grid-cols-3">
            {d.data.items.map((it: any, i: number) => (
              <motion.li key={it.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE, delay: 0.15 + i * 0.08 }}>
                <Link to={it.route} className="group flex h-full flex-col rounded-[18px] bg-white p-4 text-ink shadow-[0_16px_40px_-24px_rgba(7,11,31,.6)] transition-transform duration-300 hover:-translate-y-1">
                  <span className="flex items-center justify-between gap-2 text-[11px] text-ink-soft">
                    <span className="flex items-center gap-2"><span className="num grid size-6 place-items-center rounded-lg bg-cobalt-soft font-semibold text-cobalt">{i + 1}</span>{it.feature}</span>
                    {it.value != null && <span className="num font-semibold text-cobalt">{inr(it.value)} <span className="font-normal text-ink-soft">{it.value_label}</span></span>}
                  </span>
                  <span className="mt-3 font-display text-[15px] font-semibold leading-snug">{it.title}</span>
                  <span className="mt-1 text-xs text-ink-soft">{it.why}</span>
                  <span className="mt-auto flex items-center gap-1 pt-3 text-xs font-semibold text-cobalt">Open<ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
                </Link>
              </motion.li>
            ))}
          </ol>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
