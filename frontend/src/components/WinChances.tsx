'use client'

import { useState } from 'react'
import LineChart from '@/components/common/LineChart'
import { ErrorNotice, Skeleton } from '@/components/common/Notice'
import { usePrediction } from '@/lib/api'
import { visible } from '@/lib/f1'
import { cn } from '@/lib/utils'

const pct = (v: number) => (v < 0.001 ? '<0.1%' : v < 0.1 ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`)
const gap = (v: number | null) => (v == null ? '–' : v < 0.005 ? 'Fastest' : `+${v.toFixed(2)}%`)

export default function WinChances({ year, meeting }: { year: number; meeting: number }) {
  const q = usePrediction(year, meeting)
  const [stage, setStage] = useState<number | null>(null)
  if (q.error && !q.data) return <ErrorNotice error={q.error} retry={() => q.refetch()} />
  if (!q.data) return <Skeleton className="h-[34rem]" label="Working out win chances" />
  const p = q.data
  const last = p.stages.length - 1
  const at = Math.min(stage ?? last, last)
  const rows = p.drivers.filter((d) => d.chances[at] != null).sort((a, b) => b.chances[at]! - a.chances[at]!)
  const top = p.drivers.slice(0, 6)
  const max = rows[0].chances[at]!
  const winner = p.drivers.find((d) => d.code === p.winner)
  const said = winner?.chances[at]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <p className="max-w-[70ch] text-sm text-ink-2">
          {winner ? `${winner.name} won. ${said == null ? '' : `At this point the model gave ${pct(said)}.`}`
            : p.weather.state === 'ready' ? `Forecast for the start: ${Math.round(p.weather.rain * 100)}% chance of rain, ${Math.round(p.weather.temperature)}°. Included in these numbers.`
            : p.weather.state === 'too_early' ? 'The rain forecast joins 15 days before the race.' : 'The rain forecast is not available right now, so these numbers assume a dry race.'}
          {p.lineup_from && ` Drivers and teams are taken from the ${p.lineup_from} until this weekend starts.`}
        </p>
        {last > 0 && (
          <label className="flex items-center gap-2 text-sm text-ink-2">
            Show
            <select value={at} onChange={(e) => setStage(Number(e.target.value))}>{p.stages.map((s, i) => <option key={s} value={i}>{s}</option>)}</select>
          </label>
        )}
      </div>

      <div className={cn('grid items-start gap-4', last > 0 && 'xl:grid-cols-[minmax(0,1fr)_26rem]')}>
        <section className="panel overflow-x-auto">
          <h2 className="mb-3">Chance of winning the race</h2>
          <table className="w-full text-sm sm:min-w-[40rem]">
            <thead><tr className="[&>th]:pb-2"><th>Driver</th><th className="w-1/2 sm:w-[34%]">Win chance</th><th className="max-sm:hidden" title="Average finish in recent races, newest counting most">Recent finish</th><th className="max-sm:hidden" title="How far the car has been from the front in recent qualifying">Car pace</th><th className="max-sm:hidden">Practice</th><th className="!text-right">Grid</th></tr></thead>
            <tbody>
              {rows.map((d) => {
                const v = d.chances[at]!
                const before = at > 0 ? d.chances[at - 1] : null
                const change = before == null ? 0 : Math.round((v - before) * 100)
                return (
                  <tr key={d.code} className="border-t border-line">
                    <td className="py-2 pr-3"><span className="font-medium">{d.name}</span> <span className="text-xs text-ink-3 max-sm:hidden">{d.team}</span></td>
                    <td className="sm:pr-6">
                      <span className="flex items-center gap-2.5">
                        <span className="h-3 flex-1"><span className="block h-full origin-left rounded-r transition-transform duration-500 ease-out" style={{ background: visible(d.color), transform: `scaleX(${Math.max(0.004, v / max)})` }} /></span>
                        <span className="w-12 text-right font-semibold">{pct(v)}</span>
                        <span className={cn('w-9 text-xs', change > 0 ? 'text-gain' : 'text-stop')}>{change ? `${change > 0 ? '+' : '−'}${Math.abs(change)}` : ''}</span>
                      </span>
                    </td>
                    <td className="text-ink-2 max-sm:hidden">P{d.form.toFixed(1)}</td><td className="text-ink-2 max-sm:hidden">{gap(d.carGap)}</td><td className="text-ink-2 max-sm:hidden">{gap(d.practiceGap)}</td><td className="text-right text-ink-2">{d.grid ?? '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {last > 0 && <p className="mt-3 text-xs text-ink-3">The small number is the change in points since the previous session. Practice and grid show the latest known values.</p>}
        </section>
        {last > 0 && (
          <section className="panel">
            <h2>Through the weekend</h2>
            <p className="mb-3 mt-1 text-sm text-ink-2">How the six favourites moved after each session.</p>
            <LineChart label="Win chance after each session" height={300} endLabels zero={false} domain={[0, Math.min(1, Math.max(...top.flatMap((d) => d.chances.map((c) => c ?? 0))) * 1.1)]}
              series={top.map((d) => ({ id: d.code, label: d.code, color: visible(d.color), dashed: top.some((o) => o.team === d.team && o.code < d.code), values: d.chances }))}
              x={p.stages} format={pct} tickFormat={(v) => `${Math.round(v * 100)}%`} xFormat={(s) => String(s).replace('Before the weekend', 'Before').replace('After ', '').replace('practice ', 'FP').replace('sprint qualifying', 'SQ').replace('sprint shootout', 'SQ').replace('qualifying', 'Quali')} />
          </section>
        )}
      </div>

      <section className="max-w-[72ch] text-sm text-ink-2">
        <h2 className="mb-2 text-ink">How this works</h2>
        <p>The model weighs recent finishes, the team&apos;s recent results and qualifying pace, then adds practice pace and the starting grid as the weekend goes on. Newer races count more. It was fitted on 2023 to 2025. On the 23 races of 2026, which it had not seen, its favourite won 5 times before the weekend, 9 after practice and 15 after qualifying.</p>
        <p className="mt-2">Rain is a mild assumption: wet races narrow the gaps slightly, because too few have been run to measure the effect. The model does not know about upgrades, penalties announced later, or how well a car suits a circuit.</p>
      </section>
    </div>
  )
}
