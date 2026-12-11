import { SCENARIOS, type SeatKey } from '../relay/engine'

/**
 * Stories walk through the real prototype. A "step" beat runs one relay step on the live API, sits in that seat,
 * opens the screen where that person would see it and puts a spotlight on the thing that changed.
 */
export type Beat =
  | { kind: 'chapter'; n: number; title: string; accent: string; line: string; seats: SeatKey[] }
  | { kind: 'step'; scenario: string; index: number; say: string; spot?: (ctx: any) => string | undefined; route?: (ctx: any) => string }
  | { kind: 'card'; title: string; accent: string; line: string; points?: string[] }

const NARRATION: Record<string, { say: string; spot?: (c: any) => string | undefined; route?: (c: any) => string }[]> = {
  discount: [
    { say: 'Priya is losing a deal to a cheaper quote. She asks for 5% off. Policy lets reps give up to 3%, so Constella shows the pocket margin and routes the rest to the head.', spot: () => 'Requests' },
    { say: 'Seconds later, the same request sits in Rakesh’s approval queue with the margin waterfall attached. No email, no WhatsApp forward, no spreadsheet.', spot: (c) => c.account || 'Requests' },
    { say: 'Back in Priya’s seat, the decision is already there with who decided it. She can go back to the partner today, not next week.', spot: () => 'Requests' },
  ],
  clash: [
    { say: 'Vikram registers a school project for TechNova. Another partner registered the same school earlier, and today neither would know until both quote.', spot: () => 'Register' },
    { say: 'ChannelGuard scores the overlap on name, location and requirement. Priya sees it in her territory before two partners undercut each other.', spot: (c) => c.customer || 'Conflicts to resolve' },
    { say: 'Rakesh rules with a written commercial reason. The rule is recorded in the audit log, so the same call is made the same way next time.', spot: () => 'Conflicts to resolve' },
    { say: 'Vikram sees the outcome in his own workspace. He never sees the other partner’s name: the channel stays clean.', spot: (c) => c.customer },
  ],
  rebate: [
    { say: 'Partners leave brand rebates unclaimed because nobody tracks the slabs. Priya spots one that closed weeks ago and files it for her partner in one tap.', spot: () => 'Missed claims' },
    { say: 'Neha, the data steward, sees the claim checked against CNL’s own invoices. The turnover is recomputed, not typed in.', spot: () => 'Claims' },
    { say: 'Rakesh approves and releases the payout. Money that was left on the table goes back into the partner relationship.', spot: () => 'Claims' },
    { say: 'Priya sees it paid. That is a reason to call the partner with good news, and a warm call sells the next deal.', spot: () => 'Claims' },
  ],
  service: [
    { say: 'A panel at Vikram’s customer stops working. He raises a ticket from the partner workspace against the exact installed asset.', spot: () => 'equipment' },
    { say: 'Priya owns the account, so the ticket lands in ServicePulse for her. She takes it on and the partner is told.', spot: () => 'Service tickets' },
    { say: 'Meera fixes it and writes what was done. She also offers an AMC for the rest of the panels: service turns into recurring revenue.', spot: () => 'Service tickets' },
    { say: 'Vikram reads the resolution note in his own seat. One thread from complaint to fix, visible to everyone who needs it.', spot: () => 'equipment' },
  ],
  proposal: [
    { say: 'Meera, the solutions architect, turns a school’s need into a full Smart Classroom bill of materials across divisions, within the partner’s credit line.', spot: () => 'Solution composer' },
    { say: 'Priya shares it as a link. No PDF attachments: the partner sees one page with one price.', spot: () => 'Your opportunities' },
    { say: 'Vikram opens the link and accepts online. This is the real public proposal page the partner sees.', route: (c) => (c.token ? `/p/${c.token}` : '/app/partner') },
    { say: 'Rakesh’s pipeline moves to negotiation on its own, with the partner’s acceptance in the deal timeline.', spot: () => 'Pipeline' },
  ],
}

export function scenarioBeats(id: string, n = 1): Beat[] {
  const sc = SCENARIOS.find((s) => s.id === id)!
  return [
    { kind: 'chapter', n, title: sc.title, accent: sc.accent, line: sc.line, seats: sc.steps.map((s) => s.seat) },
    ...sc.steps.map((_, i) => ({ kind: 'step' as const, scenario: id, index: i, ...NARRATION[id][i] })),
  ]
}

export const STORIES: Record<string, { title: string; beats: Beat[] }> = {
  ...Object.fromEntries(SCENARIOS.map((s) => [s.id, { title: `${s.title} ${s.accent}`, beats: scenarioBeats(s.id) }])),
  cnl: {
    title: 'One day at Creative Newtech',
    beats: [
      { kind: 'card', title: 'One day at', accent: 'Creative Newtech', line: 'Five divisions, six people, one partner network. Today every request reaches the next person on its own. Watch it happen in the real product.',
        points: ['Every step calls the live API as that person', 'You sit in each seat and see what they see', 'A spotlight shows exactly what changed'] },
      ...SCENARIOS.flatMap((s, i) => scenarioBeats(s.id, i + 1)),
      { kind: 'card', title: 'Five hand-offs,', accent: 'zero re-keying', line: 'A discount, a channel clash, a forgotten rebate, a broken panel and a cross-division solution, each passed seat to seat without a single forward or spreadsheet.',
        points: ['Margin protected by policy, not by memory', 'Partners kept apart, kept informed', 'Rebates and service turned into reasons to sell'] },
    ],
  },
}
