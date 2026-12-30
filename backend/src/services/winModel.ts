/** Win-chance model: a softmax over driver scores. Pure functions, no I/O. */

export interface Pace { driver: string; team: string; position: number | null; gap: number | null }
export interface WeekendSession { key: number; name: string; start: string; end: string; entries: Pace[] }
export interface Weekend {
  key: number; year: number; name: string; circuitKey: number; start: string; wet: boolean
  sessions: WeekendSession[] // finished pace sessions, oldest first (practice and qualifying)
  grid: Record<string, number>
  people: Record<string, { name: string; color: string }>
  result: { driver: string; team: string; position: number | null }[] // empty until the race is over
}

export type Stage = 'before' | 'practice' | 'qualifying'
export interface Inputs { driver: string; team: string; form: number; car: number; pace: number; quali: number; practice: number | null; gridGap: number | null; grid: number | null }

export const FEATURES = {
  before: ['form', 'car', 'pace'],
  practice: ['form', 'car', 'pace', 'practice'],
  qualifying: ['form', 'car', 'pace', 'grid', 'gridGap'],
} as const
export interface Weights { decay: number; wetScale: number; w: Record<Stage, number[]> }

const clip = (v: number, max: number) => Math.min(max, Math.max(0, v))
const strength = (position: number | null) => -Math.log(position ?? 20) // a retirement counts like P20
export const isQuali = (name: string) => /^qualifying$/i.test(name)

export const stageOf = (sessions: WeekendSession[]): Stage =>
  sessions.some((s) => isQuali(s.name)) ? 'qualifying' : sessions.length ? 'practice' : 'before'

/** Who is racing: FP1 is ignored because teams run stand-in drivers there. */
function lineup(sessions: WeekendSession[], history: Weekend[]) {
  const known = [...sessions].reverse().find((s) => !/practice 1/i.test(s.name) && s.entries.length > 10)
  return known?.entries ?? history[history.length - 1]?.result ?? []
}

/** Everything known at this point. `history` must hold only races that finished before this weekend, oldest first. */
export function inputs(history: Weekend[], sessions: WeekendSession[], grid: Record<string, number>, decay: number): Inputs[] {
  const field = lineup(sessions, history)
  const recent = history.slice(-24)
  const average = (pick: (w: Weekend) => number[]) => {
    let sum = 0
    let weight = 0
    recent.forEach((w, i) => {
      const k = decay ** (recent.length - 1 - i)
      for (const v of pick(w)) { sum += v * k; weight += k }
    })
    return weight ? sum / weight : null
  }
  const qualiGap = (w: Weekend, match: (e: Pace) => boolean) => {
    const gaps = w.sessions.find((s) => isQuali(s.name))?.entries.filter((e) => match(e) && e.gap != null).map((e) => clip(e.gap!, 4)) ?? []
    return gaps.length ? [Math.min(...gaps)] : []
  }
  const quali = sessions.find((s) => isQuali(s.name))
  const pace = sessions.filter((s) => !isQuali(s.name))
  return field.map(({ driver, team }) => {
    const car = average((w) => w.result.filter((r) => r.team === team).map((r) => strength(r.position))) ?? -2.6
    const carPace = average((w) => qualiGap(w, (e) => e.team === team)) ?? 2
    const best = pace.flatMap((s) => s.entries.filter((e) => e.driver === driver && e.gap != null).map((e) => clip(e.gap!, 4)))
    const q = quali?.entries.find((e) => e.driver === driver)
    return {
      driver, team, car, pace: carPace,
      form: average((w) => w.result.filter((r) => r.driver === driver).map((r) => strength(r.position))) ?? car,
      quali: average((w) => qualiGap(w, (e) => e.driver === driver)) ?? carPace,
      practice: best.length ? Math.min(...best) : null,
      gridGap: q?.gap != null ? clip(q.gap, 4) : null,
      grid: grid[driver] ?? q?.position ?? null,
    }
  })
}

export function vector(x: Inputs, stage: Stage): number[] {
  const v: Record<string, number> = {
    form: x.form, car: x.car, pace: -(x.pace + x.quali) / 2,
    practice: -(x.practice ?? 1.5), grid: strength(x.grid ?? 20), gridGap: -(x.gridGap ?? 2),
  }
  return FEATURES[stage].map((f) => v[f])
}

export function softmax(scores: number[]): number[] {
  const max = Math.max(...scores)
  const e = scores.map((s) => Math.exp(s - max))
  const sum = e.reduce((a, b) => a + b, 0)
  return e.map((v) => v / sum)
}

/** Win probability per driver; `rain` (0-1) blends the dry forecast with a flatter wet one. */
export function chances(field: Inputs[], stage: Stage, weights: Weights, rain = 0): number[] {
  const scores = field.map((x) => vector(x, stage).reduce((s, v, i) => s + v * weights.w[stage][i], 0))
  const dry = softmax(scores)
  const wet = softmax(scores.map((s) => s * weights.wetScale))
  return dry.map((p, i) => p * (1 - rain) + wet[i] * rain)
}
