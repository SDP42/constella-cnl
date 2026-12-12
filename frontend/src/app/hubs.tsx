import {
  Activity, BadgePercent, BarChart3, BookOpenCheck, Boxes, Building2, Cable, CloudSun, Database, Fingerprint, FlaskConical, Gauge, Gavel, Globe2, Handshake,
  Inbox, Landmark, LifeBuoy, MonitorCog, Network, Orbit, PackageSearch, Presentation, Radar, Repeat, Route, ScanSearch, Shell, ShieldCheck, Skull, Sparkles, Swords,
  Box, Tags, Target, Telescope, TrendingDown, Trophy, Truck, Users, Wallet, Waves, Waypoints, Workflow, BrainCircuit, Layers, Compass, Sun,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { Role } from '@/lib/auth'

/**
 * The product, organised. Every screen still exists at its own address; screens that serve one job are grouped
 * into a workspace (hub) and shown as its tabs. Each screen states its use, the problem it solves, and what
 * CNL has for it today, so it can be presented in one line. `pitch` marks the screens worth showing to each seat.
 */

export type Feature = {
  to: string; label: string; icon: ReactNode; roles: Role[]
  use: string; solves: string; before: string | null
  pitch?: Role[]
}
export type Hub = { key: string; title: string; ps: string; blurb: string; icon: ReactNode; features: Feature[] }

const I = (C: typeof Inbox) => <C className="size-4" />
const ALL: Role[] = ['rep', 'head', 'architect', 'steward']

export const HUBS: Hub[] = [
  {
    key: 'pitch', title: 'Pitch & compare', ps: 'Show the difference', icon: I(Presentation),
    blurb: 'Who uses what, and how CNL works today next to how it works with Constella.',
    features: [
      { to: '/app/today', label: 'CNL desk today', icon: I(MonitorCog), roles: ALL, pitch: ALL,
        use: 'A working copy of the desk CNL uses today: ERP, Tally, Excel, Outlook, WhatsApp', solves: 'Shows, hands-on, why the job is slow, then runs the same task with Constella', before: 'This is the before' },
      { to: '/app/personas', label: 'Seats & before/after', icon: I(Users), roles: ALL, pitch: ALL,
        use: 'What each seat can do, its path through the product and its before/after', solves: 'Hundreds of capabilities, explained per person', before: null },
    ],
  },
  {
    key: 'day', title: 'My day', ps: 'Capture & route', icon: I(Sun),
    blurb: 'What to do next, in what order, and who it goes to.',
    features: [
      { to: '/app/inbox', label: 'Mission inbox', icon: I(Inbox), roles: ['rep', 'head', 'architect'], pitch: ['rep', 'head', 'architect'],
        use: 'Ten actions a day, ranked by what each delay would cost', solves: 'Reps no longer guess who to call; every lead has an owner and an SLA', before: 'ERP customer list, A to Z' },
      { to: '/app/beat', label: 'Beat plan', icon: I(Route), roles: ['rep', 'head'], pitch: ['rep'],
        use: 'Visit route ordered by readiness and distance', solves: 'Field time goes to partners who are ready to buy', before: 'Visits by habit and memory' },
      { to: '/app/relay', label: 'Relay', icon: I(Waypoints), roles: ALL, pitch: ['head'],
        use: 'One request passing across seats, with every hand-off visible', solves: 'Cross-division deals stop dying between desks', before: 'Email chains and phone calls' },
      { to: '/app/automation', label: 'Automation', icon: I(Workflow), roles: ALL,
        use: 'Rules that nudge, escalate and notify without a person', solves: 'Scale without adding headcount', before: null },
    ],
  },
  {
    key: 'partners', title: 'Partners', ps: 'Model the data', icon: I(Building2),
    blurb: 'Each partner as one record, and the whole base at a glance.',
    features: [
      { to: '/app/accounts', label: 'Account twins', icon: I(Building2), roles: ALL, pitch: ALL,
        use: 'One partner across every division: spend, wallet, whitespace, installed base', solves: "Divisions finally see what the partner buys from the others", before: 'One ledger per division' },
      { to: '/app/sky', label: 'Partner sky', icon: I(Telescope), roles: ALL,
        use: 'Every partner as a star, sized by value and lit by momentum', solves: 'Spot clusters and outliers in the whole base at once', before: null },
      { to: '/app/fading', label: 'Fading stars', icon: I(TrendingDown), roles: ['head', 'rep', 'steward'], pitch: ['rep', 'head'],
        use: 'Partners going quiet before they leave', solves: 'Churn caught while it can still be saved', before: 'Noticed when orders stop' },
      { to: '/app/radar', label: 'Competitor radar', icon: I(Radar), roles: ['head', 'rep', 'architect'],
        use: 'Which partners are also buying from competitors, and what', solves: 'Shows the share of wallet going elsewhere', before: null },
      { to: '/app/river', label: 'Revenue river', icon: I(Waves), roles: ALL,
        use: 'How money flows from divisions to segments to partners', solves: 'Where revenue concentrates and where it leaks', before: 'Division totals in the MIS' },
      { to: '/app/territory', label: 'Territory twin', icon: I(Globe2), roles: ALL,
        use: 'Partners and white space on a map, from open satellite and OSM data', solves: 'Which towns are under-covered', before: null },
    ],
  },
  {
    key: 'growth', title: 'Opportunities', ps: 'Detect the opportunity', icon: I(Compass),
    blurb: 'Where the next rupee is, and why the model thinks so.',
    features: [
      { to: '/app/growth', label: 'Growth lab', icon: I(Radar), roles: ALL, pitch: ['head', 'rep'],
        use: 'Wallet share gaps by partner, segment and category', solves: 'Cross-sell and upsell found from data, not instinct', before: null },
      { to: '/app/impact', label: 'Impact twin', icon: I(Orbit), roles: ['head', 'rep', 'steward'], pitch: ['head'],
        use: 'Everything the new capabilities found, on one map', solves: 'One view of the value Constella surfaces', before: null },
      { to: '/app/graph', label: 'Product universe', icon: I(Network), roles: ALL, pitch: ['architect'],
        use: 'Which products are bought together', solves: 'Bundles grounded in what partners actually buy', before: null },
      { to: '/app/brands', label: 'Brand portal', icon: I(Tags), roles: ALL,
        use: 'Sell-through and whitespace per brand for principals', solves: 'Brand reviews backed by partner-level data', before: 'Brand-wise Excel for reviews' },
    ],
  },
  {
    key: 'solutions', title: 'Solutions', ps: 'Beyond distribution', icon: I(Layers),
    blurb: 'From a box to a project: compose it, fulfil it, keep earning from it.',
    features: [
      { to: '/app/solutions', label: 'Solution composer', icon: I(Boxes), roles: ['architect', 'head', 'rep'], pitch: ['architect', 'rep'],
        use: 'A priced bill of materials across divisions, from templates', solves: 'Campus and retail projects in minutes, with margin shown', before: 'Division price lists stitched in Excel' },
      { to: '/app/site/1', label: 'Site twin (3D)', icon: I(Box), roles: ['architect', 'head', 'rep'], pitch: ['architect'],
        use: 'A solution laid out as a live 3D room: devices the partner owns, and the missing ones in gold', solves: 'The partner sees the gap in their own room, so the rest of the solution sells itself', before: 'A spec sheet and a site visit' },
      { to: '/app/stock', label: 'StockSense', icon: I(PackageSearch), roles: ['head', 'architect', 'rep', 'steward'], pitch: ['architect'],
        use: 'Stock and lead time per line, before quoting', solves: 'No promising what the branch cannot ship', before: 'Phone call to the branch' },
      { to: '/app/service', label: 'ServicePulse', icon: I(LifeBuoy), roles: ALL,
        use: 'Installed base, warranties and service due', solves: 'Service becomes revenue, not a cost', before: 'Service register in Excel' },
      { to: '/app/annuity', label: 'Annuity ledger', icon: I(Repeat), roles: ['head', 'architect', 'rep'], pitch: ['architect', 'head'],
        use: 'AMC and subscriptions attached to each sale', solves: 'Recurring revenue tracked and renewed', before: null },
      { to: '/app/ops', label: 'Operations hub', icon: I(Truck), roles: ALL,
        use: 'Supply, projects, tenders and co-marketing in one place', solves: 'Delivery of a solution is tracked end to end', before: 'Separate trackers per team' },
    ],
  },
  {
    key: 'money', title: 'Deals & money', ps: 'Protect margin', icon: I(Wallet),
    blurb: 'Price it, approve it, protect the margin, collect the cash.',
    features: [
      { to: '/app/dealdesk', label: 'Deal desk', icon: I(Gavel), roles: ['rep', 'head', 'architect'], pitch: ['head', 'rep'],
        use: 'Discount requests with their margin effect, approved on an SLA', solves: 'Approvals in hours, with the trade-off visible', before: 'Discount approval by email' },
      { to: '/app/margin', label: 'MarginLeak', icon: I(TrendingDown), roles: ['head', 'rep', 'steward'], pitch: ['head'],
        use: 'Where margin is lost: discounts, freight, price slips', solves: 'Leaks found per deal and per partner', before: null },
      { to: '/app/rebates', label: 'RebateIQ', icon: I(BadgePercent), roles: ['head', 'rep', 'steward'], pitch: ['rep'],
        use: 'Scheme progress, accruals and claims per partner', solves: 'Near-slab partners become a reason to order', before: 'Scheme tracker in Excel' },
      { to: '/app/channel', label: 'ChannelGuard', icon: I(Swords), roles: ALL,
        use: 'Project registration and channel-conflict review', solves: 'Partners stop undercutting each other on the same project', before: 'Registration by email' },
      { to: '/app/credit', label: 'Credit & cash', icon: I(Landmark), roles: ['rep', 'head', 'steward'],
        use: 'Credit headroom and working-capital cost per deal', solves: 'Sell where credit allows, see the cost of terms', before: 'Credit check with finance' },
      { to: '/app/collections', label: 'Collections', icon: I(Wallet), roles: ['head', 'steward', 'rep'],
        use: 'Receivables ranked by risk', solves: 'Cash collected before it ages', before: 'Ageing report' },
    ],
  },
  {
    key: 'command', title: 'Command', ps: 'Run the business', icon: I(Gauge),
    blurb: 'The live national picture, and where to step in.',
    features: [
      { to: '/app/command', label: 'Command center', icon: I(Gauge), roles: ['head'], pitch: ['head'],
        use: 'Pipeline, SLA breaches and value at risk, live', solves: 'Stalled deals found while they can be saved', before: 'Monthly sales MIS' },
      { to: '/app/weather', label: 'Deal weather', icon: I(CloudSun), roles: ALL,
        use: 'This quarter as a forecast: where deals are warming or cooling', solves: 'A forecast anyone can read', before: null },
      { to: '/app/insights', label: 'BI & forecast', icon: I(BarChart3), roles: ['head', 'architect', 'steward'],
        use: 'Trends and predictive forecasts by division and region', solves: 'Planning on forecasts, not last month', before: 'Excel pivots' },
      { to: '/app/team', label: 'Team hub', icon: I(Trophy), roles: ['head', 'rep'],
        use: 'Load, wins and SLA performance per person', solves: 'Coaching based on evidence', before: null },
    ],
  },
  {
    key: 'coach', title: 'Coach', ps: 'Sell better', icon: I(Handshake),
    blurb: 'Rehearse, learn from losses, and test decisions before making them.',
    features: [
      { to: '/app/negotiate', label: 'Negotiation simulator', icon: I(Handshake), roles: ALL, pitch: ['rep'],
        use: 'Rehearse the call with a simulated partner', solves: 'Reps practise objections before the real call', before: null },
      { to: '/app/autopsy', label: 'Deal autopsy', icon: I(Skull), roles: ALL,
        use: 'Where each lost deal actually slipped', solves: 'Losses turn into lessons', before: null },
      { to: '/app/butterfly', label: 'Butterfly effect', icon: I(Shell), roles: ['head', 'rep', 'steward'],
        use: 'One decision and every knock-on effect', solves: 'See second-order effects before acting', before: null },
      { to: '/app/whatif', label: 'What-if dial', icon: I(Activity), roles: ['head', 'steward', 'architect'],
        use: 'Turn the knobs, watch the pipeline move', solves: 'Test pricing and coverage changes safely', before: null },
    ],
  },
  {
    key: 'proof', title: 'Proof', ps: 'Prove it works', icon: I(Target),
    blurb: 'Evidence that it works, and how the models keep improving.',
    features: [
      { to: '/app/scorecard', label: 'PS1 scorecard', icon: I(BookOpenCheck), roles: ALL, pitch: ['head'],
        use: 'Each PS1 point with live evidence from the prototype', solves: 'Shows the brief is met, point by point', before: null },
      { to: '/app/pilot', label: 'Pilot lab', icon: I(FlaskConical), roles: ['head'], pitch: ['head'],
        use: 'Uplift against a holdout group, over a 6-month pilot', solves: 'Proves the gain is caused by Constella', before: null },
      { to: '/app/model', label: 'Model lab', icon: I(BrainCircuit), roles: ALL, pitch: ['steward'],
        use: 'How accurate the opportunity model is, and why', solves: 'Trust in the scores, with the evidence', before: null },
      { to: '/app/learning', label: 'Learning loop', icon: I(Sparkles), roles: ALL,
        use: 'Outcomes fed back so the model keeps learning', solves: 'Recommendations improve with every deal', before: null },
    ],
  },
  {
    key: 'data', title: 'Data', ps: 'Model the data', icon: I(Database),
    blurb: 'Where the data comes from, how it is cleaned, and who can see it.',
    features: [
      { to: '/app/data', label: 'Data unifier', icon: I(Database), roles: ['steward', 'head'], pitch: ['steward'],
        use: 'Duplicates across ERPs merged into golden records', solves: 'One partner, one ID, used by every screen', before: 'Raw records in four systems' },
      { to: '/app/connect', label: 'Connect', icon: I(Cable), roles: ['head', 'architect', 'steward'], pitch: ['steward'],
        use: 'Plugs into the systems CNL already runs', solves: 'No rip-and-replace: live in days', before: null },
      { to: '/app/truth', label: 'Ground truth', icon: I(ScanSearch), roles: ALL, pitch: ['steward', 'head'],
        use: 'Real CNL relationships and financials, each with its source', solves: 'Model calibrated against what CNL reports', before: null },
      { to: '/app/trust', label: 'Data trust', icon: I(Fingerprint), roles: ['head', 'steward', 'architect'],
        use: 'Data quality, model health and DPDP Act compliance', solves: 'Knows which fields and scores to trust', before: null },
      { to: '/app/security', label: 'Security & audit', icon: I(ShieldCheck), roles: ['head'],
        use: 'Access, audit trail and risk controls', solves: 'Every action traceable to a person', before: null },
    ],
  },
  {
    key: 'partner', title: 'Workspace', ps: 'Partner', icon: I(Sparkles),
    blurb: 'Proposals, service and rebates for TechNova.',
    features: [
      { to: '/app/partner', label: 'My proposals', icon: I(Sparkles), roles: ['partner'], pitch: ['partner'],
        use: 'Proposals, service tickets and rebates in one place', solves: 'One CNL contact instead of five', before: 'Calls, WhatsApp and PDF quotes' },
    ],
  },
]

/** The hub and feature for a path, if any. Longest match wins, so /app/accounts/12 belongs to Account twins. */
export function hubFor(path: string): { hub: Hub; feature: Feature } | null {
  let best: { hub: Hub; feature: Feature } | null = null
  for (const hub of HUBS) for (const f of hub.features) {
    if ((path === f.to || path.startsWith(f.to + '/')) && (!best || f.to.length > best.feature.to.length)) best = { hub, feature: f }
  }
  if (path.startsWith('/app/site/')) { const h = HUBS.find((h) => h.key === 'solutions')!; best = { hub: h, feature: h.features.find((f) => f.to.startsWith('/app/site/'))! } }
  return best
}

/** Features of a hub for a role, the ones worth pitching to that role first. */
export const tabsFor = (hub: Hub, role: Role) =>
  hub.features.filter((f) => f.roles.includes(role)).sort((a, b) => Number(!!b.pitch?.includes(role)) - Number(!!a.pitch?.includes(role)))
