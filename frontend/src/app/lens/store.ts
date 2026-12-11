import { create } from 'zustand'
import type { Role } from '@/lib/auth'

/**
 * The before/after lens. Only screens that replace something CNL already has get a "without Constella" view:
 * a list, a ledger, an MIS or a price list that exists today. Screens with no equivalent today have no lens.
 */
export type LensMode = 'with' | 'without'
export type LensKey = 'inbox' | 'accounts' | 'account' | 'command' | 'data' | 'solutions' | 'partner'

export const useLens = create<{ mode: LensMode; reveal: number; revealAt: number; set: (m: LensMode) => void }>()((set, get) => ({
  mode: 'with',
  reveal: 0,
  revealAt: 0,
  // `reveal` counts switches to "with": the shell plays the switch-on transition each time it changes
  set: (m) => { if (m !== get().mode) set(m === 'with' ? { mode: m, reveal: get().reveal + 1, revealAt: Date.now() } : { mode: m }) },
}))

/** Placeholder for 'the partner with the most ERP records this seat can see', resolved by /api/legacy/showcase. */
export const SHOWCASE = '/app/accounts/:showcase'

export type Lens = { key: LensKey; api: string; today: string; screen: string }

const LENSES: { re: RegExp; key: LensKey; roles: Role[]; today: string; screen: string; api: (m: RegExpMatchArray) => string }[] = [
  { re: /^\/app\/inbox\/?$/, key: 'inbox', roles: ['rep', 'head', 'architect'], today: 'ERP customer list', screen: 'Mission inbox', api: () => '/api/legacy/inbox' },
  { re: /^\/app\/accounts\/?$/, key: 'accounts', roles: ['rep', 'head', 'architect', 'steward'], today: 'Customer master', screen: 'Account twins', api: () => '/api/legacy/accounts' },
  { re: /^\/app\/accounts\/(\d+)\/?$/, key: 'account', roles: ['rep', 'head', 'architect', 'steward'], today: 'Division ledgers', screen: 'Account twin', api: (m) => `/api/legacy/accounts/${m[1]}` },
  { re: /^\/app\/command\/?$/, key: 'command', roles: ['head'], today: 'Monthly sales MIS', screen: 'Command center', api: () => '/api/legacy/command' },
  { re: /^\/app\/data\/?$/, key: 'data', roles: ['steward', 'head'], today: 'Raw ERP records', screen: 'Data unifier', api: () => '/api/legacy/data' },
  { re: /^\/app\/solutions\/?$/, key: 'solutions', roles: ['architect', 'head', 'rep'], today: 'Division price lists', screen: 'Solutions', api: () => '/api/legacy/solutions' },
  { re: /^\/app\/partner\/?$/, key: 'partner', roles: ['partner'], today: 'Email, calls and PDFs', screen: 'Partner workspace', api: () => '/api/legacy/partner' },
]

export function lensFor(path: string, role: Role): Lens | null {
  for (const l of LENSES) {
    const m = path.match(l.re)
    if (m && l.roles.includes(role)) return { key: l.key, api: l.api(m), today: l.today, screen: l.screen }
  }
  return null
}

/** Which screens have a before/after, per role: used by the persona guide. */
export const LENS_SCREENS: { key: LensKey; to: string; roles: Role[]; today: string; screen: string }[] = LENSES.map((l) => ({
  key: l.key, to: l.key === 'account' ? SHOWCASE : `/app/${l.key === 'accounts' ? 'accounts' : l.key}`, roles: l.roles, today: l.today, screen: l.screen,
}))
