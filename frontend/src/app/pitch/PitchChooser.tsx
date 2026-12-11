import { Check, Clapperboard, Play, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { EASE } from '../motion'
import { BEATS, SCENES, beatDur } from './script'
import { usePitch, type Chapter } from './store'

/** Pick what to watch: the whole pitch, one problem, or any mix of chapters (always played in story order). */

const ACCENT: Record<Chapter, string> = { intro: '#ece4d6', s1: '#7c9bff', s2: '#f6c66b', s3: '#ff8a65', proof: '#5fddb8' }
const OVERLAY: Record<string, string | undefined> = { problem1: 'The problem today', problem2: 'The problem today', problem3: 'The problem today', solved1: 'Solved', solved2: 'Solved', solved3: 'Solved', compare: 'Before & after', impact: 'What it brings' }
const fmt = (sec: number) => (sec < 60 ? `${Math.round(sec)} s` : `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')} min`)

export default function PitchChooser() {
  const { start, closePick } = usePitch()
  const [sel, setSel] = useState<Set<Chapter>>(new Set())
  const chapters = useMemo(() => SCENES.map((s) => {
    const beats = BEATS.filter((b) => b.scene === s.key)
    const screens = [...new Set(beats.map((b) => b.screen?.split(' · ')[0] ?? (b.overlay ? OVERLAY[b.overlay] : undefined)).filter(Boolean))] as string[]
    return { ...s, key: s.key as Chapter, dur: beats.reduce((a, b) => a + beatDur(b), 0), screens }
  }), [])
  const total = chapters.reduce((a, c) => a + c.dur, 0)
  const selDur = chapters.filter((c) => sel.has(c.key)).reduce((a, c) => a + c.dur, 0)
  const toggle = (k: Chapter) => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const play = (keys: Chapter[] | null) => start(keys)

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') closePick() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [closePick])

  return createPortal(
    <motion.div className="fixed inset-0 z-[110] grid place-items-center overflow-y-auto bg-[#05061a]/80 p-4 backdrop-blur-md"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={closePick} role="dialog" aria-modal="true" aria-label="Choose what to watch">
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 24, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: EASE }}
        className="relative w-full max-w-4xl rounded-[28px] border border-star/10 bg-[#0a0d22]/95 p-6 shadow-[0_40px_120px_-30px_#000,0_0_80px_-50px_#f6c66b] md:p-8">
        <button onClick={closePick} aria-label="Close" className="absolute right-4 top-4 grid size-9 place-items-center rounded-full text-dust hover:bg-star/5 hover:text-star"><X className="size-4" /></button>
        <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.24em] text-polaris"><Clapperboard className="size-3.5" />The pitch · narrated, on the live prototype</p>
        <h2 className="display mt-3 text-[clamp(1.9rem,3.4vw,2.8rem)] text-star">What would you like <em className="serif font-normal text-polaris">to watch?</em></h2>
        <p className="mt-1.5 text-sm text-dust">Play one chapter on its own, tick several, or run the whole story. Chapters always play in story order.</p>

        <div className="mt-6 grid gap-2.5">
          {chapters.map((c, i) => {
            const on = sel.has(c.key)
            return (
              <motion.div key={c.key} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 + i * 0.05, duration: 0.4, ease: EASE }}
                className={`group grid grid-cols-[auto_1fr_auto] items-center gap-4 rounded-2xl border p-3.5 transition-colors md:p-4 ${on ? 'border-polaris/50 bg-polaris/[0.07]' : 'border-star/[0.07] bg-star/[0.02] hover:border-star/15'}`}>
                <button onClick={() => toggle(c.key)} role="checkbox" aria-checked={on} aria-label={`Include ${c.title} ${c.accent}`}
                  className={`grid size-6 place-items-center rounded-lg border transition-colors ${on ? 'border-polaris bg-polaris text-void' : 'border-star/25 text-transparent hover:border-polaris/60'}`}>
                  <Check className="size-3.5" strokeWidth={3} />
                </button>
                <button onClick={() => toggle(c.key)} className="min-w-0 text-left">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="num text-sm font-bold" style={{ color: ACCENT[c.key] }}>{c.n}</span>
                    <span className="text-[15px] font-semibold text-star">{c.title} <em className="serif font-normal text-polaris">{c.accent}</em></span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-dust">{c.ps}</span>
                  </div>
                  <p className="mt-1 truncate text-xs text-dust">{c.screens.length ? c.screens.join(' → ') : 'Full-screen opener: the brief, the stakes, the three chapters'}</p>
                </button>
                <div className="flex items-center gap-2">
                  <span className="num hidden text-xs text-dust sm:inline">{fmt(c.dur)}</span>
                  <button onClick={() => play([c.key])} className="flex items-center gap-1.5 rounded-full border border-polaris/40 px-3 py-1.5 text-xs font-semibold text-polaris transition-colors hover:bg-polaris hover:text-void">
                    <Play className="size-3 fill-current" />Play only this
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => setSel(sel.size === chapters.length ? new Set() : new Set(chapters.map((c) => c.key)))} className="text-xs text-dust underline decoration-star/20 hover:text-star">
            {sel.size === chapters.length ? 'Clear all' : 'Select all'}
          </button>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => play(null)} className="btn-ghost rounded-full px-5 py-2.5 text-sm">Whole pitch · {fmt(total)}</button>
            <button onClick={() => play(chapters.filter((c) => sel.has(c.key)).map((c) => c.key))} disabled={!sel.size}
              className="btn-polaris flex items-center gap-2 rounded-full px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-40">
              <Play className="size-3.5 fill-current" />{sel.size ? `Play ${sel.size} chapter${sel.size > 1 ? 's' : ''} · ${fmt(selDur)}` : 'Tick chapters to play'}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  )
}
