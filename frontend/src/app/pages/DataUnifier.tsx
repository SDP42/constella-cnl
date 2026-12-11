import { ArrowRight, UserCheck } from 'lucide-react'
import { motion } from 'motion/react'
import { MergeFlow, RingGauge } from '@/components/viz'
import { pct } from '@/lib/format'
import { EASE } from '../motion'
import { DIV_COLORS_MAP } from '../theme'
import { Card, DivDot, Loading, Page, Stat, useApi, Reasoning } from '../kit'

const SYS: Record<string, string> = { sap_b1: 'SAP B1', tally: 'Tally', zoho: 'Zoho', excel: 'Excel' }

export default function DataUnifier() {
  const d = useApi<any>(['unify'], '/api/data/unification')
  const x = d.data
  if (!x) return <Page title="Data unifier"><Loading rows={6} /></Page>
  const r = x.report
  return (
    <Page kicker="Model the data · collect, clean, unify" title="Data unifier">
      <div data-pitch="unify-stats" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Raw division records" value={r.records} sub={`from ${x.systems.length} division systems`} tone="#7c9bff" />
        <Stat label="Golden partners" value={r.golden_accounts} sub={`${r.duplicates_collapsed} duplicates collapsed`} tone="#f6c66b" />
        <Stat label="Match precision" value={pct(r.precision, 1)} tone="#5fddb8" />
        <Stat label="Match recall" value={pct(r.recall, 1)} tone="#c39bff" />
        <Stat label="Missing GSTIN" value={pct(x.quality.missing_gstin_pct)} sub="resolved by fuzzy match" tone="#ff8a65" />
      </div>

      <Card pitch="unify-flow" className="mt-4" title={<>From five ledgers to <em className="serif text-polaris">one partner</em></>}
        sub="Every division keeps its own customer master. Each record passes the cheapest rule that can prove a match; ribbon width is record volume.">
        <MergeFlow systems={x.systems} rules={r.by_rule} golden={r.golden_accounts} collapsed={r.duplicates_collapsed} />
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card pitch="unify-rules" title="Matching rules" sub="GSTIN exact → PAN → fuzzy name in the same city">
          <ul className="space-y-3">
            {Object.entries(r.by_rule).map(([k, v]: any) => (
              <li key={k}>
                <div className="mb-1 flex items-center justify-between text-sm"><span className="capitalize">{k.replace(/_/g, ' ')}</span><span className="num">{v}</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-star/[0.06]">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-ice to-polaris" initial={{ width: 0 }} whileInView={{ width: `${(v / r.records) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1, ease: EASE }} />
                </div>
              </li>
            ))}
          </ul>
          <Reasoning how="GSTIN is the legal identity (confidence 1.0) and its 15th character is a mod-36 check digit, so keying errors are caught; PAN (characters 3–12 of GSTIN) catches the same entity registered in another state; otherwise names are normalised (legal suffixes, branch tags removed) and compared with token-set and transposition-tolerant ratios inside the same city. 86+ auto-match, 72–86 goes to the steward queue." why="Each division keeps its own partner master. Until 'Galaxy Tech Systems', 'GALAXY TS' and 'Galaxy Tech Systems - Pune' are one record, nobody can see the whole partner." />
        </Card>
        <Card pitch="unify-precision" title="Is the matching right?" sub="Measured against the known ground truth of the synthetic network">
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <RingGauge value={r.precision} label="Precision" sub="merges that were correct" color="#5fddb8" size={116} />
            <RingGauge value={r.recall} label="Recall" sub="true duplicates found" color="#c39bff" size={116} />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-dust">A wrong merge would mix two partners’ credit and purchases, so the engine prefers sending a pair to a person over guessing.</p>
        </Card>
        <Card pitch="unify-queue" title={<span className="flex items-center gap-2"><UserCheck className="size-4" />Steward review queue</span>} sub="Low-confidence matches a human confirms before they touch the data">
          {x.review_queue.length ? (
            <ul className="space-y-2">
              {x.review_queue.map((q: any) => (
                <li key={q.id} className="rounded-xl border border-caution/20 bg-caution/[0.05] p-3 text-sm">
                  <div className="flex items-center gap-2">“{q.raw_name}” <ArrowRight className="size-3.5 text-dust" /> <b>{q.candidate ?? 'no candidate'}</b></div>
                  <div className="mt-1 flex items-center justify-between text-xs text-ink-soft"><span>{q.division} · {q.city}</span><span className="num text-caution">{pct(q.confidence)} match</span></div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-soft">Queue empty.</p>}
          <div className="mt-4 space-y-2">
            {x.systems.map((s: any, i: number) => (
              <div key={i} className="flex items-center justify-between text-xs"><span className="flex items-center gap-2"><DivDot div={s.division} />{SYS[s.system] ?? s.system} · {s.division}</span><span className="num text-dust">{s.records} records</span></div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-4" title={<>One partner, <em className="serif text-polaris">many names</em></>} sub="Raw records from different divisions, resolved into one golden record">
        <div className="grid gap-3 lg:grid-cols-2">
          {x.sample_clusters.slice(0, 6).map((c: any, ci: number) => (
            <div key={c.golden.id} data-pitch={ci === 0 ? 'unify-cluster' : undefined} className="grid items-center gap-3 rounded-2xl border border-star/[0.06] bg-star/[0.02] p-3 md:grid-cols-[1fr_auto_200px]">
              <ul className="space-y-1">
                {c.records.map((rr: any, i: number) => (
                  <motion.li key={i} initial={{ opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05, duration: 0.4 }}
                    className="flex items-center gap-2 text-xs">
                    <span className="h-4 w-0.5 shrink-0 rounded-full" style={{ background: DIV_COLORS_MAP[rr.division] }} />
                    <span className="truncate text-star/85">“{rr.raw_name}”</span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-dust">{SYS[rr.system] ?? rr.system} · {rr.rule.replace(/_/g, ' ')}</span>
                  </motion.li>
                ))}
              </ul>
              <ArrowRight className="hidden size-5 text-polaris md:block" />
              <div className="rounded-xl border border-polaris/30 bg-polaris/[0.06] p-3">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-polaris">Golden record</p>
                <p className="mt-1 text-sm font-semibold leading-snug text-star">{c.golden.name}</p>
                <p className="mt-1 text-[11px] text-dust">{c.golden.city} · {c.records.length} records · quality {pct(c.golden.quality)}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </Page>
  )
}
