import { motion } from 'motion/react'
import { DIV_HEX, type DivCode } from './Glyph'

const ORDER: DivCode[] = ['EB', 'HON', 'FMSG', 'FMCT', 'SVC']

/**
 * Signature component: a partner's spectrum. Five bands, one per division, lit in proportion to what the partner
 * buys from CNL. A band the partner does not buy from CNL shows as a dark absorption line: the wallet gap.
 */
export function Spectrum({ shares, height = 34, labels = true, className = '' }: { shares: Partial<Record<DivCode | string, number>>; height?: number; labels?: boolean; className?: string }) {
  const max = Math.max(0.0001, ...ORDER.map((d) => shares[d] ?? 0))
  return (
    <div className={className}>
      <div className="relative flex overflow-hidden rounded-[10px] ring-1 ring-star/10" style={{ height }}>
        {ORDER.map((d, i) => {
          const v = shares[d] ?? 0
          const lit = v > 0
          const c = DIV_HEX[d]
          return (
            <div key={d} className="relative flex-1" title={`${d}: ${lit ? `${Math.round(v * 100)}%` : 'not bought from CNL'}`}>
              <motion.div className="absolute inset-0" initial={{ opacity: 0 }} whileInView={{ opacity: lit ? 0.25 + 0.75 * (v / max) : 1 }} viewport={{ once: true }}
                transition={{ duration: 0.8, delay: i * 0.08 }}
                style={{ background: lit ? `linear-gradient(180deg, ${c}, ${c}aa)` : '#05061a' }} />
              {!lit && (
                <div className="absolute inset-y-0 left-1/2 flex -translate-x-1/2 gap-[3px]">
                  {[0, 1, 2].map((k) => <span key={k} className="h-full w-px bg-star/15" />)}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {labels && (
        <div className="mt-1.5 flex text-center font-mono text-[9.5px] uppercase tracking-wider">
          {ORDER.map((d) => {
            const lit = (shares[d] ?? 0) > 0
            return <span key={d} className={`flex-1 ${lit ? 'text-star/80' : 'text-dust/50 line-through decoration-dust/40'}`}>{d}</span>
          })}
        </div>
      )}
    </div>
  )
}
