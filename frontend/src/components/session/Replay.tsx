'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pause, Play } from 'lucide-react'
import { ErrorNotice, Skeleton } from '@/components/common/Notice'
import { api, useCircuit, useIntervals, type Frames, type Interval, type Lap } from '@/lib/api'
import { bestLap, clock as clockText, gapText, lapTime, lastBefore, projector, STATUS, toPath, trackStatus, visible } from '@/lib/f1'
import { cn } from '@/lib/utils'
import Tyre from './Tyre'
import type { View } from './types'

const CHUNK = 5 * 60_000 // must match CHUNK_MS in the backend
const SPEEDS = [1, 5, 10, 30]
const ROW = 27

function group<T>(items: T[], id: (x: T) => number): Map<number, T[]> {
  const m = new Map<number, T[]>()
  for (const x of items) m.get(id(x))?.push(x) ?? m.set(id(x), [x])
  return m
}

export default function Replay({ s, selected, toggle }: View) {
  const { info } = s
  const qc = useQueryClient()
  const circuit = useCircuit(info.circuit_key, info.year)
  const intervals = useIntervals(info.key, info.is_race)
  const startAt = info.is_race ? 25_000 : 0

  const t = useRef(startAt)
  const [now, setNow] = useState(startAt)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(10)
  const [mode, setMode] = useState<'gap' | 'interval'>('gap')
  const [waiting, setWaiting] = useState(true)
  const [failed, setFailed] = useState<Error | null>(null)
  const chunks = useRef(new Map<number, Frames | 'loading' | 'failed'>())
  const cars = useRef(new Map<number, SVGGElement>())

  // Data indexed once per session so each tick is only a few binary searches.
  const data = useMemo(() => {
    const laps = group(s.laps.filter((l): l is Lap & { t: number } => l.t != null).sort((a, b) => a.t - b.t), (l) => l.driver)
    const lastLap = Math.max(0, ...s.laps.map((l) => l.lap))
    return {
      laps, lastLap, status: trackStatus(s.control),
      positions: group([...s.positions].sort((a, b) => a[0] - b[0]), (p) => p[1]),
      stints: group(s.stints, (x) => x.driver), pits: group(s.pits, (x) => x.driver),
      result: new Map(s.results.map((r) => [r.driver, r])),
      lapStarts: Array.from({ length: lastLap }, (_, i) => Math.min(...s.laps.filter((l) => l.lap === i + 1 && l.t != null).map((l) => l.t!))),
    }
  }, [s])
  const gaps = useMemo(() => group([...(intervals.data ?? [])].sort((a, b) => a[0] - b[0]), (x: Interval) => x[1]), [intervals.data])
  const track = useMemo(() => (circuit.data ? projector(circuit.data) : null), [circuit.data])

  const load = useCallback((i: number) => {
    if (i * CHUNK >= info.duration || chunks.current.has(i)) return
    chunks.current.set(i, 'loading')
    const path = `/f1/session/${info.key}/frames/${i}`
    qc.fetchQuery({ queryKey: [path], queryFn: () => api<Frames>(path), staleTime: Infinity })
      .then((f) => chunks.current.set(i, f))
      .catch((e) => { chunks.current.set(i, 'failed'); setFailed(e) })
  }, [info.duration, info.key, qc])

  useEffect(() => {
    if (!track) return
    let raf = 0
    let last = performance.now()
    let lastTick = 0
    let drawn = ''
    const frame = (ts: number) => {
      const dt = Math.min(ts - last, 100)
      last = ts
      const i = Math.floor(t.current / CHUNK)
      const c = chunks.current.get(i)
      load(i)
      const ready = typeof c === 'object'
      setWaiting(!ready && c !== 'failed')
      if (ready) {
        if (t.current % CHUNK > CHUNK / 4 || playing) load(i + 1)
        if (playing) t.current = Math.min(t.current + dt * speed, info.duration - 1)
        const stamp = `${i}:${t.current}`
        if (stamp !== drawn) draw(c, t.current)
        drawn = stamp
      }
      if (ts - lastTick > 200) {
        lastTick = ts
        setNow(t.current)
        if (playing && t.current >= info.duration - 1) setPlaying(false)
      }
      raf = requestAnimationFrame(frame)
    }
    const draw = (c: Frames, at: number) => {
      const k = lastBefore(c.t, at, (x) => x)
      const a = Math.max(0, k)
      const b = Math.min(c.t.length - 1, a + 1)
      const f = c.t[b] > c.t[a] ? Math.min(1, Math.max(0, (at - c.t[a]) / (c.t[b] - c.t[a]))) : 0
      cars.current.forEach((el, n) => {
        const xy = c.cars[n]
        const ax = xy?.[a * 2] ?? xy?.[b * 2]
        const ay = xy?.[a * 2 + 1] ?? xy?.[b * 2 + 1]
        if (ax == null || ay == null) { el.style.visibility = 'hidden'; return }
        const [x, y] = track.project(ax + ((xy[b * 2] ?? ax) - ax) * f, ay + ((xy[b * 2 + 1] ?? ay) - ay) * f)
        el.style.visibility = 'visible'
        el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`)
      })
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [track, playing, speed, info.duration, load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest('button, a, select, textarea, input:not([type=range]), [role=tab]')) return
      e.preventDefault()
      setPlaying((p) => !p)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const seek = (ms: number) => {
    t.current = Math.min(Math.max(0, ms), info.duration - 1)
    setNow(t.current)
  }
  const retry = () => {
    chunks.current.forEach((v, k) => v === 'failed' && chunks.current.delete(k))
    setFailed(null)
  }

  // ---- Timing tower at `now` ----
  const rows = s.drivers.map((d) => {
    const pos = data.positions.get(d.number) ?? []
    const laps = data.laps.get(d.number) ?? []
    const li = lastBefore(laps, now, (l) => l.t)
    const lap = laps[li]?.lap ?? 0
    const g = gaps.get(d.number) ?? []
    const gi = g[lastBefore(g, now, (x) => x[0])]
    const stint = data.stints.get(d.number)?.find((x) => lap >= x.from && lap <= x.to) ?? data.stints.get(d.number)?.[0]
    const result = data.result.get(d.number)
    const final = laps[laps.length - 1]
    const out = result?.status === 'DNS' || (result?.status === 'DNF' && (!final || now > final.t + (final.time ?? 60) * 1000))
    const inPit = info.is_race && (data.pits.get(d.number) ?? []).some((p) => now >= p.t && now <= p.t + (p.lane ?? 25) * 1000)
    const best = bestLap(laps.filter((l) => l.time && l.t + l.time * 1000 <= now), d.number)
    const p = pos[lastBefore(pos, now, (x) => x[0])]?.[2] ?? pos[0]?.[2] ?? 99
    return {
      d, out, p, lap, best: best?.time ?? null,
      tyre: stint && { compound: stint.compound, age: Math.max(0, stint.age + lap - stint.from) },
      text: out ? 'Out' : inPit ? 'In pit' : !info.is_race ? lapTime(best?.time) : gapText(p === 1 ? 0 : gi?.[mode === 'gap' ? 2 : 3]),
    }
  }).sort((a, b) => Number(a.out) - Number(b.out) || a.p - b.p)
  const rank = new Map(rows.map((r, i) => [r.d.number, i]))
  const overall = Math.min(...rows.map((r) => r.best ?? Infinity))

  const leaderLap = Math.max(1, ...rows.map((r) => r.lap))
  const status = STATUS[data.status[lastBefore(data.status, now, (x) => x.t)].status]
  const weather = s.weather[Math.max(0, lastBefore(s.weather, now, (w) => w.t))]
  const feed = s.control.slice(0, lastBefore(s.control, now, (c) => c.t) + 1).filter((c) => c.flag !== 'BLUE').slice(-4).reverse()

  if (circuit.error) return <ErrorNotice error={circuit.error} retry={() => circuit.refetch()} />
  if (circuit.isLoading) return <Skeleton className="h-[36rem]" label="Loading circuit" />

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="order-1 min-w-0 lg:order-2">
        <div className="panel">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
            <p className="flex items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 rounded-full transition-colors" style={{ background: status.color }} />{status.label}</p>
            {weather && <p className="text-ink-2">Air {weather.air}°, track {weather.track}°, wind {weather.wind} m/s{weather.rain ? ', rain' : ''}</p>}
          </div>

          {track && circuit.data ? (
            <div className="relative">
              <svg viewBox={`0 0 ${track.width} ${track.height}`} className="mx-auto my-3 block max-h-[34rem] w-full" role="img" aria-label={`Car positions on ${info.circuit}`}>
                <path d={toPath(circuit.data.x.map((x, i) => track.project(x, circuit.data!.y[i])))} pathLength={1} fill="none" stroke={status.label === 'Track clear' ? '#38545F' : status.color} strokeWidth={14} strokeLinejoin="round" className="draw transition-[stroke] duration-300" />
                {circuit.data.corners.map((c) => {
                  const a = ((c.angle + circuit.data!.rotation) * Math.PI) / 180
                  const [x, y] = track.project(c.x, c.y)
                  return <text key={c.label} x={x + Math.cos(a) * 30} y={y - Math.sin(a) * 30 + 5} textAnchor="middle" className="fill-ink-3 text-[15px] max-sm:hidden">{c.label}</text>
                })}
                <g className={cn('arrive transition-opacity duration-200', waiting && 'opacity-30')}>
                  {[...rows].reverse().sort((a, b) => Number(selected.includes(a.d.number)) - Number(selected.includes(b.d.number))).map(({ d, out }) => {
                    const on = selected.includes(d.number)
                    return (
                      <g key={d.number} ref={(el) => { el ? cars.current.set(d.number, el) : cars.current.delete(d.number) }} style={{ visibility: 'hidden' }}>
                        <g className={cn('cursor-pointer transition-opacity max-sm:scale-[2]', out && 'pointer-events-none opacity-0')} onClick={() => toggle(d.number)}>
                          <title>{d.name}</title>
                          <circle r={18} fill="transparent" />
                          <circle r={on ? 11 : 8} fill={visible(d.color)} stroke={on ? '#EDF3F4' : '#0C171C'} strokeWidth={on ? 3 : 2} />
                          {on && <text x={17} y={6} className="fill-ink text-[19px] font-bold [paint-order:stroke]" stroke="#13242B" strokeWidth={5}>{d.code}</text>}
                        </g>
                      </g>
                    )
                  })}
                </g>
              </svg>
              {waiting && !failed && <p role="status" className="absolute bottom-2 left-0 text-xs text-ink-2">Loading car positions…</p>}
            </div>
          ) : <p className="py-16 text-center text-sm text-ink-2">No map is published for this circuit yet. The timing tower still follows the clock.</p>}
          {failed && <div className="mb-3"><ErrorNotice error={failed} retry={retry} /></div>}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <button className="btn btn-primary w-24" onClick={() => setPlaying(!playing)} disabled={!track}>
              {playing ? <Pause size={15} fill="currentColor" aria-hidden /> : <Play size={15} fill="currentColor" aria-hidden />}{playing ? 'Pause' : 'Play'}
            </button>
            <div role="group" aria-label="Playback speed" className="flex gap-1">
              {SPEEDS.map((x) => (
                <button key={x} aria-pressed={speed === x} onClick={() => setSpeed(x)}
                  className={cn('h-9 rounded-md px-2.5 text-sm font-medium transition-colors', speed === x ? 'bg-raised text-ink' : 'text-ink-3 hover:text-ink')}>{x}×</button>
              ))}
            </div>
            {info.is_race && data.lastLap > 0 && (
              <label className="flex items-center gap-2 text-sm text-ink-2">
                Lap
                <select value={leaderLap} onChange={(e) => seek(data.lapStarts[Number(e.target.value) - 1])}>
                  {data.lapStarts.map((x, i) => Number.isFinite(x) && <option key={i} value={i + 1}>{i + 1}</option>)}
                </select>
                of {data.lastLap}
              </label>
            )}
            <span className="ml-auto text-sm text-ink-2">{clockText(now)} / {clockText(info.duration)}</span>
          </div>
          <div className="relative mt-3">
            <input type="range" aria-label="Session time" aria-valuetext={`${clockText(now)}, ${status.label}`} min={0} max={info.duration} step={1000} value={now} onChange={(e) => seek(Number(e.target.value))} className="block w-full cursor-pointer" />
            <div aria-hidden className="mx-2 mt-1 flex h-1.5 gap-px overflow-hidden rounded-full">
              {data.status.map((x, i) => {
                const from = Math.max(0, x.t)
                const to = Math.min(info.duration, data.status[i + 1]?.t ?? info.duration)
                return to > from && <span key={i} title={STATUS[x.status].label} style={{ flexGrow: to - from, background: x.status === 'clear' ? '#28424C' : STATUS[x.status].color }} />
              })}
            </div>
          </div>
        </div>

        <section className="mt-5">
          <h2 className="mb-2">Race control</h2>
          {feed.length ? <ul className="text-sm">{feed.map((c) => (
            <li key={`${c.t}${c.message}`} className="flex gap-4 border-t border-line py-2"><span className="w-16 shrink-0 text-ink-3">{c.t < 0 ? 'Before' : clockText(c.t)}</span><span className="text-ink-2">{c.message}</span></li>
          ))}</ul> : <p className="text-sm text-ink-3">No messages yet at this point in the session.</p>}
        </section>
      </div>

      <section className="panel order-2 !p-3 lg:order-1">
        <div className="mb-2 flex h-8 items-center justify-between px-1">
          <h2>{info.is_race ? `Lap ${leaderLap}` : 'Best laps'}</h2>
          {info.is_race && (
            <div role="group" aria-label="Gap display" className="flex rounded-md bg-ground p-0.5 text-xs font-medium">
              {(['gap', 'interval'] as const).map((m) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={cn('h-7 rounded px-2.5 transition-colors', mode === m ? 'bg-raised text-ink' : 'text-ink-3 hover:text-ink')}>{m === 'gap' ? 'To leader' : 'Interval'}</button>)}
            </div>
          )}
        </div>
        <ol className="relative" style={{ height: rows.length * ROW }}>
          {/* Fixed DOM order: rows glide to their new place instead of remounting. */}
          {s.drivers.map((d) => {
            const i = rank.get(d.number)!
            const r = rows[i]
            const on = selected.includes(d.number)
            return (
              <li key={d.number} className="tower-row absolute inset-x-0 transition-transform duration-500 ease-out" style={{ height: ROW, transform: `translateY(${i * ROW}px)` }}>
                <button aria-pressed={on} title={`${d.name}, ${d.team}`} onClick={() => toggle(d.number)}
                  className={cn('grid h-[25px] w-full grid-cols-[1.5rem_0.75rem_2.75rem_2.75rem_1fr] items-center gap-1.5 rounded px-1 text-left text-sm transition-colors', on ? 'bg-raised' : 'hover:bg-raised/60', r.out && 'opacity-45')}>
                  <span className="text-right text-ink-3">{i + 1}</span>
                  <span className="mx-auto h-2.5 w-2.5 rounded-full" style={{ background: visible(d.color) }} />
                  <span className="font-semibold">{d.code}</span>
                  {r.tyre ? <Tyre {...r.tyre} /> : <span />}
                  <span className={cn('truncate text-right', !info.is_race && r.best === overall ? 'font-semibold text-best' : 'text-ink-2')}>{r.text}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
