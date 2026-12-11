import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { EASE } from '../motion'
import { as, SEATS, type SeatKey } from '../relay/engine'
import { useSwitchSeat } from '../relay/seatSwitch'
import { BEATS, LINES, SCENES, beatDur, cueTimes, type Act, type Beat, type Overlay } from './script'
import { EndCard, SceneOverlay, type PilotData } from './Scenes'
import { usePitch } from './store'

/**
 * The pitch director. One voice-over clip per beat; the clip's clock drives everything else, so the narration, captions,
 * spotlights and clicks can never drift apart. Navigation and seat changes happen before a clip starts (under a scene or a
 * seat cut), and the next screen is opened while a full-screen scene is still playing, so the narrator never waits.
 */

const q = (sel: string) => document.querySelector<HTMLElement>(`[data-pitch="${sel}"]`)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const visible = (el: HTMLElement | null) => !!el && el.getBoundingClientRect().height > 0
const initials = (n: string) => n.split(' ').map((w) => w[0]).join('')
/** Scroll so the element sits between the header and the caption box: centred if it fits, else top-aligned. */
function frame(el: HTMLElement) {
  if (el.closest('[role=dialog]')) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
  const capTop = document.getElementById('pitch-cap')?.getBoundingClientRect().top ?? window.innerHeight - 170
  const top = 84, bottom = capTop - 16, band = bottom - top
  const r = el.getBoundingClientRect()
  if (r.top >= top && r.bottom <= bottom) return
  const dy = r.height <= band ? r.top - (top + (band - r.height) / 2) : r.top - top
  window.scrollBy({ top: dy, behavior: 'smooth' })
}

function Spotlight({ sel, label }: { sel: string; label?: string }) {
  const [r, setR] = useState<DOMRect | null>(null)
  useEffect(() => {
    let raf = 0
    const loop = () => {
      const el = q(sel)
      const nr = el && visible(el) ? el.getBoundingClientRect() : null
      setR((o) => (o && nr && Math.abs(o.top - nr.top) < 0.5 && Math.abs(o.left - nr.left) < 0.5 && Math.abs(o.width - nr.width) < 0.5 && Math.abs(o.height - nr.height) < 0.5 ? o : nr))
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [sel])
  if (!r) return null
  const pad = 10
  const top = Math.max(6, r.top - pad), left = Math.max(6, r.left - pad)
  const h = Math.min(window.innerHeight - top - 6, r.height + pad * 2 - (top - (r.top - pad)))
  return (
    <motion.div aria-hidden className="pointer-events-none fixed z-[60] rounded-[22px]"
      initial={{ opacity: 0, left: left + 20, top: top + 20, width: r.width, height: h }}
      animate={{ opacity: 1, left, top, width: Math.min(window.innerWidth - left - 6, r.width + pad * 2), height: h }}
      transition={{ duration: 0.55, ease: EASE }} style={{ animation: 'pitchpulse 2.6s ease-in-out infinite' }}>
      {label && (
        <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.4 }}
          className={`absolute left-4 whitespace-nowrap rounded-full bg-polaris px-3 py-1 font-mono text-[10.5px] font-bold uppercase tracking-wider text-void shadow-[0_8px_30px_-6px_#f6c66b] ${top < 40 ? 'top-3' : '-top-3.5'}`}>
          {label}
        </motion.span>
      )}
    </motion.div>
  )
}

function Ghost({ at }: { at: { x: number; y: number; press: boolean } }) {
  return (
    <motion.div aria-hidden className="pointer-events-none fixed left-0 top-0 z-[90]" initial={false} animate={{ x: at.x, y: at.y }} transition={{ duration: 0.8, ease: EASE }}>
      {at.press && <motion.span className="absolute -left-6 -top-6 size-12 rounded-full border-2 border-polaris" initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 1.8, opacity: 0 }} transition={{ duration: 0.6 }} />}
      <svg width="30" height="30" viewBox="0 0 24 24" className="drop-shadow-[0_0_14px_#f6c66b]"><path d="M4 2 L4 19 L8.5 14.8 L11.6 21.5 L14.4 20.2 L11.4 13.7 L17.5 13.4 Z" fill="#f6c66b" stroke="#05061a" strokeWidth="1.3" strokeLinejoin="round" /></svg>
    </motion.div>
  )
}

function SeatCut({ seat, screen }: { seat: SeatKey; screen?: string }) {
  const s = SEATS[seat]
  return (
    <motion.div className="fixed inset-0 z-[75] grid place-items-center bg-[#05061a]/92 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
      <motion.div initial={{ scale: 0.9, opacity: 0, filter: 'blur(8px)' }} animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 0.5, ease: EASE }} className="flex flex-col items-center text-center">
        <span className="grid size-24 place-items-center rounded-full font-display text-2xl font-bold text-void" style={{ background: `radial-gradient(circle at 35% 30%, #fff9, ${s.tone} 62%)`, boxShadow: `0 0 70px -6px ${s.tone}` }}>{initials(s.name)}</span>
        <p className="mt-5 font-mono text-[10.5px] uppercase tracking-[0.3em] text-polaris">Taking a seat</p>
        <p className="display mt-2 text-4xl text-star">{s.name}</p>
        <p className="mt-1 text-dust">{s.title}{screen ? <> · <span className="text-star">{screen}</span></> : null}</p>
      </motion.div>
    </motion.div>
  )
}

function Captions({ beat, wi, scene }: { beat: Beat; wi: number; scene: (typeof SCENES)[number] }) {
  const toks = LINES[beat.id]?.tokens ?? []
  // sentence that contains the current word
  const sentences = useMemo(() => {
    const out: [number, number][] = []
    let s = 0
    toks.forEach((t, i) => { if (/[.?!]$/.test(t.w) || i === toks.length - 1) { out.push([s, i]); s = i + 1 } })
    return out
  }, [toks])
  const cur = sentences.find(([a, b]) => wi >= a && wi <= b) ?? sentences[0] ?? [0, -1]
  const seat = beat.seat ? SEATS[beat.seat] : null
  return (
    <div id="pitch-cap" className="pointer-events-none fixed inset-x-0 bottom-5 z-[95] flex justify-center px-4">
      <div className="w-[min(980px,100%)] rounded-[24px] border border-polaris/25 bg-[#0a0d22]/95 px-6 pb-4 pt-3 shadow-[0_30px_90px_-20px_#000,0_0_60px_-34px_#f6c66b] backdrop-blur-xl">
        <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em]">
          <span className="text-polaris">{scene.n}</span><span className="truncate text-dust">{scene.title} {scene.accent}</span>
          {seat && !beat.overlay && (
            <span className="ml-auto flex shrink-0 items-center gap-2 normal-case tracking-normal">
              <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-70" /><span className="relative inline-flex size-2 rounded-full bg-good" /></span>
              <span className="text-[11px] text-dust">Live in</span>
              <span className="grid size-5 place-items-center rounded-full text-[9px] font-bold text-void" style={{ background: seat.tone }}>{initials(seat.name)}</span>
              <span className="text-[11.5px] text-star">{seat.name}’s seat</span>
              {beat.screen && <span className="max-w-[260px] truncate text-[11px] text-dust">· {beat.screen}</span>}
            </span>
          )}
        </div>
        <p className="mt-2 min-h-[58px] text-[clamp(1.02rem,1.45vw,1.3rem)] font-medium leading-snug tracking-[-0.01em]">
          {toks.slice(cur[0], cur[1] + 1).map((t, k) => {
            const i = cur[0] + k
            return <span key={i} className="transition-colors duration-200" style={{ color: i <= wi ? '#ece4d6' : 'rgba(236,228,214,0.32)' }}>{t.w} </span>
          })}
        </p>
      </div>
    </div>
  )
}

export default function PitchPlayer() {
  const { scenes, stop, pick } = usePitch()
  // the chapters chosen for this run, as beat indices in story order, with their own timeline
  const list = useMemo(() => BEATS.map((_, k) => k).filter((k) => !scenes || scenes.includes(BEATS[k].scene)), []) // eslint-disable-line react-hooks/exhaustive-deps
  const startAt = useMemo(() => list.reduce<number[]>((a, _k, p) => (a.push(p ? a[p - 1] + beatDur(BEATS[list[p - 1]]) : 0), a), []), [list])
  const total = useMemo(() => list.reduce((a, k) => a + beatDur(BEATS[k]), 0), [list])
  const after = (idx: number, d: 1 | -1) => list[list.indexOf(idx) + d]
  const from = list[0] ?? 0
  const switchSeat = useSwitchSeat()
  const nav = useNavigate()
  const [i, setI] = useState(from)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [emits, setEmits] = useState<Set<string>>(new Set())
  const [spot, setSpot] = useState<{ sel: string; label?: string } | null>(null)
  const [ghost, setGhost] = useState<{ x: number; y: number; press: boolean } | null>(null)
  const [cut, setCut] = useState<{ seat: SeatKey; screen?: string } | null>(null)
  const [wi, setWi] = useState(-1)
  const [paused, setPaused] = useState(false)
  const [ended, setEnded] = useState(false)
  const [pilot, setPilot] = useState<PilotData>(null)
  const run = useRef(0)
  const overlayRef = useRef<Overlay | null>(null)
  useEffect(() => { overlayRef.current = overlay }, [overlay])
  const pausedRef = useRef(false)
  const seatRef = useRef<SeatKey | null>(null)
  const navP = useRef<Promise<void>>(Promise.resolve())
  const bar = useRef<HTMLDivElement>(null)
  const audio = useMemo(() => Object.fromEntries(BEATS.map((b) => {
    const a = new Audio(`/pitch/vo/${b.id}.mp3`)
    a.preload = 'auto'
    return [b.id, a]
  })), [])

  useEffect(() => {
    Object.values(audio).forEach((a) => a.load())
    if (import.meta.env.DEV) (window as any).__pitchAudio = audio
    // the screens the pitch visits: fetch their code now so no cut waits on a download
    void Promise.all([import('../pages/DataUnifier'), import('../pages/AccountTwin'), import('../pages/SiteTwin'), import('../pages/Solutions'), import('../pages/ModelLab'), import('../pages/Inbox'), import('../pages/Command'), import('../pages/Pilot')]).catch(() => {})
    as('rakesh', '/api/pilot/simulate', { method: 'POST', json: { action_rate: 0.65, uplift_scale: 1, runs: 300 } }).then(setPilot).catch(() => {})
    return () => { run.current++; Object.values(audio).forEach((a) => a.pause()) }
  }, [audio])

  const needs = (b: Beat) => !!((b.seat && seatRef.current !== b.seat) || (b.route && location.pathname !== b.route))
  const go = useCallback(async (b: Beat) => {
    if (!needs(b)) return
    const key = b.seat ?? seatRef.current ?? 'rakesh'
    await switchSeat(key, b.route, { quiet: true })
    seatRef.current = key
  }, [switchSeat])

  const waitReady = async (sel: string | undefined, rid: number) => {
    if (!sel) return
    const t0 = performance.now()
    while (run.current === rid && !visible(q(sel)) && performance.now() - t0 < 12000) await sleep(80)
    if (import.meta.env.DEV && run.current === rid && !visible(q(sel))) console.warn('[pitch] ready anchor never appeared:', sel)
  }

  const ghostClick = async (sel: string, text: string | undefined, rid: number) => {
    const base = q(sel)
    if (!base) return
    const el = text ? ([...base.querySelectorAll<HTMLElement>('button, a')].find((b) => b.innerText.includes(text)) ?? base) : base
    frame(el)
    await sleep(450)
    if (run.current !== rid) return
    const r = el.getBoundingClientRect()
    setGhost((g) => g ?? { x: window.innerWidth * 0.5, y: window.innerHeight - 140, press: false })
    await sleep(30)
    setGhost({ x: r.left + Math.min(r.width / 2, 160), y: r.top + r.height / 2, press: false })
    await sleep(820)
    if (run.current !== rid) return
    setGhost((g) => (g ? { ...g, press: true } : g))
    el.click()
    await sleep(700)
    if (run.current === rid) setGhost(null)
  }

  const fire = (a: Act, rid: number) => {
    if (import.meta.env.DEV) {
      const sel = 'spot' in a ? a.spot : 'click' in a ? a.click : null
      if (sel) setTimeout(() => { if (run.current === rid && !visible(q(sel))) console.warn('[pitch] anchor missing 3 s after cue:', sel) }, 3000)
      ;(window as any).__pitchLog?.push(`${BEATS[i]?.id ?? ''} ${JSON.stringify(a)}`)
    }
    if ('emit' in a) setEmits((s) => new Set(s).add(a.emit))
    else if ('clear' in a) setSpot(null)
    else if ('click' in a) void ghostClick(a.click, a.text, rid)
    else if ('spot' in a) {
      setSpot({ sel: a.spot, label: a.label })
      // results that load after a click (e.g. the composed BOM) may take a moment to render
      void (async () => {
        const t0 = performance.now()
        while (run.current === rid && !visible(q(a.spot)) && performance.now() - t0 < 3000) await sleep(80)
        const el = q(a.spot)
        if (el && run.current === rid) frame(el)
      })()
    }
  }

  const play = (idx: number) => {
    const rid = ++run.current
    Object.values(audio).forEach((a) => { a.pause() })
    const b = BEATS[idx]
    setI(idx); setEnded(false); setSpot(null); setGhost(null); setWi(-1)
    ;(async () => {
      if (b.overlay) {
        setEmits(new Set())
        setOverlay(b.overlay)
        setCut(null)
        // open the next screen underneath while this scene plays
        const nx = BEATS[after(idx, 1) ?? -1]
        if (nx && !nx.overlay) setTimeout(() => { if (run.current === rid) navP.current = go(nx) }, 800)
      } else {
        await navP.current
        if (run.current !== rid) return
        const moving = needs(b)
        if (moving && !overlayRef.current) setCut({ seat: b.seat ?? seatRef.current ?? 'rakesh', screen: b.screen })
        await go(b)
        await waitReady(b.ready, rid)
        await sleep(moving ? 500 : 80)
        if (run.current !== rid) return
        setOverlay(null); setCut(null)
        if (moving) await sleep(380)
      }
      while (pausedRef.current && run.current === rid) await sleep(100)
      if (run.current !== rid) return
      const a = audio[b.id]
      a.currentTime = 0
      if (import.meta.env.DEV) a.playbackRate = (window as any).__pitchRate ?? 1 // dev only: rehearse faster
      const cues = cueTimes(b)
      const toks = LINES[b.id]?.tokens ?? []
      let k = 0, w = -1
      const tick = () => {
        if (run.current !== rid) return
        const t = a.currentTime
        while (k < cues.length && cues[k].t <= t + 0.04) fire(cues[k++].do, rid)
        let nw = w
        while (nw + 1 < toks.length && toks[nw + 1].t <= t + 0.02) nw++
        if (nw !== w) { w = nw; setWi(nw) }
        if (bar.current) bar.current.style.width = `${((startAt[list.indexOf(idx)] + Math.min(t, beatDur(b))) / total) * 100}%`
        if (!a.ended) requestAnimationFrame(tick)
      }
      a.onended = () => {
        if (run.current !== rid) return
        setWi(toks.length)
        setTimeout(() => {
          if (run.current !== rid) return
          const nx = after(idx, 1)
          if (nx != null) play(nx)
          else { setEnded(true); setSpot(null); setOverlay(null) }
        }, b.overlay && BEATS[after(idx, 1) ?? -1]?.overlay ? 450 : 300)
      }
      const tryPlay = () => a.play().then(() => true, (e) => { if (import.meta.env.DEV) console.warn('[pitch] play failed:', b.id, e?.name, e?.message); return false })
      if (!(await tryPlay())) {
        await sleep(300)
        if (run.current !== rid) return
        if (!(await tryPlay())) { setPaused(true); pausedRef.current = true } // blocked: the play button resumes
      }
      requestAnimationFrame(tick)
    })()
  }

  useEffect(() => { play(from) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const togglePause = () => {
    const a = audio[BEATS[i].id]
    const p = !pausedRef.current
    pausedRef.current = p
    setPaused(p)
    if (p) a.pause()
    else if (!a.ended) void a.play()
  }
  const exit = () => { run.current++; Object.values(audio).forEach((a) => a.pause()); stop() }
  const jump = (idx: number | undefined) => { if (idx == null) return; pausedRef.current = false; setPaused(false); play(idx) }
  const step = (d: 1 | -1) => jump(after(i, d))
  const choose = () => { exit(); pick() }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exit()
      else if (e.key === ' ') { e.preventDefault(); togglePause() }
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const b = BEATS[i]
  const scene = SCENES.find((s) => s.key === b.scene)!
  // portal to <body>: the app shell is its own stacking context, and the pitch must sit above dialogs such as the opportunity drawer
  return createPortal(
    <>
      <AnimatePresence mode="sync">{overlay && !ended && <motion.div key={overlay}><SceneOverlay kind={overlay} emits={emits} pilot={pilot} /></motion.div>}</AnimatePresence>
      <AnimatePresence>{cut && <SeatCut key={cut.seat + (cut.screen ?? '')} {...cut} />}</AnimatePresence>
      {spot && !overlay && !cut && !ended && <Spotlight key={spot.sel} {...spot} />}
      {ghost && !ended && <Ghost at={ghost} />}
      {ended && <EndCard partial={!!scenes} onReplay={() => jump(list[0])} onChoose={choose} onExplore={exit} onHome={() => { exit(); nav('/') }} />}

      {/* progress, one segment per scene */}
      <div className="fixed inset-x-0 top-0 z-[96] h-1 bg-star/[0.06]">
        <div ref={bar} className="h-full bg-gradient-to-r from-polaris to-[#ffd58a] shadow-[0_0_12px_#f6c66b]" style={{ width: ended ? '100%' : `${((startAt[list.indexOf(i)] ?? 0) / total) * 100}%` }} />
        <div className="absolute inset-0 flex">
          {SCENES.filter((s) => list.some((k) => BEATS[k].scene === s.key)).map((s) => {
            const first = list.find((k) => BEATS[k].scene === s.key)
            const w = list.filter((k) => BEATS[k].scene === s.key).reduce((a, k) => a + beatDur(BEATS[k]), 0)
            return <button key={s.key} onClick={() => jump(first)} title={`${s.n} · ${s.title} ${s.accent}`} className="h-3 border-r border-[#05061a]" style={{ width: `${(w / total) * 100}%` }} aria-label={`Jump to ${s.title} ${s.accent}`} />
          })}
        </div>
      </div>

      {!ended && <Captions beat={b} wi={wi} scene={scene} />}

      <div className="pointer-events-auto fixed right-4 top-3 z-[97] flex items-center gap-1 rounded-full border border-star/10 bg-[#0a0d22]/95 p-1 backdrop-blur-xl">
        <button onClick={() => step(-1)} aria-label="Previous beat" className="grid size-8 place-items-center rounded-full text-dust hover:bg-star/5 hover:text-star"><ChevronLeft className="size-4" /></button>
        <button onClick={togglePause} aria-label={paused ? 'Play' : 'Pause'} className="grid size-9 place-items-center rounded-full bg-polaris text-void">{paused ? <Play className="size-4" /> : <Pause className="size-4" />}</button>
        <button onClick={() => step(1)} aria-label="Next beat" className="grid size-8 place-items-center rounded-full text-dust hover:bg-star/5 hover:text-star"><ChevronRight className="size-4" /></button>
        <button onClick={choose} title="Choose chapters" className="num rounded-full px-2 py-1 text-[10.5px] text-dust hover:bg-star/5 hover:text-polaris">{scene.n}{scenes ? ` · ${scenes.length} of ${SCENES.length}` : ''}</button>
        <button onClick={exit} aria-label="Exit pitch" className="grid size-8 place-items-center rounded-full text-dust hover:bg-star/5 hover:text-star"><X className="size-4" /></button>
      </div>
    </>,
    document.body,
  )
}
