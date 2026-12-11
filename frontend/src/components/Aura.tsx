/** Night sky behind marketing pages: a deep gradient and two slow nebula pools. Stars come from body::before. */
export function Aura({ intensity = 1 }: { intensity?: number }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-sky">
      <div className="absolute -left-[15%] -top-[25%] size-[70vw] animate-drift rounded-full bg-spec-eb blur-[160px]" style={{ opacity: 0.1 * intensity }} />
      <div className="absolute -right-[10%] bottom-[-30%] size-[55vw] animate-drift-2 rounded-full bg-spec-fmct blur-[170px]" style={{ opacity: 0.08 * intensity }} />
    </div>
  )
}
