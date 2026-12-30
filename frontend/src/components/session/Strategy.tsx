import { Empty } from '@/components/common/Notice'
import { COMPOUND } from '@/lib/f1'
import { cn } from '@/lib/utils'
import type { View } from './types'

export default function Strategy({ s, order, selected }: View) {
  if (!s.stints.length) return <Empty>No tyre data was published for this session.</Empty>
  const total = Math.max(...s.stints.map((x) => x.to), 1)
  const code = new Map(s.drivers.map((d) => [d.number, d.code]))
  const stops = s.pits.filter((p) => p.stop != null).sort((a, b) => a.stop! - b.stop!)
  const used = Object.entries(COMPOUND).filter(([k]) => s.stints.some((x) => x.compound === k))
  return (
    <div className={cn('grid items-start gap-4', stops.length > 0 && 'xl:grid-cols-[minmax(0,1fr)_22rem]')}>
      <section className="panel">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2>Tyre stints</h2>
          <ul className="flex flex-wrap gap-4 text-xs text-ink-2">{used.map(([k, c]) => <li key={k} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: c.color }} />{k[0] + k.slice(1).toLowerCase()}</li>)}</ul>
        </div>
        <div className="space-y-1.5">
          {order.map((d) => (
            <div key={d.number} className={cn('grid grid-cols-[3rem_1fr] items-center transition-opacity duration-200', selected.length > 0 && !selected.includes(d.number) && 'opacity-60')}>
              <span className="text-sm font-semibold">{d.code}</span>
              <div className="relative h-5">
                {s.stints.filter((x) => x.driver === d.number && x.to >= x.from).map((x) => {
                  const c = COMPOUND[x.compound] ?? { letter: '?', color: '#8DA3AB' }
                  const laps = x.to - x.from + 1
                  const text = `${d.code}, ${x.compound.toLowerCase()}, laps ${x.from} to ${x.to} (${laps}), ${x.age ? `${x.age} laps old when fitted` : 'new when fitted'}`
                  return (
                    <div key={x.stint} role="img" aria-label={text} title={text} className="absolute inset-y-0 overflow-hidden rounded pl-1.5 text-[11px] font-semibold leading-5 text-ground hover:brightness-110"
                      style={{ left: `${((x.from - 1) / total) * 100}%`, width: `calc(${(laps / total) * 100}% - 2px)`, background: c.color }}>
                      {laps / total > 0.06 && `${c.letter} ${laps}`}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="ml-12 mt-2 flex justify-between text-xs text-ink-3"><span>Lap 1</span><span>Lap {Math.round(total / 2)}</span><span>Lap {total}</span></div>
      </section>
      {stops.length > 0 && (
        <section className="panel">
          <h2>Pit stops</h2>
          <p className="mb-3 mt-1 text-sm text-ink-2">Quickest first, by time stationary.</p>
          <div className="max-h-[34rem] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-panel"><tr><th className="pb-2">Driver</th><th className="pb-2">Lap</th><th className="pb-2 !text-right">Stop</th><th className="pb-2 pr-2 !text-right">Pit lane</th></tr></thead>
              <tbody>{stops.map((p, i) => (
                <tr key={`${p.driver}${p.lap}`} className="border-t border-line"><td className="py-2 font-semibold">{code.get(p.driver)}</td><td className="text-ink-2">{p.lap}</td><td className={cn('text-right', i === 0 && 'font-semibold text-best')}>{p.stop!.toFixed(1)} s</td><td className="pr-2 text-right text-ink-2">{p.lane?.toFixed(1) ?? '–'} s</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
