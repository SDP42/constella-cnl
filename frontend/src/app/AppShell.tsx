import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity, Clapperboard, Handshake, Shell, Skull, Sun, BarChart3, Boxes, FastForward, Menu, Telescope, Waypoints, Users, Cable, Waves, CloudSun, Building2, Clock, Command as CmdIcon, Database, FlaskConical, Gauge, Inbox, LogOut,
  BadgePercent, Bell, BrainCircuit, Route, Target, Wallet, Fingerprint, Gavel, Globe2, Keyboard, Landmark, LifeBuoy, Network, PackageSearch, Radar, Repeat, ScanSearch, Search, ShieldCheck, Swords, TrendingDown, Orbit, Sparkles, Tags, Trophy, Truck, Workflow,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { usePitch } from './pitch/store'
import { lensFor, useLens } from './lens/store'
import { LegacyView, LensReveal, LensToggle } from './lens/Legacy'
import { toast } from 'sonner'
import { Mark } from '@/components/Glyph'
import { EASE, SPRING } from './motion'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { api } from '@/lib/api'
import { homeFor, useAuth, type Role } from '@/lib/auth'
import { MorningBrief } from './MorningBrief'
const Briefing = lazy(() => import('./Briefing'))
import { useStickyColumns } from './stickyColumns'
import { Copilot } from './Copilot'
import { SEAT_ORDER, SEATS } from './relay/engine'
import { useSwitchSeat } from './relay/seatSwitch'

const ROLE_TONE: Record<Role, string> = { rep: '#7c9bff', head: '#f6c66b', architect: '#c39bff', steward: '#5fddb8', partner: '#ff8a65' }

type NavItem = { to: string; label: string; icon: ReactNode; roles: Role[] }
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'Work', items: [
    { to: '/app/personas', label: 'Seats & before/after', icon: <Users className="size-4" />, roles: ['rep', 'head', 'architect', 'steward'] },
    { to: '/app/inbox', label: 'Mission inbox', icon: <Inbox className="size-4" />, roles: ['rep', 'head', 'architect'] },
    { to: '/app/command', label: 'Command center', icon: <Gauge className="size-4" />, roles: ['head'] },
    { to: '/app/impact', label: 'Impact twin', icon: <Orbit className="size-4" />, roles: ['head', 'rep', 'steward'] },
    { to: '/app/accounts', label: 'Account twins', icon: <Building2 className="size-4" />, roles: ['rep', 'head', 'architect', 'steward'] },
    { to: '/app/channel', label: 'ChannelGuard', icon: <Swords className="size-4" />, roles: ['head', 'rep', 'architect', 'steward'] },
    { to: '/app/beat', label: 'Beat plan', icon: <Route className="size-4" />, roles: ['rep', 'head'] },
    { to: '/app/solutions', label: 'Solutions', icon: <Boxes className="size-4" />, roles: ['architect', 'head', 'rep'] },
    { to: '/app/partner', label: 'My proposals', icon: <Sparkles className="size-4" />, roles: ['partner'] },
  ] },
  { group: 'Atlas', items: [
    { to: '/app/relay', label: 'Relay', icon: <Waypoints className="size-4" />, roles: ['rep', 'head', 'architect', 'steward'] },
    { to: '/app/truth', label: 'Ground truth', icon: <ScanSearch className="size-4" />, roles: ['head', 'architect', 'steward', 'rep'] },
    { to: '/app/connect', label: 'Connect', icon: <Cable className="size-4" />, roles: ['head', 'architect', 'steward'] },
    { to: '/app/river', label: 'Revenue river', icon: <Waves className="size-4" />, roles: ['head', 'architect', 'steward', 'rep'] },
    { to: '/app/weather', label: 'Deal weather', icon: <CloudSun className="size-4" />, roles: ['head', 'rep', 'architect', 'steward'] },
    { to: '/app/fading', label: 'Fading stars', icon: <TrendingDown className="size-4" />, roles: ['head', 'rep', 'steward'] },
    { to: '/app/radar', label: 'Competitor radar', icon: <Radar className="size-4" />, roles: ['head', 'rep', 'architect'] },
    { to: '/app/whatif', label: 'What-if dial', icon: <Activity className="size-4" />, roles: ['head', 'steward', 'architect'] },
    { to: '/app/sky', label: 'Partner sky', icon: <Telescope className="size-4" />, roles: ['rep', 'head', 'architect', 'steward'] },
  ] },
  { group: 'Arena', items: [
    { to: '/app/negotiate', label: 'Negotiation simulator', icon: <Handshake className="size-4" />, roles: ['head', 'rep', 'architect', 'steward'] },
    { to: '/app/butterfly', label: 'Butterfly effect', icon: <Shell className="size-4" />, roles: ['head', 'rep', 'steward'] },
    { to: '/app/autopsy', label: 'Deal autopsy', icon: <Skull className="size-4" />, roles: ['head', 'rep', 'steward', 'architect'] },
  ] },
  { group: 'Money', items: [
    { to: '/app/dealdesk', label: 'Deal desk', icon: <Gavel className="size-4" />, roles: ['rep', 'head', 'architect'] },
    { to: '/app/margin', label: 'MarginLeak', icon: <TrendingDown className="size-4" />, roles: ['head', 'rep', 'steward'] },
    { to: '/app/rebates', label: 'RebateIQ', icon: <BadgePercent className="size-4" />, roles: ['head', 'rep', 'steward'] },
    { to: '/app/credit', label: 'Credit & cash', icon: <Landmark className="size-4" />, roles: ['rep', 'head', 'steward'] },
    { to: '/app/collections', label: 'Collections', icon: <Wallet className="size-4" />, roles: ['head', 'steward', 'rep'] },
    { to: '/app/service', label: 'ServicePulse', icon: <LifeBuoy className="size-4" />, roles: ['head', 'architect', 'rep', 'steward'] },
    { to: '/app/annuity', label: 'Annuity ledger', icon: <Repeat className="size-4" />, roles: ['head', 'architect', 'rep'] },
  ] },
  { group: 'Intelligence', items: [
    { to: '/app/scorecard', label: 'PS1 scorecard', icon: <Target className="size-4" />, roles: ['head', 'architect', 'steward', 'rep'] },
    { to: '/app/territory', label: 'Territory twin', icon: <Globe2 className="size-4" />, roles: ['head', 'architect', 'steward', 'rep'] },
    { to: '/app/growth', label: 'Growth lab', icon: <Radar className="size-4" />, roles: ['head', 'architect', 'steward', 'rep'] },
    { to: '/app/insights', label: 'BI & forecast', icon: <BarChart3 className="size-4" />, roles: ['head', 'architect', 'steward'] },
    { to: '/app/brands', label: 'Brand portal', icon: <Tags className="size-4" />, roles: ['head', 'architect', 'steward', 'rep'] },
    { to: '/app/graph', label: 'Product universe', icon: <Network className="size-4" />, roles: ['rep', 'head', 'architect', 'steward'] },
    { to: '/app/learning', label: 'Learning loop', icon: <BrainCircuit className="size-4" />, roles: ['head', 'architect', 'steward', 'rep'] },
    { to: '/app/model', label: 'Model lab', icon: <FlaskConical className="size-4" />, roles: ['rep', 'head', 'architect', 'steward'] },
    { to: '/app/pilot', label: 'Pilot lab', icon: <Activity className="size-4" />, roles: ['head'] },
  ] },
  { group: 'Operations', items: [
    { to: '/app/automation', label: 'Automation', icon: <Workflow className="size-4" />, roles: ['head', 'rep', 'architect', 'steward'] },
    { to: '/app/stock', label: 'StockSense', icon: <PackageSearch className="size-4" />, roles: ['head', 'architect', 'rep', 'steward'] },
    { to: '/app/ops', label: 'Operations hub', icon: <Truck className="size-4" />, roles: ['head', 'architect', 'rep', 'steward'] },
    { to: '/app/team', label: 'Team hub', icon: <Trophy className="size-4" />, roles: ['head', 'rep'] },
    { to: '/app/trust', label: 'Data trust', icon: <Fingerprint className="size-4" />, roles: ['head', 'steward', 'architect'] },
    { to: '/app/data', label: 'Data unifier', icon: <Database className="size-4" />, roles: ['steward', 'head'] },
    { to: '/app/security', label: 'Security & audit', icon: <ShieldCheck className="size-4" />, roles: ['head'] },
  ] },
]

export function AppShell() {
  const user = useAuth((s) => s.user)!
  const loc = useLocation()
  useStickyColumns(loc.pathname)
  const logout = useAuth((s) => s.logout)
  const nav = useNavigate()
  const qc = useQueryClient()
  const [cmd, setCmd] = useState(false)
  const [copilot, setCopilot] = useState(false)
  const [bell, setBell] = useState(false)
  const [keys, setKeys] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [seats, setSeats] = useState(false)
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const [briefing, setBriefing] = useState(false)
  useEffect(() => { const o = () => setBriefing(true); window.addEventListener('constella:briefing', o); return () => window.removeEventListener('constella:briefing', o) }, [])
  const switchSeat = useSwitchSeat()
  const waiting = useQuery({ queryKey: ['waiting', user.role], queryFn: () => api<any[]>('/api/dealdesk/requests'), enabled: user.role === 'head', refetchInterval: 15_000 })
  const pending = (waiting.data ?? []).filter((r: any) => r.status === 'pending').length
  const inbox = useQuery({ queryKey: ['bell'], queryFn: () => api('/api/automation/outbox?limit=30'), refetchInterval: 20_000 })
  const mine = (inbox.data ?? []).filter((o: any) => o.channel === 'in_app' || o.to === user.name).slice(0, 12)
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => api('/api/meta'), refetchInterval: 15_000 })
  const accounts = useQuery({ queryKey: ['acc-search'], queryFn: () => api('/api/accounts?limit=600&sort=name'), enabled: cmd && user.role !== 'partner' })

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmd((v) => !v) }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); setCopilot((v) => !v) }
      const typing = (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]')
      if (!typing && e.key === '?') setKeys((v) => !v)
      if (!typing && e.key.toLowerCase() === 'g') (window as any).__g = Date.now()
      if (!typing && (window as any).__g && Date.now() - (window as any).__g < 800) {
        const map: Record<string, string> = { i: '/app/inbox', c: '/app/command', a: '/app/accounts', l: '/app/growth', d: '/app/dealdesk', t: '/app/team' }
        if (map[e.key.toLowerCase()]) { nav(map[e.key.toLowerCase()]); (window as any).__g = 0 }
      }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])

  const advance = async (hours: number) => {
    const r = await api('/api/clock/advance', { method: 'POST', json: { hours } })
    toast.success(`Clock +${hours}h — ${r.escalations.length} SLA escalations processed`)
    qc.invalidateQueries()
  }
  const items = NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.includes(user.role)) })).filter((g) => g.items.length)
  const now = meta.data?.now ? new Date(meta.data.now) : null

  const flat = items.flatMap((g) => g.items)
  const here = flat.find((i) => loc.pathname.startsWith(i.to))
  const tone = ROLE_TONE[user.role]
  const initials = user.name.split(' ').map((w) => w[0]).join('')
  const outlet = useOutlet()
  const reduce = useReducedMotion()
  const lens = lensFor(loc.pathname, user.role)
  const { mode: lensMode, reveal, revealAt } = useLens()
  const without = !!lens && lensMode === 'without'
  const [revealing, setRevealing] = useState(false)
  useEffect(() => { if (reveal) setRevealing(true) }, [reveal])
  // after a switch-on, hold the page's entrance until the transition has swept past
  const bloom = Math.max(0, revealAt + 1750 - Date.now()) / 1000
  useEffect(() => { setDrawer(false); setBell(false); setSeats(false) }, [loc.pathname])

  const GROUP_ICON: Record<string, ReactNode> = { Work: <Inbox className="size-4" />, Arena: <Swords className="size-4" />, Atlas: <Telescope className="size-4" />, Money: <Wallet className="size-4" />, Intelligence: <BrainCircuit className="size-4" />, Operations: <Workflow className="size-4" /> }
  const activeGroup = items.find((g) => g.items.some((i) => loc.pathname.startsWith(i.to)))?.group ?? items[0]?.group
  useEffect(() => { setOpenGroup(activeGroup ?? null) }, [activeGroup])
  const navList = (idPrefix: string) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-3 [scrollbar-width:thin]" aria-label="Workspace" data-lenis-prevent>
      {items.map((g) => {
        const isOpen = openGroup === g.group
        const hasActive = g.group === activeGroup
        return (
          <div key={g.group}>
            <button type="button" onClick={() => setOpenGroup(isOpen ? null : g.group)} aria-expanded={isOpen}
              className={`flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left text-[13.5px] font-semibold transition-colors ${isOpen ? 'bg-star/[0.04] text-star' : 'text-dust hover:bg-star/[0.04] hover:text-star'}`}>
              <span className={`grid size-7 shrink-0 place-items-center rounded-lg border ${hasActive ? 'border-polaris/40 bg-polaris/10 text-polaris' : 'border-star/10 bg-star/[0.03]'}`}>{GROUP_ICON[g.group]}</span>
              <span className="flex-1">{g.group}</span>
              <span className="num rounded-full bg-star/[0.06] px-1.5 text-[10.5px] font-medium text-dust">{g.items.length}</span>
              <motion.svg viewBox="0 0 24 24" className="size-3.5 text-dust" animate={{ rotate: isOpen ? 90 : 0 }} transition={{ duration: 0.2 }} fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 6 6 6-6 6" /></motion.svg>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: EASE }} className="overflow-hidden">
                  {/* one indented column under a guide line, so each feature sits clearly inside its group */}
                  <div className="relative ml-[26px] mt-1 space-y-0.5 border-l border-star/10 pb-2 pl-3">
                    {g.items.map((i) => (
                      <NavLink key={i.to} to={i.to}
                        className={({ isActive }) => `group relative flex items-center gap-2.5 rounded-[10px] px-2.5 py-[7px] text-[13px] font-medium transition-colors ${isActive ? 'text-star' : 'text-dust hover:bg-star/[0.04] hover:text-star'}`}>
                        {({ isActive }) => (<>
                          {isActive && <motion.span layoutId={`${idPrefix}-pill`} transition={SPRING} className="absolute inset-0 rounded-[10px] border border-polaris/25 bg-gradient-to-r from-polaris/[0.14] to-polaris/[0.02]"><span className="absolute -left-[16.5px] top-1/2 size-1.5 -translate-y-1/2 rotate-45 bg-polaris shadow-[0_0_10px_#f6c66b]" /></motion.span>}
                          <span className={`relative shrink-0 transition-transform duration-300 group-hover:scale-110 [&_svg]:size-4 ${isActive ? 'text-polaris' : ''}`}>{i.icon}</span>
                          <span className="relative truncate">{i.label}</span>
                        </>)}
                      </NavLink>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </nav>
  )

  const sidebar = (idPrefix: string) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-3 pb-2.5 pt-3.5">
        <button onClick={() => nav('/')} aria-label="Constella home" className="shrink-0"><Mark size={24} /></button>
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-[12px] border border-star/[0.07] bg-star/[0.03] p-1.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full font-display text-[11px] font-bold text-void" style={{ background: `radial-gradient(circle at 35% 30%, #fff8, ${tone} 55%)`, boxShadow: `0 0 14px -2px ${tone}88` }}>{initials}</span>
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-semibold leading-tight">{user.name}</div>
            <div className="truncate text-[10.5px] leading-tight text-ink-soft">{user.persona.title}</div>
          </div>
        </div>
      </div>
      {navList(idPrefix)}
      <button onClick={() => { logout(); nav('/') }} className="mx-2 mb-2 flex items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:bg-alert/10 hover:text-alert">
        <LogOut className="size-3.5" /> Sign out
      </button>
    </div>
  )

  return (
    <div className="flex min-h-dvh">
      {/* sidebar: a floating white rail */}
      <aside className="sticky top-0 hidden h-dvh w-[300px] shrink-0 p-3 pr-0 lg:block">
        <div className="h-full overflow-hidden rounded-[22px] border border-star/[0.07] bg-[#0a0c22]/90 shadow-[var(--shadow-dome)]">{sidebar('d')}</div>
      </aside>

      {/* mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button aria-label="Close menu" className="absolute inset-0 bg-void/70 backdrop-blur-[2px]" onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ duration: 0.35, ease: EASE }}
              className="absolute inset-y-2 left-2 w-[300px] rounded-[22px] border border-star/10 bg-[#0a0c22] shadow-2xl">
              {sidebar('m')}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-2 bg-sky/75 px-4 py-3 backdrop-blur-xl md:gap-3 md:px-8">
          <button onClick={() => setDrawer(true)} aria-label="Open menu" className="grid size-10 place-items-center btn-ghost rounded-full lg:hidden"><Menu className="size-4" /></button>
          <div className="hidden min-w-0 items-center gap-2 text-sm xl:flex">
            <span className="text-ink-soft">{user.persona.title.split('·')[0].trim()}</span>
            <span className="text-ink-soft/50">/</span>
            <AnimatePresence mode="wait">
              <motion.span key={here?.to ?? 'x'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="truncate font-semibold">{here?.label ?? 'Workspace'}</motion.span>
            </AnimatePresence>
          </div>
          <button onClick={() => setCmd(true)} className="flex min-w-0 flex-1 items-center gap-2 btn-ghost rounded-full px-4 py-2.5 text-sm text-dust md:max-w-md xl:ml-6">
            <Search className="size-4 shrink-0 text-polaris" /><span className="truncate">Search partners, jump to a screen…</span>
            <kbd className="ml-auto hidden items-center gap-0.5 rounded-md bg-star/[0.07] px-1.5 py-0.5 font-mono text-[10px] sm:flex"><CmdIcon className="size-3" />K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-2">
            {now && (
              <span className="hidden items-center gap-1.5 btn-ghost num rounded-full px-3 py-2 text-[11px] text-dust 2xl:flex" title="Demo clock (drives SLAs)">
                <span className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-good/60" /><span className="relative size-2 rounded-full bg-good" /></span>
                <Clock className="size-3.5" />{now.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
            )}
            {user.role === 'head' && (
              <button onClick={() => advance(24)} className="hidden items-center gap-1 btn-ghost rounded-full px-3 py-2 text-xs font-semibold hover:text-polaris sm:flex" title="Advance the demo clock 24h and run the SLA sweep">
                <FastForward className="size-3.5" />24h
              </button>
            )}
            {user.role !== 'partner' && (
              <button onClick={() => usePitch.getState().pick()} className="hidden items-center gap-1.5 btn-ghost rounded-full px-3 py-2 text-xs font-semibold hover:text-polaris lg:flex" title="Narrated walkthrough: three PS1 problems solved in the live prototype">
                <Clapperboard className="size-3.5" />Pitch
              </button>
            )}
            <div className="relative">
              <button onClick={() => setSeats((v) => !v)} aria-label="Switch seat" aria-expanded={seats} className="btn-ghost flex h-10 items-center gap-2 rounded-full pl-1.5 pr-3 text-xs font-medium">
                <span className="grid size-7 place-items-center rounded-full text-[10px] font-bold text-void" style={{ background: tone }}>{initials}</span>
                <span className="hidden md:inline">Switch seat</span><Users className="size-3.5 text-dust" />
                {pending > 0 && <span className="num rounded-full bg-polaris px-1.5 text-[10px] font-bold text-void" title="Requests waiting for your approval">{pending}</span>}
              </button>
              <AnimatePresence>
                {seats && (
                  <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2, ease: EASE }}
                    className="absolute right-0 top-12 z-40 w-[300px] origin-top-right rounded-[18px] border border-star/10 bg-[#121634] p-2 shadow-2xl">
                    <p className="px-3 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-dust">Sit in another seat</p>
                    {SEAT_ORDER.map((k, i) => {
                      const st = SEATS[k]
                      const me = st.name === user.name
                      return (
                        <motion.button key={k} disabled={me} onClick={() => switchSeat(k, loc.pathname.startsWith('/app/relay') ? '/app/relay' : undefined)}
                          initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-star/[0.05] disabled:opacity-100">
                          <span className="grid size-8 place-items-center rounded-full text-[10px] font-bold text-void" style={{ background: st.tone, boxShadow: me ? `0 0 14px ${st.tone}` : undefined }}>{st.name.split(' ').map((w) => w[0]).join('')}</span>
                          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{st.name}{me && <span className="ml-1.5 text-[10px] text-polaris">you</span>}</span><span className="block truncate text-[11px] text-dust">{st.title}</span></span>
                        </motion.button>
                      )
                    })}
                    {user.role !== 'partner' && <button onClick={() => nav('/app/relay')} className="mt-1 w-full rounded-xl border border-polaris/25 px-3 py-2 text-xs font-medium text-polaris hover:bg-polaris/10">Watch requests travel between seats →</button>}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            {user.role !== 'partner' && <button onClick={() => setBriefing(true)} aria-label="Morning briefing" title="Morning briefing" className="grid size-10 place-items-center btn-ghost rounded-full text-polaris hover:text-polaris"><Sun className="size-4" /></button>}
            <div className="relative">
              <button onClick={() => setBell((v) => !v)} aria-label="Notifications" aria-expanded={bell} className="relative grid size-10 place-items-center btn-ghost rounded-full hover:text-polaris">
                <Bell className="size-4" />{mine.length > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-[18px] place-items-center rounded-full bg-polaris text-[9px] font-bold text-void ring-2 ring-sky">{mine.length}</span>}
              </button>
              <AnimatePresence>
                {bell && (
                  <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.2, ease: EASE }}
                    className="absolute right-0 top-12 z-40 w-[min(340px,88vw)] origin-top-right rounded-[18px] border border-star/10 bg-[#121634] p-2 shadow-2xl">
                    <p className="px-3 py-2 font-display text-sm font-semibold">Notifications</p>
                    <ul className="max-h-96 overflow-y-auto" data-lenis-prevent>
                      {mine.length ? mine.map((o: any, i: number) => (
                        <motion.li key={o.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="rounded-xl px-3 py-2.5 text-xs hover:bg-star/[0.04]">
                          <div className="font-semibold">{o.subject}</div><div className="line-clamp-2 text-ink-soft">{o.body}</div>
                        </motion.li>
                      )) : <li className="px-3 py-4 text-xs text-ink-soft">You're all caught up.</li>}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button onClick={() => setKeys(true)} aria-label="Keyboard shortcuts" className="hidden size-10 place-items-center btn-ghost rounded-full hover:text-polaris md:grid"><Keyboard className="size-4" /></button>
            <button onClick={() => setCopilot(true)}
              className="group flex items-center gap-2 btn-polaris rounded-full px-4 py-2.5 text-sm">
              <Sparkles className="size-4 transition-transform duration-500 group-hover:rotate-180" /><span className="hidden sm:inline">Copilot</span> <kbd className="hidden rounded bg-void/15 px-1 font-mono text-[10px] md:inline">⌘J</kbd>
            </button>
          </div>
        </header>
        <main className="min-w-0 flex-1">
          {!without && user.role !== 'partner' && loc.pathname === homeFor(user.role) && <MorningBrief />}
          {without ? (
            <motion.div key={`legacy${loc.pathname}`} initial={reduce ? false : { opacity: 0, filter: 'grayscale(1) blur(8px)' }} animate={{ opacity: 1, filter: 'grayscale(0) blur(0px)' }} transition={{ duration: 0.6, ease: EASE }}>
              <LegacyView lens={lens!} />
            </motion.div>
          ) : (
            <motion.div key={`${loc.pathname}:${reveal}`} initial={reduce ? false : bloom ? { opacity: 0, scale: 0.985, filter: 'blur(14px) saturate(0)' } : { opacity: 0, y: 14, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px) saturate(1)' }} transition={{ duration: bloom ? 0.8 : 0.5, delay: bloom, ease: EASE }}>
              {outlet}
            </motion.div>
          )}
        </main>
        {lens && <LensToggle lens={lens} />}
        <AnimatePresence>{revealing && lens && <LensReveal key={reveal} lens={lens} onDone={() => setRevealing(false)} />}</AnimatePresence>
      </div>

      <CommandDialog open={cmd} onOpenChange={setCmd} title="Search" description="Jump to a screen or a partner">
        <CommandInput placeholder="Type a partner, city or screen…" />
        <CommandList>
          <CommandEmpty>No match.</CommandEmpty>
          <CommandGroup heading="Screens">
            {flat.map((i) => (
              <CommandItem key={i.to} onSelect={() => { setCmd(false); nav(i.to) }}>{i.icon}{i.label}</CommandItem>
            ))}
          </CommandGroup>
          {accounts.data && (
            <CommandGroup heading="Partners">
              {accounts.data.items.slice(0, 600).map((a: any) => (
                <CommandItem key={a.id} value={`${a.name} ${a.city}`} onSelect={() => { setCmd(false); nav(`/app/accounts/${a.id}`) }}>
                  <Building2 className="size-4" />{a.name}<span className="ml-auto text-xs text-ink-soft">{a.city}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
      <Copilot open={copilot} onOpenChange={setCopilot} />
      <Suspense fallback={null}><AnimatePresence>{briefing && <Briefing key="brief" onClose={() => setBriefing(false)} />}</AnimatePresence></Suspense>
      <AnimatePresence>
        {keys && (
          <motion.div className="fixed inset-0 z-50 grid place-items-center bg-void/70 backdrop-blur-sm" onClick={() => setKeys(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="pane w-[min(440px,92vw)] p-6" onClick={(e) => e.stopPropagation()} initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97 }} transition={SPRING}>
              <p className="font-display text-xl font-bold tracking-tight">Keyboard shortcuts</p>
              <ul className="mt-4 space-y-2 text-sm">
                {[['⌘ K', 'Search partners & screens'], ['⌘ J', 'Open the voice copilot'], ['g then i', 'Mission inbox'], ['g then c', 'Command center'], ['g then a', 'Account twins'], ['g then l', 'Growth lab'], ['g then d', 'Deal desk'], ['g then t', 'Team hub'], ['?', 'Toggle this panel']].map(([k, v]) => (
                  <li key={k} className="flex items-center justify-between rounded-xl px-2 py-1 hover:bg-star/[0.04]"><span>{v}</span><kbd className="rounded-lg bg-star/[0.07] px-2 py-0.5 font-mono text-xs">{k}</kbd></li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
