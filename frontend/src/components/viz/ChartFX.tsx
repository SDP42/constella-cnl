/**
 * Shared SVG effects for every chart in the app. Recharts draws each chart in its own <svg>, but a filter defined
 * once in the document can be referenced from any of them, so index.css applies these to lines, areas, bars and
 * dots globally. The glow blurs the shape's own colour, so each series glows in its own hue.
 */
export function ChartFX() {
  return (
    <svg aria-hidden width="0" height="0" style={{ position: 'absolute', width: 0, height: 0 }}>
      <defs>
        <filter id="cn-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.6" result="b" />
          <feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.85 0" result="g" />
          <feMerge><feMergeNode in="g" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <linearGradient id="cn-fade-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" /><stop offset="1" stopColor="#fff" stopOpacity="0.12" />
        </linearGradient>
        <mask id="cn-fade" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#cn-fade-g)" /></mask>
        <filter id="cn-glow-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.4" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
    </svg>
  )
}
