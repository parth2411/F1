import type { Control, Driver, Lap, SessionData, Telemetry } from './api'

export const lapTime = (s: number | null | undefined) => {
  if (s == null) return '–'
  const ms = Math.round(s * 1000)
  const m = Math.floor(ms / 60000)
  const rest = ((ms % 60000) / 1000).toFixed(3)
  return m ? `${m}:${rest.padStart(6, '0')}` : rest
}

export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
}

export const gapText = (g: unknown) => (typeof g === 'number' ? (g === 0 ? 'Leader' : `+${g.toFixed(3)}`) : typeof g === 'string' ? g.toLowerCase() : '–')

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const PANEL = luminance('#13242B')

/** Lightens a team colour until it reaches 3:1 against the panel. */
export function visible(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#8DA3AB'
  let c = hex
  while ((luminance(c) + 0.05) / (PANEL + 0.05) < 3) {
    c = '#' + [1, 3, 5].map((i) => Math.min(255, Math.ceil(parseInt(c.slice(i, i + 2), 16) * 0.85 + 255 * 0.15)).toString(16).padStart(2, '0')).join('')
  }
  return c
}

/** Teammates share a colour, so the higher car number is always drawn dashed. */
export const isSecondCar = (d: Driver, all: Driver[]) => all.some((o) => o.team === d.team && o.number < d.number)

export const COMPOUND: Record<string, { letter: string; color: string }> = {
  SOFT: { letter: 'S', color: '#FF6257' },
  MEDIUM: { letter: 'M', color: '#FFD12E' },
  HARD: { letter: 'H', color: '#EDF3F4' },
  INTERMEDIATE: { letter: 'I', color: '#45D98A' },
  WET: { letter: 'W', color: '#5AA9FF' },
}

/** Index of the last item whose time is <= t, or -1. Items must be sorted by time. */
export function lastBefore<T>(items: T[], t: number, time: (item: T) => number): number {
  let lo = 0
  let hi = items.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (time(items[mid]) <= t) lo = mid + 1
    else hi = mid
  }
  return lo - 1
}

export type Status = 'clear' | 'yellow' | 'vsc' | 'sc' | 'red' | 'finished'
export const STATUS: Record<Status, { label: string; color: string }> = {
  clear: { label: 'Track clear', color: '#45D98A' },
  yellow: { label: 'Yellow flag', color: '#FFD12E' },
  vsc: { label: 'Virtual safety car', color: '#FFD12E' },
  sc: { label: 'Safety car', color: '#FFA53D' },
  red: { label: 'Red flag', color: '#FF6257' },
  finished: { label: 'Chequered flag', color: '#EDF3F4' },
}

/** Whole-track status changes, read from race control messages. */
export function trackStatus(control: Control[]): { t: number; status: Status }[] {
  const out: { t: number; status: Status }[] = [{ t: -Infinity, status: 'clear' }]
  for (const c of control) {
    const m = c.message.toUpperCase()
    let status: Status | null = null
    if (c.flag === 'CHEQUERED') status = 'finished'
    else if (c.flag === 'RED') status = 'red'
    else if (/(VSC|VIRTUAL SAFETY CAR) DEPLOYED/.test(m)) status = 'vsc'
    else if (/SAFETY CAR DEPLOYED/.test(m)) status = 'sc'
    else if (c.scope === 'Track' && /YELLOW/.test(c.flag ?? '')) status = 'yellow'
    else if (c.scope === 'Track' && /GREEN|CLEAR/.test(c.flag ?? '')) status = 'clear'
    if (status && status !== out[out.length - 1].status) out.push({ t: c.t, status })
  }
  return out
}

export const bestLap = (laps: Lap[], driver: number) =>
  laps.reduce<Lap | null>((best, l) => (l.driver === driver && l.time && (!best?.time || l.time < best.time) ? l : best), null)

/** Drivers in finishing order; unclassified cars last. */
export function classified(s: SessionData): Driver[] {
  const pos = new Map(s.results.map((r) => [r.driver, r.position ?? 99]))
  return [...s.drivers].sort((a, b) => (pos.get(a.number) ?? 99) - (pos.get(b.number) ?? 99))
}

// ---------- Geometry ----------

const SIZE = 1000
const PAD = 60

/** Rotates a circuit upright and fits it into a 1000-unit box. Cars use the same transform. */
export function projector(o: { x: number[]; y: number[]; rotation: number }) {
  const a = (o.rotation * Math.PI) / 180
  const rot = (x: number, y: number) => [x * Math.cos(a) - y * Math.sin(a), -(x * Math.sin(a) + y * Math.cos(a))]
  const pts = o.x.map((x, i) => rot(x, o.y[i]))
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const w = Math.max(...xs) - minX
  const h = Math.max(...ys) - minY
  const k = (SIZE - PAD * 2) / Math.max(w, h)
  const project = (x: number, y: number): [number, number] => {
    const [rx, ry] = rot(x, y)
    return [(rx - minX) * k + PAD, (ry - minY) * k + PAD]
  }
  return { project, width: w * k + PAD * 2, height: h * k + PAD * 2 }
}

export const toPath = (pts: [number, number][], close = true) =>
  pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + (close ? 'Z' : '')

// ---------- Telemetry comparison ----------

/** Reads `values` at each target distance by linear interpolation. */
export function resample(d: number[], values: number[], at: number[]): number[] {
  let i = 0
  return at.map((x) => {
    while (i < d.length - 2 && d[i + 1] < x) i++
    const span = d[i + 1] - d[i]
    const f = span > 0 ? Math.min(1, Math.max(0, (x - d[i]) / span)) : 0
    return values[i] + (values[i + 1] - values[i]) * f
  })
}

/**
 * Puts two laps on one distance axis, scaling B to A's length because integrated distances differ slightly.
 * shortcut: only the lap ends are aligned, so the gap can wobble by about 0.1 s in slow corners; align per corner if that matters.
 */
export function compareLaps(a: Telemetry, b: Telemetry, lapA: number, lapB: number, points = 400) {
  const length = a.d[a.d.length - 1]
  const scale = length / b.d[b.d.length - 1]
  const dist = Array.from({ length: points }, (_, i) => (length * i) / (points - 1))
  const read = (tel: Telemetry, k: number, lap: number) => {
    const d = tel.d.map((v) => v * k)
    // Stretch time so the last sample is the official lap time.
    const f = (lap * 1000) / tel.t[tel.t.length - 1]
    const on = (v: number[]) => resample(d, v, dist)
    return { time: on(tel.t.map((t) => (t * f) / 1000)), speed: on(tel.speed), throttle: on(tel.throttle), brake: on(tel.brake), gear: on(tel.gear).map(Math.round) }
  }
  const A = read(a, 1, lapA)
  const B = read(b, scale, lapB)
  return { dist, a: A, b: B, delta: B.time.map((t, i) => t - A.time[i]) }
}
