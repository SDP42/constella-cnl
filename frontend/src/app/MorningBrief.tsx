import { ArrowRight, Sun, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { inr } from '@/lib/format'
import { useApi } from './kit'

const KEY = 'constella-brief-dismissed'

/** Top three actions for this seat, shown once per session on the seat's home screen. */
export function MorningBrief() {
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(KEY) === '1')
  const d = useApi<any>(['brief'], hidden ? null : '/api/brief')
  if (hidden || !d.data?.items?.length) return null
  const first = d.data.name.split(' ')[0]
  return (
    <section aria-label="Morning brief" className="mx-4 mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#1C1917] via-[#2B2420] to-[#3a2f1f] p-5 text-white shadow-[0_24px_60px_-30px_rgba(12,10,9,0.7)] md:mx-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-gold-bright/90"><Sun className="size-3.5" />Morning brief</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">Good morning, {first}. Three things worth your time today.</h2>
        </div>
        <button onClick={() => { sessionStorage.setItem(KEY, '1'); setHidden(true) }} aria-label="Dismiss the morning brief" className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
      </div>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {d.data.items.map((it: any, i: number) => (
          <li key={it.title}>
            <Link to={it.route} className="group flex h-full flex-col rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10 transition hover:bg-white/[0.1] hover:ring-gold-bright/40">
              <span className="flex items-center justify-between text-[11px] text-white/60"><span><span className="num mr-1.5 text-gold-bright">0{i + 1}</span>{it.feature}</span>{it.value != null && <span className="num text-gold-bright">{inr(it.value)} <span className="text-white/50">{it.value_label}</span></span>}</span>
              <span className="mt-2 text-sm font-medium leading-snug">{it.title}</span>
              <span className="mt-1 text-xs text-white/60">{it.why}</span>
              <span className="mt-auto flex items-center gap-1 pt-3 text-xs text-gold-bright opacity-80 group-hover:opacity-100">Open<ArrowRight className="size-3" /></span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
