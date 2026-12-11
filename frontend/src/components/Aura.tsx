/** Porcelain backdrop: a faint cobalt dot field and two slow, soft light pools. No glass, no grid lines. */
export function Aura({ intensity = 1 }: { intensity?: number }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-porcelain">
      <div className="dots absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div className="absolute -left-[12%] -top-[20%] size-[60vw] animate-drift rounded-full bg-cobalt blur-[140px]" style={{ opacity: 0.1 * intensity }} />
      <div className="absolute -right-[10%] bottom-[-25%] size-[50vw] animate-drift-2 rounded-full bg-coral blur-[150px]" style={{ opacity: 0.07 * intensity }} />
    </div>
  )
}
