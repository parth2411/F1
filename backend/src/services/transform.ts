interface LapRow { driver: number; lap: number; t: number | null; time: number | null }
interface PositionEvent { t: number; driver: number; position: number }

/** Adds each driver's race position at the moment they finished each lap. */
export function positionByLap<L extends LapRow>(laps: L[], events: PositionEvent[]): (L & { position: number | null })[] {
  const byDriver = new Map<number, PositionEvent[]>()
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    if (!byDriver.has(e.driver)) byDriver.set(e.driver, [])
    byDriver.get(e.driver)!.push(e)
  }
  const startOf = new Map(laps.map((l) => [`${l.driver}:${l.lap}`, l.t]))
  return laps.map((l) => {
    const end = startOf.get(`${l.driver}:${l.lap + 1}`) ?? (l.t != null && l.time ? l.t + l.time * 1000 : null)
    // Position messages arrive a moment after the car crosses the line.
    const seen = end == null ? [] : (byDriver.get(l.driver) ?? []).filter((e) => e.t <= end + 3000)
    return { ...l, position: seen.at(-1)?.position ?? null }
  })
}

/** Location rows -> shared time axis plus a flat [x0, y0, x1, y1, ...] list per car. */
export function packFrames(rows: any[], t0: number) {
  const dates = [...new Set(rows.map((r) => r.date as string))].sort()
  const index = new Map(dates.map((d, i) => [d, i]))
  const cars: Record<string, (number | null)[]> = {}
  for (const r of rows) {
    if (!r.x && !r.y) continue // 0,0 means the car sent no position
    const flat = (cars[r.driver_number] ??= new Array(dates.length * 2).fill(null))
    const i = index.get(r.date)!
    flat[i * 2] = r.x
    flat[i * 2 + 1] = r.y
  }
  return { t: dates.map((d) => Date.parse(d) - t0), cars }
}

/** Car samples -> arrays against lap time and distance (integrated from speed), with x/y joined in. */
export function integrateDistance(car: any[], loc: any[], from: number, to: number) {
  const raw = car.map((r) => ({ ...r, ms: Date.parse(r.date) })).sort((a, b) => a.ms - b.ms)
  // Samples never land exactly on the line, so add one at each lap edge.
  const edge = (ms: number) => {
    const after = raw.findIndex((r) => r.ms >= ms)
    if (after < 1 || raw[after].ms === ms) return []
    const [a, b] = [raw[after - 1], raw[after]]
    return [{ ...a, ms, speed: a.speed + ((b.speed - a.speed) * (ms - a.ms)) / (b.ms - a.ms) }]
  }
  const c = [...raw, ...edge(from), ...edge(to)].sort((a, b) => a.ms - b.ms)
  const l = loc.map((r) => ({ ...r, ms: Date.parse(r.date) })).filter((r) => r.x || r.y).sort((a, b) => a.ms - b.ms)
  const out = { t: [] as number[], d: [] as number[], speed: [] as number[], throttle: [] as number[], brake: [] as number[], gear: [] as number[], rpm: [] as number[], x: [] as (number | null)[], y: [] as (number | null)[] }
  let dist = 0
  let prev: any = null
  let li = 0
  for (const s of c) {
    if (s.ms >= from && s.ms <= to) {
      const speed = s.speed ?? prev?.speed ?? 0
      const since = prev ? Math.max(prev.ms, from) : from
      dist += (((prev?.speed ?? speed) + speed) / 2 / 3.6) * ((s.ms - since) / 1000)
      while (li < l.length - 1 && l[li + 1].ms <= s.ms) li++
      const a = l[li]
      const b = l[li + 1] ?? a
      const f = a && b.ms > a.ms ? Math.min(1, Math.max(0, (s.ms - a.ms) / (b.ms - a.ms))) : 0
      out.t.push(s.ms - from)
      out.d.push(Math.round(dist * 10) / 10)
      out.speed.push(Math.round(speed))
      out.throttle.push(Math.min(100, s.throttle ?? 0))
      out.brake.push(s.brake ?? 0)
      out.gear.push(s.n_gear ?? 0)
      out.rpm.push(s.rpm ?? 0)
      out.x.push(a ? Math.round(a.x + (b.x - a.x) * f) : null)
      out.y.push(a ? Math.round(a.y + (b.y - a.y) * f) : null)
    }
    prev = s
  }
  return out
}
