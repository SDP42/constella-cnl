import type { SeatKey } from '../relay/engine'
import NARRATION from './narration.json'
import TIMINGS from './timings.json'

/**
 * The pitch: three problems Creative Newtech has today, each solved live in the prototype, then the proof and a
 * before/after. One beat = one voice-over clip. A beat either plays a full-screen scene (problem, solved, finale) or
 * sits in a real seat on a real screen, where cues fire on the exact word the narrator says.
 *
 * Cue `at` is a word or phrase from the line (first match after the previous cue) or seconds into the clip.
 * Spot / click targets are `data-pitch` anchors on the screens.
 */

export type LineId = keyof typeof NARRATION
export type Act =
  | { spot: string; label?: string }
  | { click: string; text?: string }
  | { emit: string }
  | { clear: true }
export type Cue = { at: string | number; do: Act }
export type Overlay = 'intro' | 'problem1' | 'problem2' | 'problem3' | 'solved1' | 'solved2' | 'solved3' | 'compare' | 'impact'
export type SceneKey = 'intro' | 's1' | 's2' | 's3' | 'proof'
export type Beat = {
  id: LineId
  scene: SceneKey
  overlay?: Overlay
  seat?: SeatKey
  route?: string
  screen?: string // label for the seat chip
  ready?: string // data-pitch anchor that must be on screen before the line starts
  cues?: Cue[]
}

export const SCENES: { key: SceneKey; n: string; title: string; accent: string; ps: string }[] = [
  { key: 'intro', n: '00', title: 'Three problems,', accent: 'solved live', ps: 'Creative Newtech · PS1' },
  { key: 's1', n: '01', title: 'The partner nobody sees', accent: 'whole', ps: 'PS1 · Model the data' },
  { key: 's2', n: '02', title: 'The solution hiding in', accent: 'plain sight', ps: 'PS1 · Detect the opportunity' },
  { key: 's3', n: '03', title: 'The lead nobody', accent: 'owns', ps: 'PS1 · Capture, route, scale' },
  { key: 'proof', n: '04', title: 'Proof, before and', accent: 'after', ps: 'PS1 · Prove it works' },
]

const TECHNOVA = '/app/accounts/1'

export const BEATS: Beat[] = [
  { id: 'intro', scene: 'intro', overlay: 'intro', cues: [
    { at: 'five thousand', do: { emit: 'stats' } },
    { at: 'Yet', do: { emit: 'divs' } },
    { at: 'This is Constella', do: { emit: 'brand' } },
    { at: 'three problems', do: { emit: 'chapters' } },
  ] },

  // ── 01 · the partner nobody sees whole ────────────────────────────────────────────────
  { id: 'p1', scene: 's1', overlay: 'problem1', cues: [
    { at: 'Every division', do: { emit: 'ledgers' } },
    { at: 'three to five', do: { emit: 'dupes' } },
    { at: 'So nobody', do: { emit: 'blind' } },
  ] },
  { id: 's1a', scene: 's1', seat: 'neha', route: '/app/data', screen: 'Data unifier', ready: 'unify-flow', cues: [
    { at: 0, do: { spot: 'unify-stats', label: 'Five division systems' } },
    { at: 'collapse', do: { spot: 'unify-flow', label: '1,698 raw records → 600 golden partners' } },
  ] },
  { id: 's1b', scene: 's1', seat: 'neha', route: '/app/data', screen: 'Data unifier', ready: 'unify-flow', cues: [
    { at: 'GSTIN', do: { spot: 'unify-rules', label: 'GSTIN → PAN → fuzzy name in city' } },
    { at: 'Precision', do: { spot: 'unify-precision', label: 'Match precision, measured' } },
    { at: 'unsure', do: { spot: 'unify-queue', label: 'A human confirms unsure matches' } },
  ] },
  { id: 's1c', scene: 's1', seat: 'neha', route: '/app/data', screen: 'Data unifier', ready: 'unify-cluster', cues: [
    { at: 0, do: { spot: 'unify-cluster', label: 'One partner, seven names' } },
  ] },
  { id: 's1d', scene: 's1', seat: 'priya', route: TECHNOVA, screen: 'Account twin · TechNova Systems', ready: 'twin-stack', cues: [
    { at: 'account twin', do: { spot: 'twin-stack', label: 'One disc per division' } },
  ] },
  { id: 's1e', scene: 's1', seat: 'priya', route: TECHNOVA, screen: 'Account twin · TechNova Systems', ready: 'twin-wallet', cues: [
    { at: 0, do: { spot: 'twin-wallet', label: 'Share of the partner’s tech wallet' } },
    { at: 'More than', do: { spot: 'twin-leak', label: 'Spend leaking to other distributors' } },
  ] },
  { id: 's1f', scene: 's1', seat: 'priya', route: TECHNOVA, screen: 'Account twin · TechNova Systems', ready: 'twin-whitespace', cues: [
    { at: 'The model', do: { spot: 'twin-whitespace', label: 'Calibrated next-best products · peer adoption' } },
  ] },
  { id: 'done1', scene: 's1', overlay: 'solved1' },

  // ── 02 · the solution hiding in plain sight ───────────────────────────────────────────
  { id: 'p2', scene: 's2', overlay: 'problem2', cues: [
    { at: 'One team', do: { emit: 'slips' } },
    { at: 'Nobody notices', do: { emit: 'plan' } },
    { at: 'missing third', do: { emit: 'value' } },
  ] },
  { id: 's2a', scene: 's2', seat: 'priya', route: TECHNOVA, screen: 'Account twin · TechNova Systems', ready: 'twin-coverage', cues: [
    { at: 0, do: { spot: 'twin-coverage', label: 'Solution coverage per blueprint' } },
  ] },
  { id: 's2b', scene: 's2', seat: 'meera', route: '/app/site/1', screen: 'Site twin · Smart Classroom', ready: 'site-canvas', cues: [
    { at: 'site twin', do: { spot: 'site-canvas', label: 'Owned = solid · missing = glowing' } },
    { at: 'The gap', do: { spot: 'site-ring', label: 'Completion and the gap, in rupees' } },
  ] },
  { id: 's2c', scene: 's2', seat: 'meera', route: '/app/site/1', screen: 'Site twin · Smart Classroom', ready: 'site-bom', cues: [
    { at: 0, do: { spot: 'site-bom', label: 'Every missing line, priced' } },
    { at: 'maintenance', do: { spot: 'site-annuity', label: 'Recurring layer: annuity' } },
  ] },
  { id: 's2d', scene: 's2', seat: 'meera', route: '/app/solutions', screen: 'Solution composer', ready: 'compose-btn', cues: [
    { at: 'one click', do: { click: 'compose-btn' } },
    { at: 'bill of materials', do: { spot: 'bom', label: 'One bill of materials, one PO' } },
    { at: 'prices', do: { spot: 'bom-totals', label: 'Gross profit · annuity · 3-year value' } },
    { at: 'confirms', do: { spot: 'bom-credit', label: 'Checked against credit headroom' } },
  ] },
  { id: 's2e', scene: 's2', seat: 'meera', route: '/app/solutions', screen: 'Solution composer', ready: 'stocksense', cues: [
    { at: 0, do: { spot: 'stocksense', label: 'StockSense: can this BOM ship?' } },
  ] },
  { id: 's2f', scene: 's2', seat: 'meera', route: '/app/model', screen: 'Model lab', ready: 'model-gp', cues: [
    { at: 'We back-tested', do: { spot: 'model-gp', label: 'Time-split back-test · gross profit captured' } },
  ] },
  { id: 'done2', scene: 's2', overlay: 'solved2' },

  // ── 03 · the lead nobody owns ─────────────────────────────────────────────────────────
  { id: 'p3', scene: 's3', overlay: 'problem3', cues: [
    { at: 'belongs', do: { emit: 'bounce' } },
    { at: 'Leads go stale', do: { emit: 'stale' } },
    { at: 'cannot hire', do: { emit: 'hire' } },
  ] },
  { id: 's3a', scene: 's3', seat: 'priya', route: '/app/inbox', screen: 'Mission inbox', ready: 'inbox-brief', cues: [
    { at: 0, do: { spot: 'inbox-brief', label: 'The 9 a.m. brief' } },
    { at: 'ten actions', do: { spot: 'inbox-today', label: 'Ranked by cost of delay' } },
  ] },
  { id: 's3b', scene: 's3', seat: 'priya', route: TECHNOVA, screen: 'Account twin · opportunity dossier', ready: 'twin-opps', cues: [
    { at: 0, do: { click: 'twin-opps', text: 'Smart Classroom solution' } },
    { at: 'brands division', do: { spot: 'drawer-owner', label: 'One lead · assists with split credit' } },
  ] },
  { id: 's3c', scene: 's3', seat: 'priya', route: TECHNOVA, screen: 'Account twin · opportunity dossier', ready: 'drawer-delay', cues: [
    { at: 0, do: { spot: 'drawer-delay', label: 'Cost of delay, per day' } },
    { at: 'escalation ladder', do: { spot: 'drawer-ladder', label: 'SLA ladder L1 → L4' } },
  ] },
  { id: 's3d', scene: 's3', seat: 'rakesh', route: '/app/command', screen: 'Command centre', ready: 'cmd-kpis', cues: [
    { at: 'one command centre', do: { spot: 'cmd-kpis', label: 'One national pipeline' } },
    { at: 'the funnel', do: { spot: 'cmd-funnel', label: 'Signal → revenue funnel' } },
  ] },
  { id: 's3e', scene: 's3', seat: 'rakesh', route: '/app/command', screen: 'Command centre', ready: 'cmd-capacity', cues: [
    { at: 0, do: { spot: 'cmd-capacity', label: 'Load-aware routing' } },
    { at: 'Playbooks', do: { spot: 'cmd-ladder', label: 'Escalations handled by rules' } },
    { at: 'two thirds', do: { spot: 'cmd-auto', label: 'Automation dividend' } },
  ] },
  { id: 'done3', scene: 's3', overlay: 'solved3' },

  // ── 04 · proof, before and after ──────────────────────────────────────────────────────
  { id: 'f1', scene: 'proof', seat: 'rakesh', route: '/app/pilot', screen: 'Pilot lab', ready: 'pilot-chart', cues: [
    { at: 0, do: { spot: 'pilot-chart', label: 'Treatment vs randomised control' } },
    { at: 'By month six', do: { spot: 'pilot-kpis', label: 'Uplift with 90% intervals' } },
    { at: 'the rule', do: { spot: 'pilot-verdict', label: 'Written before day one' } },
  ] },
  { id: 'f2', scene: 'proof', overlay: 'compare', cues: [
    { at: 'five separate ledgers', do: { emit: 'b1' } },
    { at: 'box-by-box', do: { emit: 'b2' } },
    { at: 'leads without', do: { emit: 'b3' } },
    { at: 'no proof', do: { emit: 'b4' } },
    { at: 'one golden', do: { emit: 'a1' } },
    { at: 'solutions and annuity', do: { emit: 'a2' } },
    { at: 'one accountable', do: { emit: 'a3' } },
    { at: 'a control group', do: { emit: 'a4' } },
  ] },
  { id: 'f3', scene: 'proof', overlay: 'impact', cues: [
    { at: 'cross-sell', do: { emit: 'k1' } },
    { at: 'solution attach', do: { emit: 'k2' } },
    { at: 'recurring revenue', do: { emit: 'k3' } },
    { at: 'breaks even', do: { emit: 'be' } },
    { at: 'Constella.', do: { emit: 'tag' } },
  ] },
]

type Token = { w: string; t: number }
export const LINES = TIMINGS as Record<string, { dur: number; tokens: Token[] }>
export const TEXT = NARRATION as Record<string, string>

const norm = (s: string) => s.toLowerCase().replace(/[^0-9a-z]/g, '')

/** Resolve each cue to seconds: the first occurrence of its phrase after the previous cue. */
export function cueTimes(b: Beat): { t: number; do: Act }[] {
  const toks = LINES[b.id]?.tokens ?? []
  let from = 0
  return (b.cues ?? []).map((c) => {
    if (typeof c.at === 'number') return { t: c.at, do: c.do }
    const want = c.at.split(/\s+/).map(norm).filter(Boolean)
    for (let i = from; i < toks.length; i++) {
      if (want.every((w, k) => norm(toks[i + k]?.w ?? '') === w)) {
        from = i + 1
        return { t: toks[i].t, do: c.do }
      }
    }
    if (import.meta.env.DEV) console.warn(`[pitch] cue “${c.at}” not found in line ${b.id}`)
    return { t: 0, do: c.do }
  })
}

export const beatDur = (b: Beat) => LINES[b.id]?.dur ?? 10
export const TOTAL = BEATS.reduce((s, b) => s + beatDur(b), 0)
