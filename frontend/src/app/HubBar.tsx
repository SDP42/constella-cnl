import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, EyeOff, Sparkles, Star, Target, Wrench } from 'lucide-react'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import type { Role } from '@/lib/auth'
import { EASE } from './motion'
import { hubFor, tabsFor } from './hubs'

/** The workspace header: the hub's tabs, and one line on what the open screen is for. */
export function HubBar({ path, role }: { path: string; role: Role }) {
  const m = hubFor(path)
  const [open, setOpen] = useState(() => localStorage.getItem('constella-usecase') !== '0')
  if (!m) return null
  const tabs = tabsFor(m.hub, role)
  const f = m.feature
  const toggle = () => { localStorage.setItem('constella-usecase', open ? '0' : '1'); setOpen(!open) }
  return (
    <div className="mx-auto w-full max-w-[1920px] px-4 pt-4 md:px-8">
      <div className="rounded-[18px] border border-star/[0.07] bg-star/[0.02] p-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-2 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-dust">
            <span className="text-polaris [&_svg]:size-3.5">{m.hub.icon}</span>{m.hub.title}
            <span className="hidden font-mono text-[10px] font-normal normal-case tracking-normal text-dust/70 md:inline">· {m.hub.ps}</span>
          </span>
          <div className="flex flex-1 flex-wrap gap-1">
            {tabs.map((t) => {
              const on = t.to === f.to
              return (
                <NavLink key={t.to} to={t.to} className={`relative flex items-center gap-1.5 rounded-[11px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${on ? 'text-star' : 'text-dust hover:bg-star/[0.04] hover:text-star'}`}>
                  {on && <motion.span layoutId="hub-tab" className="absolute inset-0 rounded-[11px] border border-polaris/30 bg-polaris/[0.09]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <span className={`relative [&_svg]:size-3.5 ${on ? 'text-polaris' : ''}`}>{t.icon}</span>
                  <span className="relative">{t.label}</span>
                  {t.pitch?.includes(role) && <Star className="relative size-2.5 fill-polaris text-polaris" aria-label="Worth showing for this seat" />}
                </NavLink>
              )
            })}
          </div>
          <button onClick={toggle} aria-expanded={open} className="flex items-center gap-1 rounded-[10px] px-2.5 py-1.5 text-[11.5px] text-dust hover:text-star">
            What is this for <motion.span animate={{ rotate: open ? 180 : 0 }}><ChevronDown className="size-3.5" /></motion.span>
          </button>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key={f.to} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
              <div className="mt-1.5 grid gap-px overflow-hidden rounded-[13px] border border-star/[0.06] bg-star/[0.06] text-[12.5px] md:grid-cols-3">
                <div className="flex gap-2.5 bg-[#0a0d22] px-3.5 py-2.5"><Wrench className="mt-0.5 size-3.5 shrink-0 text-polaris" /><div><div className="text-[10px] uppercase tracking-[0.14em] text-dust">Use</div><div className="text-star">{f.use}</div></div></div>
                <div className="flex gap-2.5 bg-[#0a0d22] px-3.5 py-2.5"><Target className="mt-0.5 size-3.5 shrink-0 text-good" /><div><div className="text-[10px] uppercase tracking-[0.14em] text-dust">Solves</div><div className="text-star">{f.solves}</div></div></div>
                <div className="flex gap-2.5 bg-[#0a0d22] px-3.5 py-2.5">
                  {f.before ? <EyeOff className="mt-0.5 size-3.5 shrink-0 text-dust" /> : <Sparkles className="mt-0.5 size-3.5 shrink-0 text-polaris" />}
                  <div><div className="text-[10px] uppercase tracking-[0.14em] text-dust">{f.before ? 'Today at CNL' : 'Today at CNL'}</div><div className={f.before ? 'text-star/80' : 'text-polaris'}>{f.before ?? 'Nothing comparable: new with Constella'}</div></div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
