import { ArrowDown, ArrowUp } from 'lucide-react'
import { Empty } from '@/components/common/Notice'
import { bestLap, clock, gapText, lapTime, visible } from '@/lib/f1'
import { cn } from '@/lib/utils'
import Tyre from './Tyre'
import type { View } from './types'

export default function Results({ s, order }: View) {
  if (!s.results.length) return <Empty>The classification for this session has not been published yet. It usually appears within an hour of the flag.</Empty>
  const race = s.info.is_race
  const quali = Array.isArray(s.results[0].duration)
  const best = new Map(s.drivers.map((d) => [d.number, bestLap(s.laps, d.number)]))
  const fastest = Math.min(...[...best.values()].map((l) => l?.time ?? Infinity))
  const phases = s.info.name.startsWith('Sprint') ? ['SQ1', 'SQ2', 'SQ3'] : ['Q1', 'Q2', 'Q3']
  const cell = 'px-3 py-2.5'
  return (
    <div className="panel overflow-x-auto !p-0" tabIndex={0} role="region" aria-label="Classification">
      <table className="w-full min-w-[46rem] text-sm">
        <thead><tr className="[&>th]:px-3 [&>th]:py-3">
          <th className="w-14">Pos</th><th>Driver</th>
          {race && <><th>Grid</th><th>Laps</th><th>Time or gap</th></>}
          {quali ? phases.map((p) => <th key={p}>{p}</th>) : <th>Best lap</th>}
          {!race && !quali && <><th>Gap</th><th>Laps</th></>}
          {race ? <><th>Tyres</th><th className="!text-right">Points</th></> : null}
        </tr></thead>
        <tbody>
          {order.map((d) => {
            const r = s.results.find((x) => x.driver === d.number)
            if (!r) return null
            const b = best.get(d.number)
            const moved = race && r.grid && r.position ? r.grid - r.position : 0
            return (
              <tr key={d.number} className="border-t border-line transition-colors hover:bg-raised/50">
                <td className={cn(cell, 'font-semibold')}>{r.position ?? r.status ?? '–'}</td>
                <td className={cell}><span className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: visible(d.color) }} /><span className="font-medium">{d.name}</span><span className="text-xs text-ink-3">{d.team}</span></span></td>
                {race && <>
                  <td className={cell}><span className="inline-flex items-center gap-1.5">{r.grid ?? '–'}{moved !== 0 && <span className={cn('inline-flex items-center text-xs', moved > 0 ? 'text-gain' : 'text-stop')}>{moved > 0 ? <ArrowUp size={12} aria-label="gained" /> : <ArrowDown size={12} aria-label="lost" />}{Math.abs(moved)}</span>}</span></td>
                  <td className={cn(cell, 'text-ink-2')}>{r.laps}</td>
                  <td className={cell}>{r.status ? r.status : r.position === 1 && typeof r.duration === 'number' ? clock(r.duration * 1000) : gapText(r.gap)}</td>
                </>}
                {quali ? (r.duration as (number | null)[]).map((q, i) => {
                  const top = Math.min(...s.results.map((x) => (x.duration as (number | null)[] | null)?.[i] ?? Infinity))
                  return <td key={i} className={cn(cell, q === top ? 'font-semibold text-best' : q == null && 'text-ink-3')}>{lapTime(q)}</td>
                }) : <td className={cn(cell, b?.time === fastest && 'font-semibold text-best')}>{lapTime(b?.time)}</td>}
                {!race && !quali && <><td className={cn(cell, 'text-ink-2')}>{r.position === 1 ? '–' : gapText(r.gap)}</td><td className={cn(cell, 'text-ink-2')}>{r.laps}</td></>}
                {race && <>
                  <td className={cell}><span className="flex gap-1">{s.stints.filter((x) => x.driver === d.number).map((x) => <Tyre key={x.stint} compound={x.compound} />)}</span></td>
                  <td className={cn(cell, 'text-right font-semibold')}>{r.points || ''}</td>
                </>}
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="border-t border-line px-3 py-2.5 text-xs text-ink-3">Purple marks the fastest time{quali ? ' in each part' : ''}.</p>
    </div>
  )
}
