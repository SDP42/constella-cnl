import { ChevronLeft, ChevronRight, Loader2, MousePointer2, Pause, Play, Send, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { EASE } from '../motion'
import { SCENARIOS, SEATS } from '../relay/engine'
import { useSwitchSeat } from '../relay/seatSwitch'
import { useStory } from './store'
import { STORIES, type Beat } from './stories'

const initials = (n: string) => n.split(' ').map((w) => w[0]).join('')

/** Find the element on screen that best matches a phrase: the smallest card, row or list item containing it. */
function findSpot(text?: string): HTMLElement | null {
  if (!text) return null
  const t = text.toLowerCase()
  const els = [...document.querySelectorAll<HTMLElement>('main section, main li, main tr, main form, main h2, main h3')]
    .filter((e) => e.offsetParent && e.innerText?.toLowerCase().includes(t))
  // a row still waiting for someone beats one already decided, then the smallest wins
  const waiting = (e: HTMLElement) => (/pending|waiting|open|new\b|escalated/i.test(e.innerText) && !/approved|rejected|resolved|paid/i.test(e.innerText) ? 0 : 1)
  const area = (e: HTMLElement) => e.getBoundingClientRect().height * e.getBoundingClientRect().width
  els.sort((a, b) => waiting(a) - waiting(b) || area(a) - area(b))
  const hit = els[0]
  if (!hit) return null
  // a bare heading is too small to frame: lift it to its card
  return (hit.tagName.startsWith('H') ? hit.closest('section') : hit) as HTMLElement
}

function Spotlight({ text, beat }: { text?: string; beat: number }) {
  const [r, setR] = useState<DOMRect | null>(null)
  const scrolled = useRef(-1)
  useEffect(() => {
    setR(null)
    if (!text) return
    let tries = 0
    const id = setInterval(() => {
      const el = findSpot(text)
      if (el) {
        if (scrolled.current !== beat) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); scrolled.current = beat }
        setR(el.getBoundingClientRect())
      } else if (++tries > 30) setR(null)
    }, 350)
    return () => clearInterval(id)
  }, [text, beat])
  if (!r) return null
  const pad = 10
  return (
    <motion.div aria-hidden className="pointer-events-none fixed z-[60] rounded-[20px]"
      initial={{ opacity: 0 }} animate={{ opacity: 1, left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }} transition={{ duration: 0.45, ease: EASE }}
      style={{ boxShadow: '0 0 0 2px #f6c66b, 0 0 40px 6px rgba(246,198,107,0.35), 0 0 0 9999px rgba(5,6,26,0.45)' }}>
      <span className="absolute -top-3 left-4 rounded-full bg-polaris px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-void">look here</span>
    </motion.div>
  )
}

function Typed({ text }: { text: string }) {
  const reduce = useReducedMotion()
  const [n, setN] = useState(reduce ? text.length : 0)
  useEffect(() => {
    if (reduce) return setN(text.length)
    setN(0)
    const id = setInterval(() => setN((x) => (x >= text.length ? (clearInterval(id), x) : x + 2)), 14)
    return () => clearInterval(id)
  }, [text, reduce])
  return <>{text.slice(0, n)}<span className="opacity-0">{text.slice(n)}</span></>
}

function Curtain({ beat, onNext }: { beat: Extract<Beat, { kind: 'chapter' | 'card' }>; onNext: () => void }) {
  return (
    <motion.div className="fixed inset-0 z-[70] grid place-items-center bg-[#05061a]/80 p-6 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div initial={{ y: 30, opacity: 0, filter: 'blur(8px)' }} animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 0.7, ease: EASE }} className="max-w-2xl text-center">
        {beat.kind === 'chapter' && <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-polaris">Chapter {String(beat.n).padStart(2, '0')}</p>}
        <h2 className="display mt-3 text-5xl font-semibold tracking-tight md:text-7xl">{beat.title} <em className="serif text-polaris">{beat.accent}</em></h2>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-dust md:text-lg">{beat.line}</p>
        {beat.kind === 'chapter' && (
          <div className="mt-8 flex items-center justify-center gap-2">
            {beat.seats.map((k, i) => (
              <span key={i} className="flex items-center gap-2">
                {i > 0 && <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.4 + i * 0.15 }} className="h-px w-8 origin-left bg-polaris/60" />}
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.15, type: 'spring' }} className="grid size-11 place-items-center rounded-full text-xs font-bold text-void" style={{ background: SEATS[k].tone, boxShadow: `0 0 24px -4px ${SEATS[k].tone}` }} title={SEATS[k].name}>{initials(SEATS[k].name)}</motion.span>
              </span>
            ))}
          </div>
        )}
        {beat.kind === 'card' && beat.points && (
          <ul className="mx-auto mt-7 grid max-w-xl gap-2 text-left text-sm">
            {beat.points.map((p, i) => <motion.li key={p} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.12 }} className="flex items-center gap-3 rounded-xl border border-star/10 px-4 py-2.5"><span className="text-polaris">✦</span>{p}</motion.li>)}
          </ul>
        )}
        <button onClick={onNext} autoFocus className="btn-polaris mt-9 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm text-void">Continue <ChevronRight className="size-4" /></button>
      </motion.div>
    </motion.div>
  )
}

type SeatInfo = (typeof SEATS)[keyof typeof SEATS]

/** A ghost hand that travels from the story dialog to the thing on screen and clicks it. */
function Ghost({ to }: { to: { x: number; y: number } }) {
  const from = { x: window.innerWidth / 2, y: window.innerHeight - 90 }
  return (
    <motion.div aria-hidden className="pointer-events-none fixed left-0 top-0 z-[90]" initial={{ x: from.x, y: from.y, opacity: 0 }} animate={{ x: to.x, y: to.y, opacity: 1 }} transition={{ duration: 0.85, ease: EASE }}>
      <motion.span className="absolute -left-5 -top-5 size-10 rounded-full border-2 border-polaris" initial={{ scale: 0, opacity: 0 }} animate={{ scale: [0, 1.8], opacity: [0.9, 0] }} transition={{ delay: 0.9, duration: 0.6 }} />
      <MousePointer2 className="size-7 fill-polaris text-void drop-shadow-[0_0_12px_#f6c66b]" />
    </motion.div>
  )
}

/** The hand-off: the request leaves one person's seat and lands in the next person's, then the app switches persona. */
function Handoff({ from, to, done, where }: { from: SeatInfo; to: SeatInfo; done: string; where: string }) {
  const reduce = useReducedMotion()
  const Av = ({ s, d }: { s: SeatInfo; d: number }) => (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: d }} className="flex w-40 flex-col items-center text-center">
      <span className="grid size-20 place-items-center rounded-full font-display text-xl font-bold text-void" style={{ background: `radial-gradient(circle at 35% 30%, #fff9, ${s.tone} 60%)`, boxShadow: `0 0 50px -6px ${s.tone}` }}>{initials(s.name)}</span>
      <b className="mt-3 text-sm">{s.name}</b><span className="text-[11px] text-dust">{s.title}</span>
    </motion.div>
  )
  return (
    <motion.div className="fixed inset-0 z-[85] grid place-items-center bg-[#05061a]/85 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} role="status" aria-live="polite">
      <div className="flex flex-col items-center px-6">
        <p className="mb-8 font-mono text-[10.5px] uppercase tracking-[0.3em] text-polaris">Hand-off</p>
        <div className="relative flex items-center gap-6 md:gap-16">
          <Av s={from} d={0} />
          <svg viewBox="0 0 240 90" className="w-40 md:w-60" aria-hidden>
            <path id="hand-arc" d="M10,70 C70,-10 170,-10 230,70" fill="none" stroke="#ece4d6" strokeOpacity="0.15" strokeDasharray="4 6" />
            <motion.path d="M10,70 C70,-10 170,-10 230,70" fill="none" stroke={to.tone} strokeWidth="2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 1.3, ease: EASE, delay: 0.3 }} />
            {!reduce && <circle r="7" fill="#f6c66b" style={{ filter: 'drop-shadow(0 0 10px #f6c66b)', offsetPath: "path('M10,70 C70,-10 170,-10 230,70')", animation: 'flow 1.3s .3s cubic-bezier(.2,.7,.2,1) both' } as any} />}
          </svg>
          <Av s={to} d={1.2} />
        </div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="mt-9 flex items-center gap-2 text-center text-lg"><Send className="size-4 text-polaris" />{done}</motion.p>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }} className="mt-2 text-center text-sm text-dust">Switching to <b className="text-star">{to.name.split(' ')[0]}</b>'s seat · {where}</motion.p>
      </div>
    </motion.div>
  )
}

export default function StoryPlayer() {
  const { story, beat, ctx, results, set, stop } = useStory()
  const def = story ? STORIES[story] : null
  const switchSeat = useSwitchSeat()
  const loc = useLocation()
  const [busy, setBusy] = useState(false)
  const [auto, setAuto] = useState(false)
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null)
  const [hand, setHand] = useState<{ from: SeatInfo; to: SeatInfo; done: string; where: string } | null>(null)
  const [acting, setActing] = useState(false)
  const b = def?.beats[beat]
  const stepOf = (x?: Beat) => (x && x.kind === 'step' ? SCENARIOS.find((s) => s.id === x.scenario)!.steps[x.index] : null)
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

  /** Arrive in a beat: for a step, sit in that person's seat and open their screen, showing what is waiting for them. */
  const enter = async (i: number) => {
    const nb = def!.beats[i]
    set({ beat: i })
    const st = stepOf(nb)
    if (!st || nb.kind !== 'step') return
    setBusy(true)
    await switchSeat(st.seat, nb.route ? nb.route(useStory.getState().ctx) : st.screen, { quiet: true })
    setBusy(false)
  }
  /** Do this person's step: the ghost clicks it, the live API runs it, then the request is handed to the next seat. */
  const act = async () => {
    if (!def || !b || b.kind !== 'step' || acting) return
    const st = stepOf(b)!
    setActing(true)
    if (!useStory.getState().results[beat]) {
      const el = findSpot(b.spot?.(ctx))
      // aim for the real control the person would press, if it is on screen
      const btn = el && [...el.querySelectorAll<HTMLElement>('button, a')].find((x) => /approve|accept|take|resolve|rule|file|claim|share|send|register|raise|submit|compose|request/i.test(`${x.innerText} ${x.getAttribute('aria-label') ?? ''} ${x.title}`))
      const r = (btn ?? el)?.getBoundingClientRect()
      setGhost(r ? (btn ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: r.left + Math.min(r.width - 30, r.width * 0.7), y: r.top + Math.min(r.height / 2, 40) }) : { x: window.innerWidth * 0.55, y: window.innerHeight * 0.4 })
      await wait(1100)
      const c = { ...useStory.getState().ctx }
      try {
        const res = await st.run(c)
        set({ ctx: c, results: { ...useStory.getState().results, [beat]: res } })
      } catch (e: any) {
        set({ results: { ...useStory.getState().results, [beat]: { error: e.message } } })
      }
      setGhost(null)
      await wait(1400)
    }
    const nb = def.beats[beat + 1]
    const ns = stepOf(nb)
    if (!nb) { setActing(false); stop(); setAuto(false); return }
    if (ns && ns.seat !== st.seat) {
      const r = useStory.getState().results[beat]
      setHand({ from: SEATS[st.seat], to: SEATS[ns.seat], done: r && !('error' in r) ? r.headline : `${SEATS[st.seat].name.split(' ')[0]} ${st.verb}`, where: ns.screenLabel })
      await wait(2600)
      await enter(beat + 1)
      setHand(null)
    } else await enter(beat + 1)
    setActing(false)
  }
  const done = b?.kind === 'step' && !!results[beat]
  const next = () => {
    if (!def || busy || acting) return
    if (b?.kind === 'step' && !done) return void act()
    if (b?.kind === 'step') return void act() // already done: still hand off to the next seat
    if (beat + 1 >= def.beats.length) { stop(); setAuto(false); return }
    enter(beat + 1)
  }
  const prev = () => { if (beat > 0 && !busy && !acting) enter(beat - 1) }

  useEffect(() => {
    if (!auto || busy || acting || !b) return
    const t = setTimeout(next, b.kind === 'step' ? 6500 : 4500)
    return () => clearTimeout(t)
  }, [auto, busy, acting, beat]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') stop(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  if (!def || !b) return null
  const total = def.beats.length
  const res = results[beat]
  const step = stepOf(b)
  const seat = step ? SEATS[step.seat] : null
  const first = seat?.name.split(' ')[0]
  const chapter = [...def.beats.slice(0, beat + 1)].reverse().find((x) => x.kind === 'chapter') as Extract<Beat, { kind: 'chapter' }> | undefined

  return (
    <>
      <AnimatePresence>{b.kind !== 'step' && <Curtain key={beat} beat={b} onNext={next} />}</AnimatePresence>
      {b.kind === 'step' && !busy && !hand && !loc.pathname.startsWith('/p/') && <Spotlight text={b.spot?.(ctx)} beat={beat} />}
      {ghost && <Ghost to={ghost} />}
      <AnimatePresence>{hand && <Handoff {...hand} />}</AnimatePresence>
      <motion.aside initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} role="dialog" aria-label="Story mode"
        className="fixed bottom-4 left-1/2 z-[80] w-[min(560px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-[22px] border border-polaris/30 bg-[#0c0f26]/95 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8),0_0_60px_-30px_#f6c66b] backdrop-blur-xl">
        <div className="flex gap-0.5 px-4 pt-3">{def.beats.map((x, i) => <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i < beat ? 'bg-polaris/70' : i === beat ? 'bg-polaris' : x.kind === 'chapter' ? 'bg-star/25' : 'bg-star/10'}`} />)}</div>
        <div className="flex items-center justify-between px-4 pt-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-dust">
          <span>{def.title}{chapter && story === 'cnl' ? ` · ch ${chapter.n}` : ''}</span><span>{beat + 1} / {total}</span>
        </div>
        {b.kind === 'step' && seat && step && (
          <div className="px-4 pb-3 pt-2">
            <div className="flex items-center gap-3">
              <motion.span key={step.seat} initial={{ scale: 0.4, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} className="grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold text-void" style={{ background: seat.tone, boxShadow: `0 0 20px -4px ${seat.tone}` }}>{initials(seat.name)}</motion.span>
              <div className="min-w-0">
                <p className="truncate text-sm"><span className="text-dust">You are</span> <b>{seat.name}</b> <span className="text-dust">· {seat.title}</span></p>
                <p className="truncate text-xs text-polaris">{step.screenLabel}: {step.verb}</p>
              </div>
            </div>
            <p className="mt-3 min-h-[60px] text-[13.5px] leading-relaxed text-star/90"><Typed text={b.say} /></p>
            <div className="mt-2 min-h-[38px] rounded-xl border border-star/[0.07] bg-star/[0.03] px-3 py-2 text-xs">
              {busy ? <span className="flex items-center gap-2 text-polaris"><Loader2 className="size-3.5 animate-spin" />Sitting down in {first}'s seat…</span>
                : acting && !res ? <span className="flex items-center gap-2 text-polaris"><Loader2 className="size-3.5 animate-spin" />{first} {step.verb}, on the live API…</span>
                : res && 'error' in res ? <span className="text-alert">{res.error}</span>
                : res ? <span><b className="text-good">✓ {res.headline}</b>{res.detail && <span className="text-dust"> · {res.detail}</span>}</span>
                : <span className="text-dust">This is {first}'s screen right now. Press <b className="text-star">Act as {first}</b> to do the step and pass it on.</span>}
            </div>
          </div>
        )}
        <div className="flex items-center gap-2 border-t border-star/[0.06] px-3 py-2">
          <button onClick={stop} aria-label="Exit story" className="grid size-8 place-items-center rounded-full text-dust hover:bg-star/5 hover:text-star"><X className="size-4" /></button>
          <button onClick={() => setAuto((v) => !v)} className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-dust hover:text-star">{auto ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}{auto ? 'Pause' : 'Autopilot'}</button>
          <span className="ml-auto hidden text-[10.5px] text-dust sm:inline">← → · Esc</span>
          <button onClick={prev} disabled={beat === 0 || busy || acting} aria-label="Previous" className="btn-ghost grid size-8 place-items-center rounded-full disabled:opacity-30"><ChevronLeft className="size-4" /></button>
          <button onClick={next} disabled={busy || acting} className="btn-polaris flex items-center gap-1 rounded-full px-4 py-1.5 text-xs text-void disabled:opacity-50">
            {b.kind === 'step' && !done ? <>Act as {first}<MousePointer2 className="size-3.5" /></> : beat + 1 >= total ? 'Finish' : <>Next<ChevronRight className="size-3.5" /></>}
          </button>
        </div>
      </motion.aside>
    </>
  )
}
