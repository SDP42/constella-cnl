import { useGSAP } from '@gsap/react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ArrowUpRight, ChevronDown, Clapperboard, Play } from 'lucide-react'
import { useStory } from '@/app/story/store'
import { usePitch } from '@/app/pitch/store'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Aura } from '@/components/Aura'
import { Spectrum } from '@/components/Spectrum'
import { Glyph, DIV_HEX, Mark, type DivCode } from '@/components/Glyph'
import { AppPreview } from '@/components/landing/AppPreview'
import { DomeOpening } from '@/components/landing/DomeOpening'
import { Brief } from '@/components/landing/Brief'
import { FivePoints } from '@/components/landing/FivePoints'
import { SolutionReel } from '@/components/landing/SolutionReel'
import { UnderTheHood } from '@/components/landing/UnderTheHood'
import CountUp from '@/components/reactbits/CountUp'
import { api, login } from '@/lib/api'
import { homeFor, type Role } from '@/lib/auth'
import { inr } from '@/lib/format'
import { gsap, prefersReducedMotion, ScrollTrigger, scrollToId, useSmoothScroll } from '@/lib/motion'

import networkSnapshot from '@/data/network.snapshot.json'
import statsSnapshot from '@/data/stats.snapshot.json'

const Globe = lazy(() => import('@/components/three/Globe').then((m) => ({ default: m.Globe })))

const CHAPTERS = [
  { k: '01 · The network', short: 'Network', t: '', d: 'CNL reaches 10,000+ channel partners across India — resellers, system integrators, retailers and enterprises — through five product divisions.', stat: 'Mumbai HQ · 31+ branches · 25+ brands' },
  { k: '02 · The spectrum', short: 'Spectrum', t: 'Read each star’s', d: 'Each partner buys from several divisions, but each division sees only its own slice. Constella joins every slice into one account twin, and the dark lines in its spectrum are what the partner buys elsewhere.', stat: '24 cities · 600 sample partners · 1 golden record each' },
  { k: '03 · One partner', short: 'Zoom', t: 'Zoom into', d: 'TechNova Systems buys panels and PCs — but no cabling, hubs or AMC. Constella spots the missing Smart Classroom, routes it to the right owner and drafts the pitch.', stat: 'p = 0.58 · fits credit · 70/30 split credit' },
]

const SEATS: { key: string; name: string; role: Role; title: string; div: DivCode }[] = [
  { key: 'priya', name: 'Priya Nair', role: 'rep', title: 'Key Account Manager · Enterprise', div: 'EB' },
  { key: 'arjun', name: 'Arjun Mehta', role: 'rep', title: 'Channel Sales · Gadgets', div: 'FMSG' },
  { key: 'rakesh', name: 'Rakesh Iyer', role: 'head', title: 'National Sales Head', div: 'HON' },
  { key: 'meera', name: 'Meera Shah', role: 'architect', title: 'Solutions Architect', div: 'FMCT' },
  { key: 'neha', name: 'Neha Kulkarni', role: 'steward', title: 'Data & RevOps Steward', div: 'SVC' },
  { key: 'vikram', name: 'Vikram Rao', role: 'partner', title: 'Partner · TechNova Systems', div: 'EB' },
]

export default function Landing() {
  useSmoothScroll()
  const nav = useNavigate()
  const root = useRef<HTMLDivElement>(null)
  const progress = useRef(0)
  const flightRef = useRef<HTMLElement>(null)
  const globeWrap = useRef<HTMLDivElement>(null)
  const [chapter, setChapter] = useState(0)
  // baked snapshots render instantly while the (possibly sleeping) free-tier API wakes up
  const net = useQuery<any>({ queryKey: ['public-network'], queryFn: () => api('/api/public/network'), staleTime: 300_000, placeholderData: networkSnapshot as any })
  const [busy, setBusy] = useState<string | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const stats = useQuery<any>({ queryKey: ['public-stats'], queryFn: () => api('/api/public/stats'), staleTime: 60_000, placeholderData: statsSnapshot as any })

  // R3F measures its container once; nudge it after the sticky stage has laid out
  useEffect(() => {
    if (!net.data) return
    const ids = [120, 600, 1500].map((ms) => setTimeout(() => dispatchEvent(new Event('resize')), ms))
    return () => ids.forEach(clearTimeout)
  }, [net.data])

  useEffect(() => {
    const on = () => {
      setScrolled(scrollY > 30)
      const el = flightRef.current
      if (!el) return
      const top = el.offsetTop
      const span = el.offsetHeight - innerHeight
      const p = Math.min(1, Math.max(0, (scrollY - top) / span))
      progress.current = prefersReducedMotion() ? Math.max(p, 0.7) : p
      // exit: blur-zoom-through into the constellation
      const out = Math.min(1, Math.max(0, (p - 0.86) / 0.14))
      if (globeWrap.current) {
        globeWrap.current.style.filter = `blur(${(out * 18).toFixed(1)}px)`
        globeWrap.current.style.transform = `scale(${(1 + out * 0.35).toFixed(3)})`
        globeWrap.current.style.opacity = String(1 - out)
      }
      const c = p < 0.3 ? 0 : p < 0.62 ? 1 : 2
      setChapter((prev) => (prev === c ? prev : c))
    }
    on()
    // re-measure once layout settles (fonts, images, restored scroll), otherwise the first frame can show the wrong chapter
    const ids = [50, 300, 1000, 2500].map((ms) => setTimeout(on, ms))
    addEventListener('scroll', on, { passive: true })
    addEventListener('resize', on)
    addEventListener('load', on)
    return () => { ids.forEach(clearTimeout); removeEventListener('scroll', on); removeEventListener('resize', on); removeEventListener('load', on) }
  }, [])

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      gsap.utils.toArray<HTMLElement>('.reveal').forEach((el, i) =>
        gsap.from(el, { y: 40, opacity: 0, filter: 'blur(6px)', duration: 1, ease: 'expo.out', delay: (i % 4) * 0.05,
          scrollTrigger: { trigger: el, start: 'top 90%', once: true } }),
      )
      document.fonts?.ready.then(() => ScrollTrigger.refresh())
    },
    { scope: root },
  )

  const enter = async (key: string, role: Role) => {
    setBusy(key)
    try {
      await login(key)
      nav(homeFor(role))
    } finally {
      setBusy(null)
    }
  }
  const s = stats.data

  return (
    <div ref={root} className="relative overflow-x-clip text-star">
      <DomeOpening />
      <Aura />

      {/* nav — glass */}
      <header className="fixed inset-x-0 top-3 z-50 flex justify-center px-3">
        <div className={`flex w-full max-w-6xl items-center justify-between rounded-full border px-4 py-2 transition-all duration-500 ${scrolled ? 'glass border-star/10 shadow-2xl' : 'border-transparent bg-transparent'}`}>
          <a href="#top" className="flex items-center gap-2.5 pl-1" aria-label="Constella home">
            <Mark size={26} />
            <span className="font-display text-[18px] font-semibold tracking-[-0.04em]">Constella</span>
          </a>
          <nav className="hidden items-center gap-1 text-sm md:flex">
            {[['brief', 'The brief'], ['solutions', 'Solutions'], ['journey', 'Our answer'], ['proof', 'Proof'], ['seats', 'Seats']].map(([id, l]) => (
              <button key={id} onClick={() => scrollToId(id)} className="rounded-full px-3.5 py-1.5 text-dust transition-colors hover:bg-star/[0.06] hover:text-star">
                {l}
              </button>
            ))}
          </nav>
          <button onClick={() => scrollToId('seats')} className="btn-polaris rounded-full px-4 py-2 text-sm transition-transform hover:scale-[1.03]">
            Open workspace
          </button>
        </div>
      </header>

      {/* cinematic 3D flight through the partner network (sticky stage, scroll-scrubbed) */}
      <section id="flight" ref={flightRef} className="relative h-[280vh] bg-night" aria-label="Flight through CNL's partner network">
        <div className="sticky top-0 h-dvh w-full overflow-hidden">
          {net.data && (
            <div ref={globeWrap} className="absolute inset-0 will-change-[filter,transform,opacity]">
              <Suspense fallback={null}>
                <Globe cities={net.data.cities} progress={progress} className="absolute inset-0" />
              </Suspense>
            </div>
          )}
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(5,6,26,.92)_0%,rgba(5,6,26,.6)_34%,transparent_62%)]" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-sky to-transparent" />
          {/* chapters */}
          <div className="pointer-events-none absolute inset-0 mx-auto flex max-w-6xl items-center px-5">
            <div className="relative h-[60vh] w-full max-w-xl">
              {CHAPTERS.map((c, i) => (
                <article key={c.k} className={`absolute inset-0 flex flex-col justify-center text-star transition-all duration-700 ease-out ${chapter === i ? 'translate-y-0 opacity-100 blur-0' : chapter > i ? '-translate-y-10 opacity-0 blur-sm' : 'translate-y-10 opacity-0 blur-sm'}`}>
                  <p className="font-mono text-xs uppercase tracking-[0.24em] text-polaris/90">{c.k}</p>
                  {i === 0 ? (
                    <h1 className="display mt-4 text-[clamp(3rem,7.4vw,6.8rem)]">
                      Every partner<br />is a <em className="starlight pr-2">star.</em>
                    </h1>
                  ) : (
                    <h2 className="display mt-4 text-[clamp(2.4rem,5.4vw,4.8rem)]">{c.t} <em className="starlight">{i === 1 ? 'spectrum.' : 'Pune.'}</em></h2>
                  )}
                  <p className="mt-5 max-w-md text-lg leading-relaxed text-star/75">{c.d}</p>
                  {c.stat && <p className="mt-6 font-mono text-sm text-star/90"><span className="text-polaris">✦</span> {c.stat}</p>}
                  {i === 0 && (
                    <div className="pointer-events-auto mt-8 flex gap-3">
                      <button onClick={() => usePitch.getState().start()} className="btn-polaris flex items-center gap-2 rounded-full px-6 py-3.5 transition-transform hover:scale-[1.03]">
                        <Play className="size-4 fill-current" />Watch the pitch <span className="font-mono text-[11px] opacity-70">8 min</span>
                      </button>
                      <button onClick={() => scrollToId('seats')} className="flex items-center gap-2 rounded-full border border-star/20 px-5 py-3.5 text-sm text-star transition-colors hover:border-polaris/40">
                        Choose a seat <ArrowRight className="size-4" />
                      </button>
                      <button onClick={() => useStory.getState().start('cnl')} className="flex items-center gap-2 rounded-full border border-polaris/40 bg-polaris/[0.06] px-5 py-3.5 text-sm text-polaris transition-colors hover:bg-polaris/15">
                        <Clapperboard className="size-4" />Watch a day at CNL
                      </button>
                      <span className="hidden items-center gap-2 px-2 py-3.5 text-sm text-star/60 md:flex">Scroll <ChevronDown className="size-4 animate-bounce" /></span>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
          {/* Pune zoom: the account twin surfaces from the map */}
          <div className={`pane pointer-events-none absolute bottom-[14%] right-[6%] hidden w-[22rem] p-5 transition-all duration-700 lg:block ${chapter >= 1 ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'}`}>
            <p className="label">Account twin · Pune</p>
            <p className="mt-1 font-display text-xl font-semibold tracking-tight">TechNova <em className="text-polaris">Systems</em></p>
            <Spectrum shares={{ EB: 0.81, FMCT: 0.19 }} className="mt-4" />
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div><p className="text-dust">Wallet share</p><p className="num text-lg text-star">6%</p></div>
              <div><p className="text-dust">Next best</p><p className="font-semibold text-polaris">Smart Classroom</p></div>
            </div>
            <p className="mt-3 border-t border-star/10 pt-3 text-[11px] text-dust">Dark lines: Honeywell cabling & hubs · drones · display AMC, bought elsewhere today.</p>
          </div>
          {/* progress rail */}
          <div className="absolute right-5 top-1/2 hidden -translate-y-1/2 flex-col items-end gap-3 md:flex" aria-hidden>
            {CHAPTERS.map((c, i) => (
              <div key={c.k} className="flex items-center gap-3">
                <span className={`font-mono text-[11px] uppercase tracking-widest transition-colors ${chapter === i ? 'text-star' : 'text-star/35'}`}>{c.short}</span>
                <span className={`h-[3px] rounded-full transition-all duration-500 ${chapter === i ? 'w-10 bg-polaris' : 'w-4 bg-star/25'}`} />
              </div>
            ))}
          </div>
        </div>
      </section>
      <Brief />

      <SolutionReel />

      <FivePoints s={stats.data} />

      <AppPreview />

      {/* capabilities: two marquee rows in opposite directions, star separators */}
      <section id="inventions" className="overflow-hidden border-y border-star/[0.06] py-16" aria-label="Capabilities">
        {[0, 1].map((row) => (
          <div key={row} className={`flex w-max gap-12 py-2 ${row ? 'animate-[marquee_46s_linear_infinite_reverse]' : 'animate-marquee'}`}>
            {Array.from({ length: 2 }).flatMap((_, k) =>
              (row ? ['Deal desk', 'Credit grades', 'Annuity ledger', 'Brand portal', 'Churn radar', 'FY29 path', 'Pilot lab', 'Audit trail']
                : ['Account twin', 'Next-best solution', 'Value-at-stake', 'Whisper capture', 'Split credit', 'DaaS-ify', 'Voice copilot', 'Zero-touch renewal']
              ).map((w, i) => (
                <span key={`${k}-${i}`} className={`flex items-center gap-12 whitespace-nowrap text-[clamp(1.8rem,4vw,3.6rem)] tracking-[-0.03em] ${(i + row) % 3 === 1 ? 'serif text-polaris' : 'font-medium text-star/85'}`}>
                  {w}<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden className="opacity-60"><path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z" fill="#f6c66b" /></svg>
                </span>
              )))}
          </div>
        ))}
      </section>

      {/* proof */}
      <section id="proof" className="px-5 py-28" aria-labelledby="proof-h">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="proof-h" className="display text-[clamp(2.4rem,5vw,4.4rem)]">The sky, <em className="starlight">tonight.</em></h2>
            <p className="font-mono text-[11px] uppercase tracking-widest text-dust">From the running API · synthetic CNL network</p>
          </div>
          <dl className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-[18px] border border-star/[0.08] bg-star/[0.08] md:grid-cols-4">
            {[
              { k: 'Raw division records', v: s?.raw_records },
              { k: 'Golden partners', v: s?.accounts },
              { k: 'Signals detected', v: s?.signals },
              { k: 'Opportunities routed', v: s?.opportunities },
              { k: 'Open pipeline', v: s?.pipeline_value, money: true },
              { k: 'Annuity identified', v: s?.annuity_value, money: true },
              { k: 'Model AUC · back-test', v: s?.auc, dec: 3 },
              { k: 'Entity-match precision', v: s?.resolution_precision, pct: true },
            ].map((m) => (
              <div key={m.k} className="reveal group bg-dome p-6 transition-colors hover:bg-dome-2">
                <dt className="font-mono text-[10.5px] uppercase tracking-widest text-dust">{m.k}</dt>
                <dd className="num mt-3 text-[clamp(1.8rem,3.4vw,2.8rem)] font-light tracking-tight text-polaris">
                  {m.v == null ? '—' : m.money ? inr(m.v, 1) : m.pct ? `${(m.v * 100).toFixed(1)}%` : m.dec ? m.v.toFixed(m.dec) : <CountUp to={m.v} separator="," duration={1.6} />}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <UnderTheHood />

      {/* seats */}
      <section id="seats" className="mx-auto max-w-6xl px-5 py-28" aria-labelledby="seats-h">
        <h2 id="seats-h" className="reveal display text-[clamp(2.4rem,5vw,4.4rem)]">Take your seat at the <em className="starlight">telescope.</em></h2>
        <p className="reveal mt-4 max-w-xl text-lg text-dust">Six people, six jobs, one sky. Each seat signs in with its own role, territory and data permissions.</p>
        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SEATS.map((p) => (
            <button key={p.key} onClick={() => enter(p.key, p.role)} disabled={!!busy}
              className="reveal pane lift group relative flex min-h-52 flex-col justify-between overflow-hidden p-6 text-left disabled:opacity-60">
              <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full opacity-0 blur-3xl transition-opacity duration-700 group-hover:opacity-30" style={{ background: DIV_HEX[p.div] }} />
              <div className="relative flex items-start justify-between">
                <span className="grid size-12 place-items-center rounded-full font-display text-sm font-bold text-void transition-transform duration-500 group-hover:scale-110"
                  style={{ background: `radial-gradient(circle at 35% 30%, #fffb, ${DIV_HEX[p.div]} 58%)`, boxShadow: `0 0 26px -4px ${DIV_HEX[p.div]}` }}>
                  {p.name.split(' ').map((w) => w[0]).join('')}
                </span>
                <span className="grid size-9 place-items-center rounded-full border border-star/15 text-dust transition-all duration-300 group-hover:rotate-45 group-hover:border-polaris group-hover:bg-polaris group-hover:text-void"><ArrowUpRight className="size-4" /></span>
              </div>
              <div className="relative">
                <span className="label">{p.role} · opens {({ rep: 'Mission inbox', head: 'Command center', architect: 'Solution composer', steward: 'Data unifier', partner: 'My proposals' })[p.role]}</span>
                <div className="mt-2 flex items-center gap-2"><Glyph div={p.div} size={13} /><span className="font-display text-2xl font-semibold tracking-tight">{p.name}</span></div>
                <div className="mt-1 text-sm text-dust">{busy === p.key ? 'Opening the dome…' : p.title}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="px-5 py-32 text-center">
        <p className="display mx-auto max-w-5xl text-[clamp(2.8rem,7vw,6.4rem)]">
          Sell the <em className="starlight">solution.</em><br />Keep the <em className="starlight">service.</em>
        </p>
        <div className="mt-12 flex flex-wrap justify-center gap-3">
          <button onClick={() => usePitch.getState().start()} className="btn-polaris flex items-center gap-2 rounded-full px-8 py-4 text-base transition-transform hover:scale-[1.04]"><Play className="size-4 fill-current" />Watch the pitch</button>
          <button onClick={() => scrollToId('seats')} className="rounded-full border border-star/20 px-7 py-4 text-base text-star hover:border-polaris/40">Open the workspace</button>
          <button onClick={() => useStory.getState().start('cnl')} className="flex items-center gap-2 rounded-full border border-polaris/40 px-7 py-4 text-base text-polaris hover:bg-polaris/10"><Clapperboard className="size-4" />Watch a day at CNL</button>
        </div>
      </section>

      <footer className="mx-auto max-w-6xl px-5 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-star/[0.08] px-1 pt-6 text-sm text-dust">
          <span className="flex items-center gap-2"><Mark size={20} /> Constella — built for the Creative Newtech × E-Cell IIT Bombay hackathon</span>
          <span>Data is synthetic · company facts cited from CNL public filings</span>
        </div>
      </footer>
    </div>
  )
}
