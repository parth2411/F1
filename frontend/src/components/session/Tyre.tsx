import { COMPOUND } from '@/lib/f1'

export default function Tyre({ compound, age }: { compound: string; age?: number }) {
  const c = COMPOUND[compound] ?? { letter: '?', color: '#8DA3AB' }
  return (
    <span className="inline-flex items-center gap-1.5" title={`${compound.toLowerCase()}${age != null ? `, ${age} laps old` : ''}`}>
      <span className="grid h-[18px] w-[18px] place-items-center rounded-full border-2 text-[9px] font-bold leading-none" style={{ borderColor: c.color }}>{c.letter}</span>
      {age != null && <span className="text-xs text-ink-3">{age}</span>}
    </span>
  )
}
