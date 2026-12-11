import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { prefersReducedMotion } from '@/lib/motion'

const KEY = 'constella-dome-opened'

/** Preloader: the observatory dome's shutter slides open onto the sky. Once per tab session; skip on click or Esc. */
export function DomeOpening() {
  const [show, setShow] = useState(() => typeof window !== 'undefined' && !sessionStorage.getItem(KEY) && !prefersReducedMotion() && !new URLSearchParams(location.search).has('skip'))
  const [pct, setPct] = useState(0)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!show) return
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1300)
      setPct(Math.round(100 * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
      else { setOpen(true); setTimeout(done, 1100) }
    }
    raf = requestAnimationFrame(tick)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && done()
    addEventListener('keydown', esc)
    return () => { cancelAnimationFrame(raf); removeEventListener('keydown', esc) }
  }, [show]) // eslint-disable-line react-hooks/exhaustive-deps

  function done() { sessionStorage.setItem(KEY, '1'); setShow(false) }

  return (
    <AnimatePresence>
      {show && (
        <motion.div className="fixed inset-0 z-[100] cursor-pointer" onClick={done} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} aria-label="Opening the observatory. Click to skip." role="status">
          {/* two shutter halves */}
          {[-1, 1].map((side) => (
            <motion.div key={side} className="absolute inset-y-0 w-1/2 bg-[#0a0c20]" style={{ [side < 0 ? 'left' : 'right']: 0, boxShadow: side < 0 ? 'inset -1px 0 0 rgba(246,198,107,.25)' : 'inset 1px 0 0 rgba(246,198,107,.25)' }}
              animate={{ x: open ? `${side * 101}%` : 0 }} transition={{ duration: 1.05, ease: [0.76, 0, 0.24, 1] }}>
            </motion.div>
          ))}
          <motion.div className="pointer-events-none absolute inset-0 grid place-items-center" animate={{ opacity: open ? 0 : 1, scale: open ? 0.96 : 1 }} transition={{ duration: 0.4 }}>
            <div className="flex flex-col items-center text-center">
              <svg width="54" height="54" viewBox="0 0 24 24" className="animate-[spin_9s_linear_infinite]" style={{ filter: 'drop-shadow(0 0 14px #f6c66b)' }}>
                <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z" fill="#f6c66b" />
              </svg>
              <p className="mt-6 font-mono text-[10.5px] uppercase tracking-[0.3em] text-dust">Constella · observatory</p>
              <p className="mt-2 font-display text-lg font-medium text-star">Opening the <em className="text-polaris">dome</em></p>
              <p className="num mt-6 text-5xl font-light text-polaris">{pct}%</p>
              <div className="mt-5 h-px w-48 bg-star/10"><div className="h-full bg-polaris" style={{ width: `${pct}%` }} /></div>
              <p className="mt-6 text-[11px] text-dust/70">Click or press Esc to skip</p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
