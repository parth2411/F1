import { Key } from '@/components/common/LineChart'
import { isSecondCar, visible } from '@/lib/f1'
import { cn } from '@/lib/utils'
import type { View } from './types'

export default function DriverPicker({ order, s, selected, toggle }: View) {
  return (
    <div role="group" aria-label="Highlighted drivers" className="mb-5 flex flex-wrap gap-1.5">
      {order.map((d) => {
        const on = selected.includes(d.number)
        return (
          <button key={d.number} aria-pressed={on} title={d.name} onClick={() => toggle(d.number)}
            className={cn('flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs font-semibold transition-colors duration-150', on ? 'border-ink-3 bg-raised text-ink' : 'border-line text-ink-3 hover:text-ink')}>
            <Key color={visible(d.color)} dashed={isSecondCar(d, s.drivers)} />{d.code}
          </button>
        )
      })}
    </div>
  )
}
