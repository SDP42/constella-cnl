import { ArrowUpRight, Volume2, VolumeX, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { inr } from '@/lib/format'
import { useApi } from './kit'
import { EASE } from './motion'

const ORDER = ['First', 'Then', 'And finally']

/**
 * The sunrise briefing: the sun comes up while Constella reads out this seat's three most important actions,
 * each card appearing as it is spoken. The voice is the browser's own speech synthesis: free, nothing leaves the device.
 */
export default function Briefing({ onClose }: { onClose: () => void }) {
  const d = useApi<any>(['arena-brief'], '/api/arena/briefing')
  const nav = useNavigate()
  const reduce = useReducedMotion()
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
  const [muted, setMuted] = useState(!canSpeak)
  const [seg, setSeg] = useState(-1)
  const timer = useRef<number | undefined>(undefined)
  const x = d.data
  const segs = useMemo(() => x ? [
    { text: `${x.hello}, ${x.name}. ${x.actions.length > 1 ? `${x.actions.length} things matter most today.` : 'One thing matters most today.'}`, card: -1 },
    ...x.actions.map((a: any, i: number) => ({ text: `${ORDER[i]}: ${a.title}. ${a.why}`, card: i })),
  ] : [], [x])

  useEffect(() => { if (x) setSeg(0) }, [x])
  useEffect(() => {
    if (seg < 0 || seg >= segs.length) return
    const next = () => setSeg((s) => s + 1)
    if (!muted && canSpeak) {
      const u = new SpeechSynthesisUtterance(segs[seg].text.replace(/₹/g, 'rupees ').replace(/ Cr\b/g, ' crore').replace(/ L\b/g, ' lakh'))
      const v = speechSynthesis.getVoices()
      u.voice = v.find((y) => y.lang === 'en-IN') ?? v.find((y) => y.lang.startsWith('en')) ?? null
      u.rate = 1.02
      u.onend = next
      speechSynthesis.cancel()
      speechSynthesis.speak(u)
      return () => { u.onend = null }
    }
    timer.current = window.setTimeout(next, Math.max(1800, segs[seg].text.length * 48))
    return () => clearTimeout(timer.current)
  }, [seg, muted, segs, canSpeak])
  useEffect(() => () => { if (canSpeak) speechSynthesis.cancel() }, [canSpeak])
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const shownCards = segs.filter((s, i) => s.card >= 0 && i <= seg).length
  const done = seg >= segs.length
  const progress = segs.length ? Math.min(1, Math.max(0, seg) / segs.length) : 0
  const go = (to: string) => { if (canSpeak) speechSynthesis.cancel(); onClose(); nav(to) }

  return (
    <motion.div className="fixed inset-0 z-[70] overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} role="dialog" aria-label="Morning briefing">
      {/* the sky warms as the briefing goes on */}
      <motion.div aria-hidden className="absolute inset-0" animate={{ background: `linear-gradient(180deg, #070918 0%, ${progress > 0.5 ? '#1d1a45' : '#0e1128'} 45%, ${progress > 0.3 ? '#4a2a3a' : '#141633'} 78%, ${progress > 0.6 ? '#b8664a' : '#2a1f3a'} 100%)` }} transition={{ duration: 2.5 }} />
      <motion.div aria-hidden className="absolute left-1/2 size-[420px] -translate-x-1/2 rounded-full"
        style={{ background: 'radial-gradient(circle, #ffe2a3 0%, #f6c66b 35%, rgba(246,198,107,0.25) 55%, transparent 70%)' }}
        initial={{ bottom: -380 }} animate={{ bottom: reduce ? -150 : -380 + progress * 260 }} transition={{ duration: 2.5, ease: EASE }} />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#070918] to-transparent" />

      <div className="relative mx-auto flex h-full max-w-6xl flex-col px-6 py-8">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-polaris">Morning briefing · {x?.date}</p>
          <div className="flex gap-2">
            {canSpeak && <button onClick={() => { setMuted(!muted); speechSynthesis.cancel() }} aria-label={muted ? 'Read aloud' : 'Mute'} className="btn-ghost grid size-10 place-items-center rounded-full">{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button>}
            <button onClick={onClose} aria-label="Close briefing" className="btn-ghost grid size-10 place-items-center rounded-full"><X className="size-4" /></button>
          </div>
        </div>
        {!x ? <p className="m-auto text-dust">Preparing your briefing…</p> : (
          <>
            <div className="mt-[8vh]">
              <motion.h2 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="display text-[clamp(2.2rem,5vw,4.2rem)] font-semibold leading-[1.02] tracking-tight">
                {x.hello}, <em className="text-polaris">{x.name}.</em>
              </motion.h2>
              {x.won_7d > 0 && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-3 text-dust">CNL closed <b className="num text-star">{inr(x.won_7d)}</b> in won deals over the last 7 days.</motion.p>}
              <div className="mt-6 min-h-[64px] max-w-3xl text-lg leading-relaxed md:text-xl" aria-live="polite">
                <AnimatePresence mode="wait">
                  {seg >= 0 && !done && <motion.p key={seg} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }}>{segs[seg].text}</motion.p>}
                  {done && <motion.p key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-polaris">That's it. Pick one and start.</motion.p>}
                </AnimatePresence>
              </div>
            </div>
            <div className="mt-auto grid gap-4 pb-6 md:grid-cols-3">
              {x.actions.map((a: any, i: number) => (
                <AnimatePresence key={a.title}>
                  {i < shownCards && (
                    <motion.button initial={{ opacity: 0, y: 40, rotateX: 25 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.7, ease: EASE }} onClick={() => go(a.to)}
                      className={`group flex flex-col rounded-[20px] border p-5 text-left backdrop-blur-xl transition hover:-translate-y-1 ${segs[seg]?.card === i ? 'border-polaris/60 bg-[#14183a]/85 shadow-[0_0_50px_-12px_#f6c66b]' : 'border-star/10 bg-[#0e1128]/75'}`}>
                      <span className="flex items-center justify-between text-xs text-dust"><span className="num grid size-7 place-items-center rounded-full border border-polaris/50 font-semibold text-polaris">{i + 1}</span>{a.value ? <span className="num text-polaris">{inr(a.value)}</span> : null}</span>
                      <span className="mt-3 font-display text-lg font-semibold leading-snug">{a.title}</span>
                      <span className="mt-1 text-sm text-dust">{a.why}</span>
                      <span className="mt-4 flex items-center gap-1 text-sm font-semibold text-polaris">Do it now<ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
                    </motion.button>
                  )}
                </AnimatePresence>
              ))}
              {!x.actions.length && <p className="text-dust md:col-span-3">Nothing urgent in your seat this morning.</p>}
            </div>
          </>
        )}
      </div>
    </motion.div>
  )
}
