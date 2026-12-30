import { FIRST_YEAR, getSeason, getWeekends } from './F1Service'
import { cached, FOREVER, jolpica, MINUTE, openMeteo, UpstreamError } from './upstream'
import { chances, inputs, isQuali, stageOf, type Weekend, type Weights } from './winModel'

// Printed by src/scripts/fitWinModel.ts: fitted on 2023-2025, so 2026 is a fair test.
// wetScale is an assumption: nine wet races showed no measurable effect (best fit 1), and 0.9 costs almost nothing.
const WEIGHTS: Weights = {
  decay: 0.85, wetScale: 0.9,
  w: { before: [1.48, 0.273, 2.06], practice: [1.358, 0.229, 1.563, 1.745], qualifying: [0.756, 0.556, 0.888, 1.374, 0.257] },
}
const DAY = 24 * 60 * MINUTE

/** Circuit coordinates, matched by race date because the two sources name circuits differently. */
const coordinates = (circuitKey: number) => cached(`coords:${circuitKey}`, (c) => (c ? FOREVER : DAY), async () => {
  for (let y = new Date().getFullYear() + 1; y >= FIRST_YEAR; y--) {
    const m = (await getSeason(y)).find((x) => x.circuit_key === circuitKey && !x.cancelled)
    if (!m) continue
    const races: any[] = (await jolpica(`${y}.json?limit=100`))?.RaceTable?.Races ?? []
    const race = races.find((r) => Math.abs(Date.parse(r.date) - Date.parse(m.end)) < 2 * DAY)
    if (race) return { lat: Number(race.Circuit.Location.lat), lon: Number(race.Circuit.Location.long) }
  }
  return null
})

export type Forecast = { state: 'past' | 'too_early' | 'unavailable' } | { state: 'ready'; rain: number; temperature: number }

export async function forecast(w: Weekend): Promise<Forecast> {
  const wait = Date.parse(w.start) - Date.now()
  if (wait < 0) return { state: 'past' }
  if (wait > 15 * DAY) return { state: 'too_early' }
  try {
    return await cached(`forecast:${w.key}`, 30 * MINUTE, async (): Promise<Forecast> => {
      const at = await coordinates(w.circuitKey)
      if (!at) return { state: 'unavailable' }
      const { hourly } = await openMeteo(`latitude=${at.lat}&longitude=${at.lon}&hourly=precipitation_probability,temperature_2m&forecast_days=16&timezone=UTC`)
      const i = hourly.time.indexOf(`${w.start.slice(0, 13)}:00`)
      const hours = i < 0 ? [] : hourly.precipitation_probability.slice(i, i + 3).filter((v: any) => v != null)
      return hours.length ? { state: 'ready', rain: Math.max(...hours) / 100, temperature: hourly.temperature_2m[i] } : { state: 'unavailable' }
    })
  } catch (err: any) {
    console.error('Forecast failed:', err.message)
    return { state: 'unavailable' }
  }
}

export async function getPrediction(year: number, meetingKey: number) {
  const [before, season] = await Promise.all([year > FIRST_YEAR ? getWeekends(year - 1) : [], getWeekends(year)])
  const race = season.find((w) => w.key === meetingKey)
  if (!race) throw new UpstreamError(404, 'That race weekend is not on the calendar.')
  const all = [...before, ...season]
  const history = all.filter((w) => w.result.length && w.start < race.start)
  if (history.length < 3) throw new UpstreamError(404, 'Predictions need at least three earlier races, and the data starts in 2023.')
  const done = race.result.length > 0
  const upNext = all.find((w) => !w.result.length && Date.parse(w.start) > Date.now() - DAY)
  if (!done && upNext && upNext.key !== race.key) throw new UpstreamError(404, `Predictions open once the races before it are finished. Next up is the ${upNext.name}.`)

  const weather = await forecast(race)
  const rain = weather.state === 'ready' ? weather.rain : 0
  const steps = [[], ...race.sessions.map((_, i) => race.sessions.slice(0, i + 1))].map((sessions) => {
    const field = inputs(history, sessions, sessions.some((s) => isQuali(s.name)) ? race.grid : {}, WEIGHTS.decay)
    const stage = stageOf(sessions)
    const p = chances(field, stage, WEIGHTS, rain)
    return { label: sessions.length ? `After ${sessions[sessions.length - 1].name.toLowerCase()}` : 'Before the weekend', stage, field, chance: new Map(field.map((f, i) => [f.driver, p[i]])) }
  })
  const latest = steps[steps.length - 1]
  const people = Object.assign({}, ...history.slice(-3).map((w) => w.people), race.people)
  const drivers = latest.field.map((f) => ({
    code: f.driver, name: people[f.driver]?.name ?? f.driver, team: f.team, color: people[f.driver]?.color ?? '#8aa0a8',
    chances: steps.map((s) => s.chance.get(f.driver) ?? null),
    form: Math.exp(-f.form), carGap: f.pace, practiceGap: f.practice, grid: f.grid,
  })).sort((a, b) => b.chances[b.chances.length - 1]! - a.chances[a.chances.length - 1]!)
  return {
    meeting_key: race.key, meeting: race.name, year, start: race.start, stages: steps.map((s) => s.label),
    lineup_from: race.sessions.length ? null : history[history.length - 1].name,
    drivers, weather, winner: race.result.find((r) => r.position === 1)?.driver ?? null,
  }
}

/** Short text for the assistant. */
export async function describePrediction(year: number, meetingKey: number): Promise<string> {
  const p = await getPrediction(year, meetingKey)
  const pct = (v: number | null) => (v == null ? '-' : `${(v * 100).toFixed(1)}%`)
  return [
    `WIN CHANCES from the dashboard's statistical model (not odds, not certain), ${p.year} ${p.meeting}, race start ${p.start}. Stages: ${p.stages.join(' | ')}`,
    ...p.drivers.slice(0, 10).map((d) => `${d.name} (${d.code}, ${d.team}): ${d.chances.map(pct).join(' | ')}; recent average finish ${d.form.toFixed(1)}; car's recent qualifying gap to the front ${d.carGap.toFixed(2)}%; best practice gap ${d.practiceGap?.toFixed(2) ?? '-'}%; grid ${d.grid ?? '-'}`),
    p.weather.state === 'ready' ? `Forecast at the start: rain chance ${Math.round(p.weather.rain * 100)}%, ${p.weather.temperature}C` : 'No race forecast included.',
    p.winner ? `Actual winner: ${p.winner}` : 'The race has not been run yet.',
  ].join('\n')
}
