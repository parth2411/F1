'use client'

import { useMemo, useState } from 'react'
import LineChart from '@/components/common/LineChart'
import { Empty } from '@/components/common/Notice'
import { isSecondCar, lapTime, visible } from '@/lib/f1'
import type { View } from './types'

const median = (v: number[]) => {
  const a = [...v].sort((x, y) => x - y)
  const m = a.length >> 1
  return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : null
}

export default function Pace({ s, order, selected, toggle }: View) {
  const [clean, setClean] = useState(true)
  const { lapsAxis, times, positions } = useMemo(() => {
    const count = Math.max(0, ...s.laps.map((l) => l.lap))
    const fastest = Math.min(...s.laps.map((l) => l.time ?? Infinity))
    const inLaps = new Set(s.pits.map((p) => `${p.driver}:${p.lap}`))
    const times = new Map<number, (number | null)[]>()
    const positions = new Map<number, (number | null)[]>()
    for (const d of s.drivers) {
      times.set(d.number, Array(count).fill(null))
      positions.set(d.number, Array(count).fill(null))
    }
    for (const l of s.laps) {
      const slow = l.out || l.lap === 1 || inLaps.has(`${l.driver}:${l.lap}`) || (l.time ?? 0) > fastest * 1.1
      if (times.has(l.driver) && !(clean && slow)) times.get(l.driver)![l.lap - 1] = l.time
      if (positions.has(l.driver)) positions.get(l.driver)![l.lap - 1] = l.position
    }
    return { lapsAxis: Array.from({ length: count }, (_, i) => i + 1), times, positions }
  }, [s, clean])

  if (!lapsAxis.length) return <Empty>No laps were recorded in this session.</Empty>
  const line = (d: (typeof order)[number], values: (number | null)[]) => ({ id: d.number, label: d.code, color: visible(d.color), dashed: isSecondCar(d, s.drivers), values })
  const shown = order.filter((d) => selected.includes(d.number))

  return (
    <div className="space-y-4">
      <section className="panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2>Lap times</h2>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} className="h-4 w-4" />Hide pit, first and slow laps</label>
        </div>
        {shown.length ? <LineChart label="Lap time by lap" series={shown.map((d) => line(d, times.get(d.number)!))} x={lapsAxis} height={320} format={lapTime} tickFormat={(v) => lapTime(v).slice(0, -2)} xFormat={(l) => `L${l}`} /> : <Empty>Pick at least one driver above to draw their laps.</Empty>}
        {shown.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[30rem] text-sm">
              <thead><tr><th className="pb-2">Driver</th><th className="pb-2">Median lap</th><th className="pb-2">Best lap</th><th className="pb-2">Spread, middle half</th><th className="pb-2">Laps counted</th></tr></thead>
              <tbody>{shown.map((d) => {
                const v = times.get(d.number)!.filter((x): x is number => x != null).sort((a, b) => a - b)
                return <tr key={d.number} className="border-t border-line"><td className="py-2 font-medium">{d.name}</td><td>{lapTime(median(v))}</td><td>{lapTime(v[0])}</td><td>{v.length > 3 ? `${(v[Math.floor(v.length * 0.75)] - v[Math.floor(v.length * 0.25)]).toFixed(3)} s` : '–'}</td><td className="text-ink-2">{v.length}</td></tr>
              })}</tbody>
            </table>
          </div>
        )}
      </section>
      {s.info.is_race && (
        <section className="panel">
          <h2>Race position</h2>
          <p className="mb-3 mt-1 text-sm text-ink-2">Position at the end of each lap. Click a line to highlight that driver.</p>
          <LineChart label="Position by lap" series={order.map((d) => line(d, positions.get(d.number)!))} x={lapsAxis} height={Math.max(360, order.length * 21)} domain={[1, s.drivers.length]} ticks={[1, 5, 10, 15, 20]} invert format={(v) => `P${v}`} xFormat={(l) => `L${l}`} endLabels focus={new Set(selected)} onPick={(n) => toggle(Number(n))} />
        </section>
      )}
    </div>
  )
}
