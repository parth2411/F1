'use client'

import { useMemo, useState } from 'react'
import LineChart, { Key, type Series } from '@/components/common/LineChart'
import { Empty, ErrorNotice, Skeleton } from '@/components/common/Notice'
import { useCircuit, useTelemetry } from '@/lib/api'
import { bestLap, compareLaps, lapTime, projector, resample, visible } from '@/lib/f1'
import type { View } from './types'

const SECTIONS = 24

export default function Telemetry({ s, order, selected }: View) {
  const timed = useMemo(() => order.filter((d) => bestLap(s.laps, d.number)), [order, s])
  const start = [...selected.map((n) => timed.find((d) => d.number === n)).filter((d) => !!d), ...timed]
  const [pick, setPick] = useState(() => [start[0], start.find((d) => d !== start[0])].map((d) => ({ driver: d?.number, lap: d && bestLap(s.laps, d.number)!.lap })))
  const [hover, setHover] = useState<number | null>(null)
  const qa = useTelemetry(s.info.key, pick[0].driver, pick[0].lap)
  const qb = useTelemetry(s.info.key, pick[1].driver, pick[1].lap)
  const circuit = useCircuit(s.info.circuit_key, s.info.year)

  const lapOf = (i: number) => s.laps.find((l) => l.driver === pick[i].driver && l.lap === pick[i].lap)
  const who = pick.map((p) => s.drivers.find((d) => d.number === p.driver))
  const ta = lapOf(0)?.time
  const tb = lapOf(1)?.time
  const usable = (qa.data?.t.length ?? 0) > 20 && (qb.data?.t.length ?? 0) > 20
  const cmp = useMemo(() => (usable && ta && tb ? compareLaps(qa.data!, qb.data!, ta, tb) : null), [usable, qa.data, qb.data, ta, tb])

  if (timed.length < 2) return <Empty>At least two drivers need a timed lap before laps can be compared.</Empty>

  const colorA = visible(who[0]!.color)
  const colorB = visible(who[1]!.color) === colorA ? '#EDF3F4' : visible(who[1]!.color)
  const colors = [colorA, colorB]
  const same = pick[0].driver === pick[1].driver
  const names = who.map((d, i) => (same ? `${d!.code} L${pick[i].lap}` : d!.code))
  const pair = (k: 'speed' | 'throttle' | 'brake' | 'gear'): Series[] => [
    { id: 'a', label: names[0], color: colorA, values: cmp!.a[k] }, { id: 'b', label: names[1], color: colorB, values: cmp!.b[k] },
  ]
  const shared = cmp && { x: cmp.dist, hover, onHover: setHover, xFormat: (v: number | string) => `${(Number(v) / 1000).toFixed(1)} km` }

  // Track map: each section takes the colour of whoever was quicker through it.
  const map = (() => {
    const xs = qa.data?.x
    if (!cmp || !xs || xs.some((v) => v == null)) return null
    const x = resample(qa.data!.d, xs as number[], cmp.dist)
    const y = resample(qa.data!.d, qa.data!.y as number[], cmp.dist)
    const p = projector({ x, y, rotation: circuit.data?.rotation ?? 0 })
    const pts = x.map((v, i) => p.project(v, y[i]))
    const n = pts.length - 1
    const parts = Array.from({ length: SECTIONS }, (_, k) => {
      const from = Math.round((k * n) / SECTIONS)
      const to = Math.round(((k + 1) * n) / SECTIONS)
      return { a: cmp.delta[to] - cmp.delta[from] >= 0, d: 'M' + pts.slice(from, to + 1).map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L') }
    })
    return { ...p, parts, pts, won: parts.filter((q) => q.a).length }
  })()

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-x-8 gap-y-3">
        {pick.map((p, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <Key color={colors[i]} />
            <select aria-label={`Driver ${i + 1}`} value={p.driver} onChange={(e) => {
              const driver = Number(e.target.value)
              setPick(pick.map((q, j) => (j === i ? { driver, lap: bestLap(s.laps, driver)!.lap } : q)))
            }}>{timed.map((d) => <option key={d.number} value={d.number}>{d.name}</option>)}</select>
            <select aria-label={`Lap for driver ${i + 1}`} value={p.lap} onChange={(e) => setPick(pick.map((q, j) => (j === i ? { ...q, lap: Number(e.target.value) } : q)))}>
              {s.laps.filter((l) => l.driver === p.driver && l.time && l.t != null).map((l) => <option key={l.lap} value={l.lap}>Lap {l.lap}, {lapTime(l.time)}{l.lap === bestLap(s.laps, p.driver!)!.lap ? ' (best)' : ''}</option>)}
            </select>
          </div>
        ))}
      </div>

      {qa.error || qb.error ? <ErrorNotice error={(qa.error ?? qb.error)!} retry={() => { qa.refetch(); qb.refetch() }} />
        : qa.isLoading || qb.isLoading ? <Skeleton className="h-[40rem]" label="Loading telemetry" />
        : !cmp ? <Empty>The cars sent too little data on one of these laps. Choose another lap.</Empty> : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <section className="panel space-y-4">
            <Chart title="Speed" unit="km/h"><LineChart label="Speed over the lap" series={pair('speed')} height={240} format={(v) => String(Math.round(v))} xAxis={false} {...shared!} /></Chart>
            <Chart title={`Gap to ${names[0]}`} unit={`seconds; above zero, ${names[1]} is behind`}>
              <LineChart label={`Time gap of ${names[1]} to ${names[0]}`} series={[{ id: 'd', label: names[1], color: colorB, values: cmp.delta }]} height={130} zero domain={[Math.min(0, ...cmp.delta) - 0.02, Math.max(0, ...cmp.delta) + 0.02]} format={(v) => (v > 0 ? '+' : '') + v.toFixed(2)} xAxis={false} {...shared!} />
            </Chart>
            <Chart title="Throttle" unit="%"><LineChart label="Throttle over the lap" series={pair('throttle')} height={100} domain={[0, 100]} ticks={[0, 100]} format={(v) => String(Math.round(v))} xAxis={false} {...shared!} /></Chart>
            <Chart title="Brake" unit="on or off"><LineChart label="Brake over the lap" series={pair('brake')} height={70} domain={[0, 100]} ticks={[0, 100]} format={(v) => (v >= 50 ? 'On' : 'Off')} xAxis={false} {...shared!} /></Chart>
            <Chart title="Gear"><LineChart label="Gear over the lap" series={pair('gear')} height={130} domain={[0, 8]} ticks={[2, 4, 6, 8]} format={(v) => String(v)} {...shared!} /></Chart>
          </section>
          <section className="panel xl:sticky xl:top-4">
            <h2>Who was quicker where</h2>
            {map ? (
              <>
                <p className="mt-1 text-sm text-ink-2">{names[0]} won {map.won} of {SECTIONS} equal sections, {names[1]} won {SECTIONS - map.won}.</p>
                <svg viewBox={`0 0 ${map.width} ${map.height}`} className="my-3 max-h-80 w-full" role="img" aria-label="Circuit coloured by the quicker driver in each section">
                  {map.parts.map((q, i) => <path key={i} d={q.d} fill="none" stroke={q.a ? colorA : colorB} strokeWidth={14} strokeLinecap="butt" strokeLinejoin="round" />)}
                  {hover != null && <circle cx={map.pts[hover][0]} cy={map.pts[hover][1]} r={17} fill="#EDF3F4" stroke="#0C171C" strokeWidth={5} />}
                </svg>
              </>
            ) : <Empty>No position data for this lap.</Empty>}
            <table className="w-full text-sm">
              <thead><tr><th className="pb-2" />{names.map((n, i) => <th key={i} className="pb-2 !text-right"><span className="inline-flex items-center gap-1.5"><Key color={colors[i]} />{n}</span></th>)}</tr></thead>
              <tbody>
                {([['Lap time', 'time'], ['Sector 1', 's1'], ['Sector 2', 's2'], ['Sector 3', 's3']] as const).map(([label, k]) => {
                  const v = [lapOf(0)?.[k], lapOf(1)?.[k]]
                  return <tr key={k} className="border-t border-line"><td className="py-2 text-ink-2">{label}</td>{v.map((x, i) => <td key={i} className={`text-right ${x != null && x < (v[1 - i] ?? Infinity) ? 'font-semibold text-ink' : 'text-ink-3'}`}>{lapTime(x)}</td>)}</tr>
                })}
                <tr className="border-t border-line"><td className="py-2 text-ink-2">Top speed</td>{[cmp.a, cmp.b].map((x, i) => <td key={i} className="text-right">{Math.round(Math.max(...x.speed))} km/h</td>)}</tr>
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  )
}

const Chart = ({ title, unit, children }: { title: string; unit?: string; children: React.ReactNode }) => (
  <div><h3 className="mb-1 text-sm font-semibold">{title}{unit && <span className="ml-1.5 font-normal text-ink-3">{unit}</span>}</h3>{children}</div>
)
