import { API_BASE, ApiError } from '@/lib/api'
import { inr } from '@/lib/format'

/**
 * Relay: requests that travel from one seat to another. Each scenario runs the real API, step by step, as the seat that
 * would do it in real life. Side tokens are fetched once per seat and kept in memory, so the presenter's own session is
 * never touched (and the 12-per-minute login limit is respected).
 */
export type SeatKey = 'priya' | 'arjun' | 'rakesh' | 'meera' | 'neha' | 'vikram'

export const SEATS: Record<SeatKey, { name: string; role: string; title: string; tone: string; home: string }> = {
  priya: { name: 'Priya Nair', role: 'rep', title: 'Key Account Manager', tone: '#7c9bff', home: '/app/inbox' },
  arjun: { name: 'Arjun Mehta', role: 'rep', title: 'Channel Sales · Gadgets', tone: '#ff8a65', home: '/app/inbox' },
  rakesh: { name: 'Rakesh Iyer', role: 'head', title: 'National Sales Head', tone: '#f6c66b', home: '/app/command' },
  meera: { name: 'Meera Shah', role: 'architect', title: 'Solutions Architect', tone: '#c39bff', home: '/app/solutions' },
  neha: { name: 'Neha Kulkarni', role: 'steward', title: 'Data & RevOps Steward', tone: '#5fddb8', home: '/app/data' },
  vikram: { name: 'Vikram Rao', role: 'partner', title: 'Partner · TechNova Systems', tone: '#ff6b7a', home: '/app/partner' },
}
export const SEAT_ORDER: SeatKey[] = ['vikram', 'priya', 'arjun', 'meera', 'rakesh', 'neha']

const tokens = new Map<SeatKey, { token: string; user: any }>()

export async function seat(key: SeatKey) {
  const hit = tokens.get(key)
  if (hit) return hit
  const r = await fetch(`${API_BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ persona: key }) })
  if (!r.ok) throw new ApiError(r.status, r.status === 429 ? 'Too many sign-ins this minute, wait a moment and replay' : `Could not open ${key}'s seat`)
  const j = await r.json()
  tokens.set(key, j)
  return j as { token: string; user: any }
}

/** Call the API as a given seat. `token: null` calls a public endpoint (the partner's proposal link). */
export async function as<T = any>(key: SeatKey | null, path: string, init: { method?: string; json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (key) headers.Authorization = `Bearer ${(await seat(key)).token}`
  if (init.json !== undefined) headers['Content-Type'] = 'application/json'
  const r = await fetch(API_BASE + path, { method: init.method ?? 'GET', headers, body: init.json !== undefined ? JSON.stringify(init.json) : undefined })
  if (!r.ok) {
    let msg = r.statusText
    try { const j = await r.json(); msg = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail) } catch { /* not json */ }
    throw new ApiError(r.status, msg)
  }
  return r.json()
}

export type StepResult = { headline: string; detail?: string; facts?: [string, string][] }
export type Step = {
  seat: SeatKey
  verb: string // what this seat does, shown before it runs
  screen: string // where this seat sees it in the product
  screenLabel: string
  run: (ctx: Record<string, any>) => Promise<StepResult>
}
export type Scenario = { id: string; title: string; accent: string; line: string; steps: Step[] }

const today = () => new Date().toISOString().slice(0, 10)

export const SCENARIOS: Scenario[] = [
  {
    id: 'discount',
    title: 'Discount',
    accent: 'escalation',
    line: 'A rep needs 5% off to beat a competing quote. Policy routes it to the head; the answer flies back.',
    steps: [
      {
        seat: 'priya', verb: 'asks for 5% off on her top deal', screen: '/app/dealdesk', screenLabel: 'Deal desk',
        run: async (c) => {
          const me = (await seat('priya')).user
          const ib = await as('priya', `/api/reps/${me.rep_id}/inbox`)
          const o = (ib.lead ?? [])[0]
          if (!o) throw new Error('Priya has no open deals in this snapshot')
          const r = await as('priya', '/api/dealdesk/requests', { method: 'POST', json: { opportunity_id: o.id, discount_pct: 0.05, reason: 'Matching a competing distributor quote' } })
          Object.assign(c, { rid: r.id, deal: o.title, account: o.account?.name ?? o.account_name ?? '' })
          return { headline: r.status === 'auto_approved' ? 'Auto-approved by policy' : `Sent for ${String(r.approver_role).toUpperCase()} approval`, detail: o.title,
            facts: [['Pocket margin', `${(r.waterfall?.pocket_pct * 100).toFixed(1)}%`], ['Request', `#${r.id}`]] }
        },
      },
      {
        seat: 'rakesh', verb: 'finds it waiting in his approval queue and approves', screen: '/app/dealdesk', screenLabel: 'Deal desk queue',
        run: async (c) => {
          const list = await as<any[]>('rakesh', '/api/dealdesk/requests')
          const r = list.find((x) => x.id === c.rid)
          if (!r) throw new Error('Request not visible to the head')
          if (r.status === 'pending') await as('rakesh', `/api/dealdesk/requests/${c.rid}/approve`, { method: 'POST' })
          return { headline: `Approved · ${r.account}`, detail: `${(r.discount_pct * 100).toFixed(1)}% on ${inr(r.value)}`, facts: [['Raised by', r.requested_by], ['Queue size', String(list.filter((x) => x.status === 'pending').length)]] }
        },
      },
      {
        seat: 'priya', verb: 'sees the approval land on her side', screen: '/app/dealdesk', screenLabel: 'Deal desk · my requests',
        run: async (c) => {
          const list = await as<any[]>('priya', '/api/dealdesk/requests')
          const r = list.find((x) => x.id === c.rid)
          return { headline: `Status: ${r?.status ?? 'unknown'}`, detail: `Decided by ${r?.decided_by ?? '—'}`, facts: [['Deal', c.deal]] }
        },
      },
    ],
  },
  {
    id: 'clash',
    title: 'Project',
    accent: 'clash',
    line: 'A partner registers a project another partner already registered. ChannelGuard catches it; the head rules; the partner hears back without seeing the rival.',
    steps: [
      {
        seat: 'vikram', verb: 'registers a school project for TechNova', screen: '/app/partner', screenLabel: 'My proposals · projects',
        run: async (c) => {
          const regs = await as('rakesh', '/api/channel/registrations?limit=200')
          const other = (regs.items as any[]).find((r) => r.partner_account_id !== 1 && ['pending_review', 'approved', 'conflict'].includes(r.status))
          const close = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10)
          const body = other
            ? { end_customer: other.end_customer, city: other.city, pincode: other.pincode, solution_id: other.solution_id, categories: other.categories ?? [], est_value: other.est_value, expected_close: other.expected_close ?? close, description: `${other.description ?? 'Classroom refresh'} (TechNova)`.slice(0, 590) }
            : { end_customer: 'Sunrise Public School', city: 'Pune', pincode: '411001', solution_id: 'smart_classroom', categories: [], est_value: 1800000, expected_close: close, description: 'Smart classrooms for 40 rooms' }
          const r = await as('vikram', '/api/channel/registrations', { method: 'POST', json: body })
          Object.assign(c, { reg: r.id, customer: body.end_customer })
          return { headline: r.status === 'conflict' ? 'Registered · overlap detected' : 'Registered · under review', detail: `${body.end_customer}, ${body.city}`, facts: [['Value', inr(body.est_value)], ['Status', r.status]] }
        },
      },
      {
        seat: 'priya', verb: 'sees the overlap in her territory on ChannelGuard', screen: '/app/channel', screenLabel: 'ChannelGuard',
        run: async (c) => {
          const cf = await as('priya', '/api/channel/conflicts?status=open').catch(() => ({ items: [] }))
          const items: any[] = cf.items ?? cf
          const hit = items.find((x: any) => x.registration_id === c.reg || x.new?.id === c.reg)
          c.cid = hit?.id
          return hit
            ? { headline: `${Math.round(hit.similarity * 100)}% similar to an earlier registration`, detail: (hit.reasons ?? []).slice(0, 3).map((x: any) => (typeof x === 'string' ? x : `${x.signal} ${Math.round((x.score ?? 0) * 100)}%`)).filter(Boolean).join(' · '), facts: [['Conflict', `#${hit.id}`]] }
            : { headline: 'No overlap in her scope', detail: 'The registration goes straight to the review queue' }
        },
      },
      {
        seat: 'rakesh', verb: 'rules on it with a commercial reason', screen: '/app/channel', screenLabel: 'ChannelGuard · review',
        run: async (c) => {
          if (!c.cid) {
            const cf = await as('rakesh', '/api/channel/conflicts?status=open')
            const hit = (cf.items ?? cf).find((x: any) => x.registration_id === c.reg)
            c.cid = hit?.id
          }
          if (c.cid) {
            await as('rakesh', `/api/channel/conflicts/${c.cid}/resolve`, { method: 'POST', json: { resolution: 'award_existing', note: 'Earlier registration shows first contact and a site survey' } })
            return { headline: 'Awarded to the earlier registration', detail: 'Both partners are told the outcome; neither sees the other' }
          }
          await as('rakesh', `/api/channel/registrations/${c.reg}/approve`, { method: 'POST', json: { note: 'No overlap found; protection granted' } })
          return { headline: 'Approved with 90-day protection' }
        },
      },
      {
        seat: 'vikram', verb: 'gets the outcome in his partner workspace', screen: '/app/partner', screenLabel: 'My proposals',
        run: async (c) => {
          const regs = await as('vikram', '/api/channel/registrations')
          const r = (regs.items as any[]).find((x) => x.id === c.reg)
          return { headline: `Status: ${String(r?.status ?? '—').replace('_', ' ')}`, detail: c.customer }
        },
      },
    ],
  },
  {
    id: 'rebate',
    title: 'Rebate',
    accent: 'rescue',
    line: 'A partner forgot to claim a brand rebate. The rep spots it and files it for them, the steward checks it against CNL’s own invoices, the head approves and pays.',
    steps: [
      {
        seat: 'priya', verb: 'spots an unclaimed rebate in her territory and files it for the partner', screen: '/app/rebates', screenLabel: 'RebateIQ · missed',
        run: async (c) => {
          const missed = await as('priya', '/api/rebates/missed?limit=40')
          const taken = new Set(((await as('priya', '/api/rebates/claims?limit=200')).items as any[]).map((x) => `${x.scheme_id}:${x.account_id}:${x.period_start}`))
          const m = (missed.items as any[]).find((x) => !taken.has(`${x.scheme_id}:${x.account_id}:${x.period_start}`))
          if (!m) throw new Error('Every missed rebate in this territory is already claimed. Reset the demo data to replay')
          const r = await as('priya', '/api/rebates/claims', { method: 'POST', json: { scheme_id: m.scheme_id, period_start: m.period_start, amount: m.accrued, account_id: m.account_id, note: 'Filed by account manager on the partner’s behalf' } })
          Object.assign(c, { claim: r.id, partner: m.account, amount: m.accrued })
          return { headline: `Claimed ${inr(m.accrued)} for ${m.account}`, detail: `${m.scheme} · closed ${m.days_since_close} days ago`, facts: [['Claim', `#${r.id}`], ['Status', r.status]] }
        },
      },
      {
        seat: 'neha', verb: 'checks the claim against CNL’s own transactions', screen: '/app/rebates', screenLabel: 'RebateIQ · claims',
        run: async (c) => {
          const l = await as('neha', '/api/rebates/claims?limit=100')
          const r = (l.items as any[]).find((x) => x.id === c.claim)
          return { headline: `Validation: ${String(r?.validation ?? 'pending').replace('_', ' ')}`, detail: `Invoices support ${inr(r?.amount_validated ?? 0)} of ${inr(r?.amount_claimed ?? c.amount)} claimed`, facts: [['Turnover found', inr(r?.turnover_validated ?? 0)], ['Status', r?.status ?? '—']] }
        },
      },
      {
        seat: 'rakesh', verb: 'approves and releases the payout', screen: '/app/rebates', screenLabel: 'RebateIQ',
        run: async (c) => {
          const get = async () => ((await as('rakesh', '/api/rebates/claims?limit=200')).items as any[]).find((x) => x.id === c.claim)
          let r = await get()
          if (r && !['approved', 'paid', 'rejected'].includes(r.status)) { await as('rakesh', `/api/rebates/claims/${c.claim}/approve`, { method: 'POST', json: {} }); r = await get() }
          if (r?.status === 'approved') { await as('rakesh', `/api/rebates/claims/${c.claim}/pay`, { method: 'POST', json: {} }); r = await get() }
          return { headline: r?.status === 'paid' ? 'Approved and paid' : `Status: ${r?.status}`, detail: `${inr(r?.amount_validated ?? c.amount)} to ${c.partner}` }
        },
      },
      {
        seat: 'priya', verb: 'sees it paid and tells the partner', screen: '/app/rebates', screenLabel: 'RebateIQ',
        run: async (c) => {
          const r = ((await as('priya', '/api/rebates/claims?limit=200')).items as any[]).find((x) => x.id === c.claim)
          return { headline: `Claim #${c.claim}: ${r?.status ?? '—'}`, detail: `${c.partner} gets money it had left on the table` }
        },
      },
    ],
  },
  {
    id: 'service',
    title: 'Service',
    accent: 'ticket',
    line: 'A partner’s installed panel fails. The account manager picks it up, the architect fixes it, and the partner sees the resolution note.',
    steps: [
      {
        seat: 'vikram', verb: 'raises a fault on an installed asset', screen: '/app/partner', screenLabel: 'Service',
        run: async (c) => {
          const assets = await as<any[]>('vikram', '/api/service/assets?account_id=1')
          const a = assets[0]
          if (!a) throw new Error('No installed assets on record for TechNova')
          const t = await as('vikram', '/api/service/tickets', { method: 'POST', json: { asset_id: a.id, category: 'fault', severity: 'high', summary: `Display not powering on in room 12 (${today()})` } })
          c.ticket = t.id
          return { headline: `Ticket #${t.id} opened`, detail: `${a.product ?? a.sku ?? 'Installed asset'} · ${a.in_warranty ? 'in warranty' : 'out of warranty'}` }
        },
      },
      {
        seat: 'priya', verb: 'takes it on as the account owner', screen: '/app/service', screenLabel: 'ServicePulse',
        run: async (c) => {
          await as('priya', `/api/service/tickets/${c.ticket}`, { method: 'PATCH', json: { status: 'in_progress' } })
          return { headline: 'In progress', detail: 'Owner assigned, partner notified' }
        },
      },
      {
        seat: 'meera', verb: 'resolves it and writes the fix', screen: '/app/service', screenLabel: 'ServicePulse',
        run: async (c) => {
          await as('meera', `/api/service/tickets/${c.ticket}`, { method: 'PATCH', json: { status: 'resolved', resolution: 'Power board replaced; AMC offered for the remaining 40 panels' } })
          return { headline: 'Resolved', detail: 'Power board replaced; AMC offered for the remaining panels' }
        },
      },
      {
        seat: 'vikram', verb: 'reads the resolution', screen: '/app/partner', screenLabel: 'Service',
        run: async (c) => {
          const l = await as('vikram', '/api/service/tickets?limit=20')
          const t = (l.items as any[]).find((x) => x.id === c.ticket)
          return { headline: `Ticket #${c.ticket}: ${t?.status ?? '—'}`, detail: t?.resolution }
        },
      },
    ],
  },
  {
    id: 'proposal',
    title: 'Solution',
    accent: 'proposal',
    line: 'The architect shapes a Smart Classroom, the rep sends the link, the partner accepts online and the head’s pipeline moves.',
    steps: [
      {
        seat: 'meera', verb: 'composes a Smart Classroom bill of materials for TechNova', screen: '/app/solutions', screenLabel: 'Solution composer',
        run: async (c) => {
          const r = await as('meera', '/api/solutions/compose', { method: 'POST', json: { account_id: 1, solution_id: 'smart_classroom' } })
          c.bom = r
          const total = r.total ?? r.bom_total ?? r.value ?? r.solution?.est_value
          return { headline: 'Bill of materials ready', detail: r.solution?.name ?? 'Smart Classroom', facts: total ? [['Value', inr(total)]] : [] }
        },
      },
      {
        seat: 'priya', verb: 'shares a proposal link with the partner', screen: '/app/inbox', screenLabel: 'Mission inbox',
        run: async (c) => {
          const me = (await seat('priya')).user
          const ib = await as('priya', `/api/reps/${me.rep_id}/inbox`)
          const all: any[] = [...(ib.lead ?? []), ...(ib.assist ?? [])]
          const o = all.find((x) => (x.account_id ?? x.account?.id) === 1 && !['won', 'lost', 'negotiation'].includes(x.status)) ?? all.find((x) => !['won', 'lost', 'negotiation'].includes(x.status))
          if (!o) throw new Error('No open opportunity to share')
          const s = await as('priya', `/api/proposals/${o.id}/share`, { method: 'POST' })
          Object.assign(c, { oid: o.id, token: s.token, title: o.title })
          return { headline: 'Link sent (valid 14 days)', detail: o.title }
        },
      },
      {
        seat: 'vikram', verb: 'opens the link and accepts online', screen: '/app/partner', screenLabel: 'Proposal page',
        run: async (c) => {
          const p = await as(null, `/api/public/proposals/${c.token}`)
          await as(null, `/api/public/proposals/${c.token}/accept`, { method: 'POST' }).catch((e) => { if (!(e instanceof ApiError && e.status === 409)) throw e })
          return { headline: 'Accepted · PO paperwork triggered', detail: p.title ?? c.title }
        },
      },
      {
        seat: 'rakesh', verb: 'watches the deal move to negotiation', screen: '/app/command', screenLabel: 'Command center',
        run: async (c) => {
          const o = await as('rakesh', `/api/opportunities/${c.oid}`)
          const last = (o.timeline ?? o.events ?? [])[0]
          return { headline: `Pipeline: ${o.status ?? o.opportunity?.status}`, detail: last?.text ?? last?.note ?? c.title }
        },
      },
    ],
  },
]
