/** Division mark — a small rounded cobalt-family tile, slightly rotated (Porcelain & Cobalt, MASTER v5). */
export type DivCode = 'EB' | 'HON' | 'FMSG' | 'FMCT' | 'SVC'

export const DIV_HEX: Record<DivCode, string> = {
  EB: '#2b4bff', HON: '#e59a00', FMSG: '#ff5a3c', FMCT: '#7b5cff', SVC: '#0c8f7a',
}
export const DIV_LABEL: Record<DivCode, string> = {
  EB: 'Enterprise Business', HON: 'Licensed & Own Brands', FMSG: 'Gadgets & Drones', FMCT: 'Consumer & AI Tech', SVC: 'Services & Annuity',
}

export function Glyph({ div, size = 14, className, title }: { div: DivCode | string; size?: number; className?: string; title?: string }) {
  const c = DIV_HEX[div as DivCode] ?? '#6b7392'
  return (
    <span role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      className={`inline-block shrink-0 ${className ?? ''}`}
      style={{ width: size, height: size, borderRadius: size * 0.32, background: c, transform: 'rotate(45deg) scale(0.82)', boxShadow: `0 ${size / 5}px ${size / 2}px -${size / 5}px ${c}aa` }} />
  )
}

export function GlyphRow({ size = 10, gap = 4 }: { size?: number; gap?: number }) {
  return (
    <span className="inline-flex items-center" style={{ gap }}>
      {(['EB', 'HON', 'FMSG', 'FMCT', 'SVC'] as DivCode[]).map((d) => <Glyph key={d} div={d} size={size} />)}
    </span>
  )
}

/** The Constella mark: five division tiles orbiting one cobalt core. */
export function Mark({ size = 28 }: { size?: number }) {
  const r = size / 2
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className="shrink-0">
      <rect x="9" y="9" width="10" height="10" rx="3.2" fill="#2b4bff" transform="rotate(45 14 14)" />
      {(['EB', 'HON', 'FMSG', 'FMCT', 'SVC'] as DivCode[]).map((d, i) => {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2
        return <circle key={d} cx={14 + Math.cos(a) * 11.2} cy={14 + Math.sin(a) * 11.2} r="2.3" fill={DIV_HEX[d]} />
      })}
      <title>{r ? 'Constella' : ''}</title>
    </svg>
  )
}
