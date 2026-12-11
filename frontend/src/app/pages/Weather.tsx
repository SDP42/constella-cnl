import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { inr, pct } from '@/lib/format'
import { OpportunityDrawer } from '../OpportunityDrawer'
import { Card, DataBadge, Loading, Page, Reasoning, useApi } from '../kit'

const SKY: Record<string, { label: string; tone: string; line: string }> = {
  sunny: { label: 'Clear skies', tone: '#f6c66b', line: 'Pipeline covers the run-rate and little is slipping.' },
  partly: { label: 'Partly cloudy', tone: '#8fb8ff', line: 'Close to the run-rate. Watch the late deals.' },
  rain: { label: 'Showers', tone: '#7c9bff', line: 'Too many deals are past due or escalated.' },
  storm: { label: 'Storm warning', tone: '#ff6b7a', line: 'Pipeline will not hold the run-rate this quarter.' },
}

/** Animated weather glyph: the sun turns, clouds drift, rain falls, lightning flashes. */
function Glyph({ sky, wind }: { sky: string; wind: number }) {
  const reduce = useReducedMotion()
  const sun = sky === 'sunny' || sky === 'partly'
  const cloud = sky !== 'sunny'
  const rain = sky === 'rain' || sky === 'storm'
  const drift = Math.min(14, 4 + wind)
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-40" aria-hidden>
      {sun && (
        <motion.g style={{ transformOrigin: '62px 46px' }} animate={reduce ? undefined : { rotate: 360 }} transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}>
          {Array.from({ length: 12 }).map((_, i) => <line key={i} x1="62" y1="12" x2="62" y2="20" stroke="#f6c66b" strokeWidth="3" strokeLinecap="round" transform={`rotate(${i * 30} 62 46)`} />)}
        </motion.g>
      )}
      {sun && <circle cx="62" cy="46" r="20" fill="#f6c66b" style={{ filter: 'drop-shadow(0 0 14px #f6c66b)' }} />}
      {cloud && (
        <motion.g animate={reduce ? undefined : { x: [-drift / 2, drift / 2, -drift / 2] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}>
          <path d="M44 84 a18 18 0 0 1 4-35 a24 24 0 0 1 46-6 a18 18 0 0 1 22 22 a14 14 0 0 1-4 19z" fill={sky === 'storm' ? '#3b3f66' : sky === 'rain' ? '#4b5288' : '#c9cbe6'} opacity={sky === 'partly' ? 0.92 : 1} />
        </motion.g>
      )}
      {rain && Array.from({ length: sky === 'storm' ? 9 : 6 }).map((_, i) => (
        <motion.line key={i} x1={52 + i * 7} y1="88" x2={48 + i * 7} y2="98" stroke="#8fb8ff" strokeWidth="2" strokeLinecap="round"
          animate={reduce ? undefined : { y: [0, 18], opacity: [0, 1, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.13, ease: 'easeIn' }} />
      ))}
      {sky === 'storm' && (
        <motion.path d="M86 82 l-10 16 h8 l-6 14 l16-20 h-8 l6-10z" fill="#f6c66b" animate={reduce ? undefined : { opacity: [0, 0, 1, 0, 1, 0, 0] }} transition={{ duration: 3.2, repeat: Infinity }} />
      )}
      {wind > 0 && Array.from({ length: Math.min(3, wind) }).map((_, i) => (
        <motion.path key={i} d={`M118 ${30 + i * 10} q12 -4 24 0`} stroke="#aba6bc" strokeWidth="1.5" fill="none" strokeLinecap="round"
          animate={reduce ? undefined : { x: [0, 10, 0], opacity: [0.2, 0.8, 0.2] }} transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.4 }} />
      ))}
    </svg>
  )
}

function Gauge({ v, tone }: { v: number; tone: string }) {
  const a = Math.min(1.4, v) / 1.4
  const R = 46, len = Math.PI * R
  return (
    <svg viewBox="0 0 110 62" className="w-28" aria-label={`Coverage ${Math.round(v * 100)}%`}>
      <path d={`M9 56 A${R} ${R} 0 0 1 101 56`} fill="none" stroke="rgba(236,228,214,0.08)" strokeWidth="8" strokeLinecap="round" />
      <motion.path d={`M9 56 A${R} ${R} 0 0 1 101 56`} fill="none" stroke={tone} strokeWidth="8" strokeLinecap="round" strokeDasharray={len}
        initial={{ strokeDashoffset: len }} animate={{ strokeDashoffset: len * (1 - a) }} transition={{ duration: 1.2, ease: [0.2, 0.7, 0.2, 1] }} />
      <line x1="55" y1="56" x2={55 + Math.cos(Math.PI * (1 - 1 / 1.4)) * -38} y2={56 - Math.sin(Math.PI * (1 / 1.4)) * 38} stroke="#ece4d6" strokeOpacity="0.3" strokeDasharray="2 2" />
      <text x="55" y="52" textAnchor="middle" fontSize="15" fontWeight="700" fill="#ece4d6" className="font-mono">{Math.round(v * 100)}%</text>
    </svg>
  )
}

export default function Weather() {
  const d = useApi<any>(['weather'], '/api/atlas/weather')
  const [open, setOpen] = useState<number | null>(null)
  const regs: any[] = d.data?.regions ?? []
  const worst = [...regs].sort((a, b) => a.coverage - b.coverage)[0]
  return (
    <Page kicker="This quarter, as a forecast" title="Deal weather" actions={<DataBadge kind="synthetic" />}>
      {!d.data ? <Loading rows={8} /> : (
        <>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="feature mb-5 flex flex-wrap items-center gap-4 rounded-[18px] p-5">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-polaris">Today’s outlook</span>
            <p className="text-lg">{regs.length === 1 && worst
              ? <>Your region, the <b>{worst.region}</b>, is {SKY[worst.sky].label.toLowerCase()}: {worst.slipping} deals worth {inr(worst.slip_value)} need attention.</>
              : <>{regs.filter((r) => r.sky === 'sunny' || r.sky === 'partly').length} of {regs.length} regions fair.
              {worst && <> Worst in the <b>{worst.region}</b>: {SKY[worst.sky].label.toLowerCase()}, {worst.slipping} deals worth {inr(worst.slip_value)} slipping.</>}</>}</p>
          </motion.div>
          <div className={`grid gap-4 ${regs.length >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : regs.length === 3 ? 'md:grid-cols-3' : regs.length === 2 ? 'md:grid-cols-2' : ''}`}>
            {regs.map((r, i) => {
              const k = SKY[r.sky]
              return (
                <motion.div key={r.region} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
                  className="pane @container relative overflow-hidden p-5" style={{ background: `radial-gradient(120% 80% at 50% 0%, ${k.tone}1f, transparent 60%), linear-gradient(180deg,#151a38,#0e1128)` }}>
                  <div className="grid gap-6 @3xl:grid-cols-[minmax(260px,1fr)_minmax(0,1.6fr)] @3xl:items-start">
                  <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-dust">{r.region}</p>
                      <p className="mt-1 whitespace-nowrap text-lg font-semibold" style={{ color: k.tone }}>{k.label}</p>
                    </div>
                    <Gauge v={r.coverage} tone={k.tone} />
                  </div>
                  <div className="-mx-2 flex justify-center"><Glyph sky={r.sky} wind={r.wind} /></div>
                  <p className="text-xs text-dust">{k.line}</p>
                  <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-star/[0.06] pt-3 text-center">
                    <div><dt className="text-[10px] uppercase tracking-wider text-dust">Forecast</dt><dd className="num mt-0.5 text-sm">{inr(r.forecast + r.won)}</dd></div>
                    <div><dt className="text-[10px] uppercase tracking-wider text-dust">Rain</dt><dd className="num mt-0.5 text-sm">{pct(r.rain, 0)}</dd></div>
                    <div><dt className="text-[10px] uppercase tracking-wider text-dust" title="Competitor quotes heard in the last 60 days">Wind</dt><dd className="num mt-0.5 whitespace-nowrap text-sm">{r.wind}</dd></div>
                  </dl>
                  </div>
                  {r.storms.length > 0 && (
                    <div className="mt-3 space-y-1 @3xl:mt-0 @3xl:rounded-2xl @3xl:border @3xl:border-star/[0.06] @3xl:bg-star/[0.02] @3xl:p-4">
                      <p className="label">Deals in the storm</p>
                      {r.storms.map((s: any) => (
                        <button key={s.id} onClick={() => setOpen(s.id)} className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-star/[0.05] @3xl:py-2.5 @3xl:text-sm">
                          <span className="min-w-0 truncate">{s.account}<span className="block truncate text-[10.5px] text-dust">{s.why}</span></span>
                          <span className="num shrink-0 text-polaris">{inr(s.value)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  </div>
                </motion.div>
              )
            })}
          </div>
          <Card className="mt-4" title="How the forecast is made">
            <Reasoning how="Coverage = (open pipeline × win probability + deals won in the last 90 days) ÷ half of the region's last-90-day revenue, roughly what new business must replace each quarter. Rain = share of open deals past their due date or escalated twice or more. Wind = competitor quotes heard in conversations in the last 60 days. Sunny at 110%+ coverage and under 20% rain; storm under 60% coverage."
              why="A head reads four pictures in two seconds instead of a pipeline table, and clicks straight into the deals causing the storm." />
          </Card>
        </>
      )}
      <OpportunityDrawer id={open} onClose={() => setOpen(null)} />
    </Page>
  )
}
