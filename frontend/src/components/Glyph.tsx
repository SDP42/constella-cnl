/** Division mark — a four-point star in the division's stellar colour (MASTER v6). */
export type DivCode = 'EB' | 'HON' | 'FMSG' | 'FMCT' | 'SVC'

export const DIV_HEX: Record<DivCode, string> = {
  EB: '#7c9bff', HON: '#f6c66b', FMSG: '#ff8a65', FMCT: '#c39bff', SVC: '#5fddb8',
}
export const DIV_LABEL: Record<DivCode, string> = {
  EB: 'Enterprise Business', HON: 'Licensed & Own Brands', FMSG: 'Gadgets & Drones', FMCT: 'Consumer & AI Tech', SVC: 'Services & Annuity',
}

const STAR = 'M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z'

export function Glyph({ div, size = 14, className, title }: { div: DivCode | string; size?: number; className?: string; title?: string }) {
  const c = DIV_HEX[div as DivCode] ?? '#aba6bc'
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      className={`inline-block shrink-0 ${className ?? ''}`} style={{ filter: `drop-shadow(0 0 ${size / 4}px ${c}99)` }}>
      <path d={STAR} fill={c} />
    </svg>
  )
}

export function GlyphRow({ size = 10, gap = 4 }: { size?: number; gap?: number }) {
  return (
    <span className="inline-flex items-center" style={{ gap }}>
      {(['EB', 'HON', 'FMSG', 'FMCT', 'SVC'] as DivCode[]).map((d) => <Glyph key={d} div={d} size={size} />)}
    </span>
  )
}

/** The Constella mark: Polaris with five division stars joined into one constellation. */
export function Mark({ size = 28 }: { size?: number }) {
  const pts: [number, number, DivCode][] = [[4, 21, 'EB'], [9, 13, 'HON'], [17, 16, 'FMSG'], [23, 8, 'FMCT'], [12, 4, 'SVC']]
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden className="shrink-0 overflow-visible">
      <polyline points={pts.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="#ece4d6" strokeOpacity="0.35" strokeWidth="0.8" />
      {pts.map(([x, y, d]) => <circle key={d} cx={x} cy={y} r="1.6" fill={DIV_HEX[d]} />)}
      <path d={STAR} transform="translate(9.5 9.5) scale(0.375)" fill="#f6c66b" style={{ filter: 'drop-shadow(0 0 3px #f6c66baa)' }} />
    </svg>
  )
}
