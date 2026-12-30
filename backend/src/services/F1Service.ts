import { cached, circuitInfo, FOREVER, jolpica, MINUTE, openf1, openMeteo, UpstreamError } from './upstream'
import type { Weekend } from './winModel'
import { integrateDistance, packFrames, positionByLap } from './transform'

export const FIRST_YEAR = 2023 // OpenF1 coverage starts here
export const CHUNK_MS = 5 * MINUTE

/** Finished sessions never change; anything recent is refreshed often. */
const lifeAfter = (dateEnd: string) => (Date.now() - Date.parse(dateEnd) > 6 * 60 * MINUTE ? FOREVER : MINUTE)

// ---------- Season ----------

export function getSeason(year: number) {
  return cached(`season:${year}`, 10 * MINUTE, async () => {
    const [meetings, sessions] = await Promise.all([openf1(`meetings?year=${year}`), openf1(`sessions?year=${year}`)])
    let round = 0
    return meetings
      .filter((m) => !/testing/i.test(m.meeting_name))
      .sort((a, b) => a.date_start.localeCompare(b.date_start))
      .map((m) => ({
        key: m.meeting_key as number,
        round: m.is_cancelled ? null : ++round,
        name: m.meeting_name as string,
        location: m.location as string,
        country: m.country_name as string,
        circuit: m.circuit_short_name as string,
        circuit_key: m.circuit_key as number,
        start: m.date_start as string,
        end: m.date_end as string,
        cancelled: !!m.is_cancelled,
        sessions: sessions
          .filter((s) => s.meeting_key === m.meeting_key && !s.is_cancelled)
          .sort((a, b) => a.date_start.localeCompare(b.date_start))
          .map((s) => ({
            key: s.session_key as number,
            name: s.session_name as string,
            type: s.session_type as string,
            start: s.date_start as string,
            end: s.date_end as string,
          })),
      }))
  })
}

/** The newest season with a finished race, plus the next session on the calendar. */
export async function getCurrent() {
  const thisYear = new Date().getFullYear()
  const now = Date.now()
  const [prev, cur, next] = await Promise.all([getSeason(thisYear - 1), getSeason(thisYear), getSeason(thisYear + 1).catch(() => [])])
  const finished = (season: typeof cur) =>
    season.flatMap((m) => m.sessions.map((s) => ({ ...s, meeting: m.name }))).filter((s) => Date.parse(s.end) + 30 * MINUTE < now)
  const racesIn = (season: typeof cur) => finished(season).filter((s) => s.name === 'Race')
  const year = racesIn(cur).length ? thisYear : thisYear - 1
  const latest = racesIn(cur).pop() ?? racesIn(prev).pop() ?? null
  const upcoming = [...cur, ...next].flatMap((m) =>
    m.sessions.filter((s) => Date.parse(s.end) > now).map((s) => ({ ...s, meeting: m.name, location: m.location, meeting_key: m.key, year: Number(s.start.slice(0, 4)) })))
  return { year, latest, next: upcoming[0] ?? null, years: range(FIRST_YEAR, next.length ? thisYear + 1 : thisYear).reverse() }
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

async function jolpicaPages(path: string): Promise<any[]> {
  const first = await jolpica(`${path}?limit=100`)
  if (!first) return []
  const offsets = []
  for (let o = 100; o < Number(first.total); o += 100) offsets.push(o)
  const rest = await Promise.all(offsets.map((o) => jolpica(`${path}?limit=100&offset=${o}`)))
  return [first, ...rest].flatMap((d) => d?.RaceTable?.Races ?? [])
}

export function getChampionship(year: number) {
  return cached(`championship:${year}`, (c: any) => (c.rounds.length && year < new Date().getFullYear() ? FOREVER : 30 * MINUTE), async () => {
    const season = await getSeason(year)
    const lastRace = season.flatMap((m) => m.sessions).filter((s) => s.name === 'Race' && Date.parse(s.end) < Date.now()).pop()
    const [ds, cs, races, sprints, liveries] = await Promise.all([
      jolpica(`${year}/driverstandings.json?limit=100`),
      jolpica(`${year}/constructorstandings.json?limit=100`),
      jolpicaPages(`${year}/results.json`),
      jolpicaPages(`${year}/sprint.json`),
      lastRace ? openf1(`drivers?session_key=${lastRace.key}`) : [],
    ])
    const dRows: any[] = ds?.StandingsTable?.StandingsLists?.[0]?.DriverStandings ?? []
    const cRows: any[] = cs?.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings ?? []

    // A race can be split over two pages, so merge results by round.
    const rounds = new Map<number, { round: number; name: string; country: string; date: string; results: any[]; sprint: any[] }>()
    for (const [list, field] of [[races, 'Results'], [sprints, 'SprintResults']] as const) {
      for (const r of list) {
        const n = Number(r.round)
        if (!rounds.has(n)) rounds.set(n, { round: n, name: r.raceName, country: r.Circuit.Location.country, date: r.date, results: [], sprint: [] })
        rounds.get(n)![field === 'Results' ? 'results' : 'sprint'].push(...(r[field] ?? []))
      }
    }
    const ordered = [...rounds.values()].filter((r) => r.results.length).sort((a, b) => a.round - b.round)

    const color = new Map<string, string>()
    liveries.forEach((l) => l.team_colour && color.set(l.name_acronym, `#${l.team_colour}`))
    const teamColor = new Map<string, string>()
    dRows.forEach((d) => {
      const c = color.get(d.Driver.code)
      const team = d.Constructors.at(-1)?.constructorId
      if (c && team && !teamColor.has(team)) teamColor.set(team, c) // highest-placed driver decides, so a mid-season swap cannot repaint a team
    })

    return {
      rounds: ordered.map((r) => ({
        round: r.round, name: r.name, country: r.country, date: r.date,
        winner: r.results.find((x) => x.position === '1')?.Driver.familyName ?? null,
      })),
      drivers: dRows.map((d) => {
        let total = 0
        const mine = (list: any[]) => list.find((x) => x.Driver.driverId === d.Driver.driverId)
        const byRound = ordered.map((r) => {
          const res = mine(r.results)
          const sprint = mine(r.sprint)
          const points = Number(res?.points ?? 0) + Number(sprint?.points ?? 0)
          total += points
          return { result: (res?.positionText as string) ?? null, points, total }
        })
        const team = d.Constructors.at(-1)
        return {
          code: d.Driver.code ?? d.Driver.familyName.slice(0, 3).toUpperCase(),
          name: `${d.Driver.givenName} ${d.Driver.familyName}`,
          team: team?.name ?? '',
          color: color.get(d.Driver.code) ?? teamColor.get(team?.constructorId) ?? '#8aa0a8',
          position: Number(d.position ?? 0), points: Number(d.points), wins: Number(d.wins), rounds: byRound,
        }
      }),
      constructors: cRows.map((c) => ({
        name: c.Constructor.name, color: teamColor.get(c.Constructor.constructorId) ?? '#8aa0a8',
        position: Number(c.position ?? 0), points: Number(c.points), wins: Number(c.wins),
      })),
    }
  })
}

// ---------- Weekends, for the win-chance model ----------

/** Every weekend of a season with pace gaps, grid, result and rain. Four calls per season. */
export async function getWeekends(year: number): Promise<Weekend[]> {
  const season = (await getSeason(year)).filter((m) => !m.cancelled && m.sessions.length)
  const done = season.flatMap((m) => m.sessions).filter((s) => Date.parse(s.end) < Date.now())
  if (!done.length) return season.map((m) => weekend(m, year, [], [], [], []))
  // Refresh soon after each session ends, so predictions move with the weekend.
  return cached(`weekends2:${year}`, () => {
    const sinceLast = Date.now() - Date.parse(done[done.length - 1].end)
    const next = season.flatMap((m) => m.sessions).find((s) => Date.parse(s.end) > Date.now())
    const untilNext = next ? Date.parse(next.end) + 5 * MINUTE - Date.now() : Infinity
    return sinceLast < 24 * 60 * MINUTE ? 5 * MINUTE : Math.min(24 * 60 * MINUTE, untilNext)
  }, async () => {
    const keys = done.map((s) => s.key)
    const q = `session_key>=${Math.min(...keys)}&session_key<=${Math.max(...keys)}`
    const [results, grids, drivers, rain] = await Promise.all([
      openf1(`session_result?${q}`), openf1(`starting_grid?${q}`), openf1(`drivers?${q}`), openf1(`weather?${q}&rainfall>=1`),
    ])
    return season.map((m) => weekend(m, year, results, grids, drivers, rain))
  })
}

function weekend(m: Awaited<ReturnType<typeof getSeason>>[number], year: number, results: any[], grids: any[], drivers: any[], rain: any[]): Weekend {
  const race = m.sessions.find((s) => s.name === 'Race')
  const who = new Map(drivers.filter((d) => d.meeting_key === m.key).map((d) => [`${d.session_key}:${d.driver_number}`, d]))
  const rows = (key: number) => results.filter((r) => r.session_key === key).flatMap((r) => {
    const d = who.get(`${key}:${r.driver_number}`)
    return d ? [{ ...r, driver: d.name_acronym as string, team: d.team_name as string }] : []
  })
  const sessions = m.sessions.filter((s) => s.type !== 'Race').map((s) => {
    const timed = rows(s.key).map((r) => {
      const laps = [r.duration].flat().filter((x: any) => typeof x === 'number' && x > 0)
      return { driver: r.driver, team: r.team, position: r.position ?? null, best: laps.length ? Math.min(...laps) : null }
    })
    const top = Math.min(...timed.map((t) => t.best ?? Infinity))
    return { key: s.key, name: s.name, start: s.start, end: s.end, entries: timed.map(({ best, ...t }) => ({ ...t, gap: best ? (best / top - 1) * 100 : null })) }
  }).filter((s) => s.entries.length)
  const quali = m.sessions.find((s) => /^qualifying$/i.test(s.name))
  const grid: Record<string, number> = {}
  for (const g of grids) {
    const d = g.session_key === quali?.key && who.get(`${g.session_key}:${g.driver_number}`)
    if (d) grid[d.name_acronym] = g.position
  }
  return {
    key: m.key, year, name: m.name, circuitKey: m.circuit_key, start: race?.start ?? m.end, sessions, grid,
    people: Object.fromEntries([...who.values()].map((d) => [d.name_acronym, { name: titleCase(d.full_name ?? d.name_acronym), color: `#${d.team_colour || '8aa0a8'}` }])),
    wet: rain.filter((w) => w.session_key === race?.key).length >= 10, // about ten minutes of rain
    result: race ? rows(race.key).map((r) => ({ driver: r.driver, team: r.team, position: r.dnf || r.dns || r.dsq ? null : r.position ?? null })) : [],
  }
}

// ---------- Circuits ----------

export function getCircuit(key: number, year: number) {
  return cached(`circuit:${key}:${year}`, (c) => (c ? FOREVER : 60 * MINUTE), async () => {
    const c = await circuitInfo(key, year)
    if (!c?.x?.length) return outlineFromLap(key, year)
    return {
      rotation: (c.rotation as number) ?? 0,
      x: c.x as number[],
      y: c.y as number[],
      corners: (c.corners ?? []).map((k: any) => ({ label: `${k.number}${k.letter ?? ''}`, x: k.trackPosition.x, y: k.trackPosition.y, angle: k.angle })),
    }
  })
}

/** New circuits have no published outline, so trace one car's position over a clean lap. */
async function outlineFromLap(key: number, year: number) {
  const race = (await getSeason(year)).filter((m) => m.circuit_key === key).flatMap((m) => m.sessions)
    .find((s) => s.name === 'Race' && Date.parse(s.end) + 60 * MINUTE < Date.now())
  if (!race) return null
  const laps = (await openf1(`laps?session_key=${race.key}&lap_number=5`)).filter((l) => l.date_start && l.lap_duration)
  const lap = laps.sort((a, b) => a.lap_duration - b.lap_duration)[0]
  if (!lap) return null
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 23)
  const from = Date.parse(lap.date_start)
  const rows = (await openf1(`location?session_key=${race.key}&driver_number=${lap.driver_number}&date>=${iso(from)}&date<=${iso(from + lap.lap_duration * 1000)}`))
    .filter((r) => r.x || r.y)
  return rows.length < 50 ? null : { rotation: 0, x: rows.map((r) => r.x as number), y: rows.map((r) => r.y as number), corners: [] }
}

export async function getOutlines(year: number) {
  const season = await getSeason(year)
  const keys = [...new Set(season.map((m) => m.circuit_key))]
  const out: Record<string, { x: number[]; y: number[]; rotation: number }> = {}
  await Promise.all(keys.map(async (k) => {
    const c = await getCircuit(k, year).catch(() => null)
    if (!c) return
    const step = Math.ceil(c.x.length / 150)
    out[k] = { x: c.x.filter((_, i) => i % step === 0), y: c.y.filter((_, i) => i % step === 0), rotation: c.rotation }
  }))
  return out
}

// ---------- Session ----------

export function getSession(key: number) {
  return cached(`session:${key}`, (s: any) => (s.laps.length && s.results.length ? lifeAfter(s.info.end) : MINUTE), async () => {
    const [info] = await openf1(`sessions?session_key=${key}`)
    if (!info) throw new UpstreamError(404, 'That session does not exist.')
    if (Date.parse(info.date_start) > Date.now()) throw new UpstreamError(404, 'This session has not started yet.')

    const q = `session_key=${key}`
    // The cached calendar already has the meeting, which saves two rate-limited calls.
    const meeting = (await getSeason(info.year)).find((m) => m.key === info.meeting_key)
    const [drivers, laps, results, stints, pits, control, weather, radio, positions] = await Promise.all([
      openf1(`drivers?${q}`), openf1(`laps?${q}`),
      openf1(`session_result?${q}`), openf1(`stints?${q}`), openf1(`pit?${q}`), openf1(`race_control?${q}`),
      openf1(`weather?${q}`), openf1(`team_radio?${q}`), openf1(`position?${q}`),
    ])

    const isRace = info.session_type === 'Race'
    const starts = laps.filter((l) => l.date_start).map((l) => Date.parse(l.date_start))
    const ends = laps.filter((l) => l.date_start && l.lap_duration).map((l) => Date.parse(l.date_start) + l.lap_duration * 1000)
    const minOf = (a: number[]) => a.reduce((m, v) => Math.min(m, v), Infinity)
    const maxOf = (a: number[]) => a.reduce((m, v) => Math.max(m, v), -Infinity)
    const t0 = (isRace && starts.length ? minOf(starts) : Date.parse(info.date_start)) - 30_000
    const t1 = (ends.length ? maxOf(ends) : Date.parse(info.date_end)) + 60_000
    const rel = (d: string) => Date.parse(d) - t0

    let grid: any[] = []
    if (isRace) {
      const wanted = info.session_name === 'Sprint' ? /sprint (qualifying|shootout)/i : /^qualifying$/i
      const quali = meeting?.sessions.find((s) => wanted.test(s.name))
      if (quali) grid = await openf1(`starting_grid?session_key=${quali.key}`)
    }

    const events = positions.map((p) => ({ t: rel(p.date), driver: p.driver_number as number, position: p.position as number }))
    const lapRows = laps.map((l) => ({
      driver: l.driver_number as number, lap: l.lap_number as number,
      t: l.date_start ? rel(l.date_start) : null, time: l.lap_duration as number | null,
      s1: l.duration_sector_1 as number | null, s2: l.duration_sector_2 as number | null, s3: l.duration_sector_3 as number | null,
      trap: l.st_speed as number | null, out: !!l.is_pit_out_lap,
    }))

    return {
      info: {
        key, name: info.session_name as string, type: info.session_type as string, year: info.year as number,
        start: info.date_start as string, end: info.date_end as string, meeting_key: info.meeting_key as number,
        meeting: (meeting?.name ?? info.location) as string, location: info.location as string, country: info.country_name as string,
        circuit: info.circuit_short_name as string, circuit_key: info.circuit_key as number,
        is_race: isRace, t0, duration: t1 - t0,
      },
      drivers: drivers.map((d) => ({
        number: d.driver_number as number, code: d.name_acronym as string, name: titleCase(d.full_name ?? ''),
        team: (d.team_name ?? '') as string, color: `#${d.team_colour || '8aa0a8'}`,
      })),
      results: results.map((r) => ({
        driver: r.driver_number, position: r.position, laps: r.number_of_laps, points: r.points ?? null,
        status: r.dsq ? 'DSQ' : r.dns ? 'DNS' : r.dnf ? 'DNF' : null, gap: r.gap_to_leader, duration: r.duration,
        grid: grid.find((g) => g.driver_number === r.driver_number)?.position ?? null,
      })),
      laps: positionByLap(lapRows, events),
      stints: stints.map((s) => ({ driver: s.driver_number, stint: s.stint_number, from: s.lap_start, to: s.lap_end, compound: s.compound ?? 'UNKNOWN', age: s.tyre_age_at_start ?? 0 })),
      pits: pits.map((p) => ({ driver: p.driver_number, lap: p.lap_number, t: rel(p.date), lane: p.lane_duration ?? p.pit_duration, stop: p.stop_duration ?? null })),
      control: control.map((c) => ({ t: rel(c.date), lap: c.lap_number, category: c.category, flag: c.flag, scope: c.scope, driver: c.driver_number, message: c.message })),
      weather: weather.map((w) => ({ t: rel(w.date), air: w.air_temperature, track: w.track_temperature, humidity: w.humidity, wind: w.wind_speed, rain: !!w.rainfall })),
      radio: radio.map((r) => ({ t: rel(r.date), driver: r.driver_number, url: r.recording_url })),
      positions: events.map((e) => [e.t, e.driver, e.position] as const),
    }
  })
}

const titleCase = (s: string) => s.replace(/\p{Lu}{2,}/gu, (w) => w[0] + w.slice(1).toLowerCase())

export async function getIntervals(key: number) {
  const { info } = await getSession(key)
  return cached(`intervals:${key}`, lifeAfter(info.end), async () => {
    if (!info.is_race) return []
    const rows = await openf1(`intervals?session_key=${key}`)
    return rows.map((r) => [Date.parse(r.date) - info.t0, r.driver_number, r.gap_to_leader, r.interval])
  })
}

export async function getFrames(key: number, chunk: number) {
  const { info } = await getSession(key)
  if (chunk * CHUNK_MS >= info.duration) throw new UpstreamError(404, 'Past the end of the session.')
  return cached(`frames:${key}:${chunk}`, (f) => (f.t.length ? lifeAfter(info.end) : MINUTE), async () => {
    const at = (ms: number) => new Date(info.t0 + ms).toISOString().slice(0, 23)
    const rows = await openf1(`location?session_key=${key}&date>=${at(chunk * CHUNK_MS)}&date<${at((chunk + 1) * CHUNK_MS)}`)
    return packFrames(rows, info.t0)
  })
}

export async function getTelemetry(key: number, driver: number, lap: number) {
  const { info, laps } = await getSession(key)
  const row = laps.find((l) => l.driver === driver && l.lap === lap)
  if (row?.t == null || !row.time) throw new UpstreamError(404, 'That lap was not timed, so it has no telemetry.')
  const from = info.t0 + row.t
  const to = from + row.time * 1000
  return cached(`telemetry2:${key}:${driver}:${lap}`, (v) => (v.t.length ? lifeAfter(info.end) : MINUTE), async () => {
    // Half a second either side so the lap edges can be interpolated.
    const iso = (ms: number) => new Date(ms).toISOString().slice(0, 23)
    const q = `session_key=${key}&driver_number=${driver}&date>=${iso(from - 500)}&date<=${iso(to + 500)}`
    const [car, loc] = await Promise.all([openf1(`car_data?${q}`), openf1(`location?${q}`)])
    return integrateDistance(car, loc, from, to)
  })
}
