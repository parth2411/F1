import type { Outline } from '@/lib/api'
import { projector, toPath } from '@/lib/f1'

export default function CircuitOutline({ outline, className }: { outline?: Outline; className?: string }) {
  if (!outline) return <div className={className} />
  const p = projector(outline)
  return (
    <svg viewBox={`0 0 ${p.width} ${p.height}`} className={className} aria-hidden="true">
      <path d={toPath(outline.x.map((x, i) => p.project(x, outline.y[i])))} fill="none" stroke="currentColor" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}
