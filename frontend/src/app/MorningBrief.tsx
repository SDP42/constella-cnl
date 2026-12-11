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
          transition={{ duration: 0.5, ease: EASE }} className="relative mx-4 mt-2 overflow-hidden rounded-[20px] border border-polaris/15 bg-gradient-to-br from-[#171c42] via-[#10142f] to-[#0c0f26] p-5 shadow-[var(--shadow-dome)] md:mx-8 md:p-6">
          
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-polaris/15 blur-3xl" />
          <div className="relative flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.2em] text-polaris"><Sun className="size-3.5" />Morning brief</p>
              <h2 className="mt-1.5 font-display text-[clamp(1.3rem,2.3vw,1.9rem)] font-semibold tracking-[-0.03em] text-star">Good morning, {first}. Three stars worth your <em className="text-polaris">time today.</em></h2>
            </div>
            <button onClick={() => window.dispatchEvent(new Event('constella:briefing'))} className="btn-polaris ml-auto shrink-0 rounded-full px-3.5 py-2 text-xs text-void">▶ Play the briefing</button>
            <button onClick={() => { sessionStorage.setItem(KEY, '1'); setHidden(true) }} aria-label="Dismiss the morning brief" className="rounded-full p-2 text-dust hover:bg-star/10 hover:text-star"><X className="size-4" /></button>
          </div>
          <ol className="relative mt-5 grid gap-3 md:grid-cols-3">
            {d.data.items.map((it: any, i: number) => (
              <motion.li key={it.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE, delay: 0.15 + i * 0.08 }}>
                <Link to={it.route} className="group flex h-full flex-col rounded-[14px] border border-star/[0.08] bg-star/[0.03] p-4 text-star transition duration-300 hover:-translate-y-1 hover:border-polaris/30 hover:bg-star/[0.05]">
                  <span className="flex items-center justify-between gap-2 text-[11px] text-dust">
                    <span className="flex items-center gap-2"><span className="num grid size-6 place-items-center rounded-full border border-polaris/40 font-semibold text-polaris">{i + 1}</span>{it.feature}</span>
                    {it.value != null && <span className="num font-semibold text-polaris">{inr(it.value)} <span className="font-normal text-dust">{it.value_label}</span></span>}
                  </span>
                  <span className="mt-3 font-display text-[15px] font-semibold leading-snug">{it.title}</span>
                  <span className="mt-1 text-xs text-dust">{it.why}</span>
                  <span className="mt-auto flex items-center gap-1 pt-3 text-xs font-semibold text-polaris">Open<ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
                </Link>
              </motion.li>
            ))}
          </ol>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
