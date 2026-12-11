import { Mic, Square } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

/**
 * Voice note: the browser's own speech recognition (free, nothing is uploaded by us) turns a rep's spoken note into
 * text for whisper capture. Indian English by default, Hindi on toggle. Hidden where the browser has no recogniser.
 */
type Rec = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: any) => void; onend: () => void; onerror: (e: any) => void }

export function VoiceNote({ onText }: { onText: (t: string) => void }) {
  const Ctor = (typeof window !== 'undefined' && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)) as (new () => Rec) | undefined
  const [on, setOn] = useState(false)
  const [lang, setLang] = useState<'en-IN' | 'hi-IN'>('en-IN')
  const [live, setLive] = useState('')
  const [err, setErr] = useState('')
  const rec = useRef<Rec | null>(null)
  const final = useRef('')
  useEffect(() => () => rec.current?.stop(), [])
  if (!Ctor) return <p className="text-[11px] text-dust">Voice notes need Chrome or Edge.</p>
  const start = () => {
    setErr('')
    final.current = ''
    const r = new Ctor()
    r.lang = lang
    r.continuous = true
    r.interimResults = true
    r.onresult = (e: any) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) final.current += t + ' '
        else interim += t
      }
      setLive(final.current + interim)
      onText((final.current + interim).trim())
    }
    r.onerror = (e: any) => { setErr(e.error === 'not-allowed' ? 'Microphone permission was declined' : `Voice error: ${e.error}`); setOn(false) }
    r.onend = () => setOn(false)
    rec.current = r
    r.start()
    setOn(true)
  }
  const stop = () => { rec.current?.stop(); setOn(false) }
  return (
    <div className="rounded-xl border border-star/[0.08] p-2.5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={on ? stop : start} aria-label={on ? 'Stop recording' : 'Record a voice note'}
          className={`relative grid size-10 shrink-0 place-items-center rounded-full ${on ? 'bg-alert text-void' : 'btn-polaris text-void'}`}>
          {on && <motion.span className="absolute inset-0 rounded-full border-2 border-alert" animate={{ scale: [1, 1.6], opacity: [0.7, 0] }} transition={{ duration: 1.2, repeat: Infinity }} />}
          {on ? <Square className="size-4" /> : <Mic className="size-4" />}
        </button>
        <div className="flex h-8 flex-1 items-center gap-[3px]" aria-hidden>
          {Array.from({ length: 28 }).map((_, i) => (
            <motion.span key={i} className="w-[3px] rounded-full bg-polaris/70"
              animate={on ? { height: [4, 6 + ((i * 7 + live.length) % 22), 4] } : { height: 3 }} transition={on ? { duration: 0.5 + (i % 5) * 0.1, repeat: Infinity, delay: i * 0.03 } : { duration: 0.2 }} />
          ))}
        </div>
        <button type="button" disabled={on} onClick={() => setLang(lang === 'en-IN' ? 'hi-IN' : 'en-IN')} className="rounded-full border border-star/10 px-2 py-1 font-mono text-[10px] text-dust hover:text-star disabled:opacity-40">{lang === 'en-IN' ? 'EN' : 'हिं'}</button>
      </div>
      <AnimatePresence>{on && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-2 text-xs text-polaris">{live || 'Listening… say what the partner wants, how many and by when.'}</motion.p>}</AnimatePresence>
      {err && <p className="mt-1.5 text-[11px] text-alert">{err}</p>}
    </div>
  )
}
