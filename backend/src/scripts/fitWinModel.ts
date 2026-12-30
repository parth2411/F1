// Fits the win-chance weights on 2023-2025 and scores them on 2026, which the fit never sees.
// Run: npx ts-node src/scripts/fitWinModel.ts
import { getWeekends } from '../services/F1Service'
import { chances, FEATURES, inputs, softmax, stageOf, vector, type Inputs, type Stage, type Weekend, type Weights } from '../services/winModel'

const STAGES: Stage[] = ['before', 'practice', 'qualifying']
type Case = { x: number[][]; field: Inputs[]; win: number; order: number[]; wet: boolean; year: number }

function cases(all: Weekend[], stage: Stage, decay: number): Case[] {
  return all.flatMap((w, i) => {
    if (i < 3 || !w.result.length) return []
    const sessions = stage === 'before' ? [] : stage === 'practice' ? w.sessions.filter((s) => !/^qualifying$/i.test(s.name)) : w.sessions
    if (stageOf(sessions) !== stage) return []
    const field = inputs(all.slice(0, i), sessions, stage === 'qualifying' ? w.grid : {}, decay)
    const at = (p: number) => field.findIndex((f) => f.driver === w.result.find((r) => r.position === p)?.driver)
    const win = at(1)
    return win < 0 ? [] : [{ x: field.map((f) => vector(f, stage)), field, win, order: [win, at(2), at(3)], wet: w.wet, year: w.year }]
  })
}

/** Gradient descent on the top-three ranking likelihood, with an L2 penalty and non-negative weights. */
function fit(data: Case[], l2: number): number[] {
  const n = data[0].x[0].length
  const w = Array(n).fill(0.5)
  for (let step = 0; step < 600; step++) {
    const g = w.map((v) => v * l2)
    for (const c of data) {
      const left = new Set(c.x.keys())
      for (const pick of c.order) {
        if (!left.has(pick)) break
        const ids = [...left]
        const p = softmax(ids.map((i) => c.x[i].reduce((s, v, k) => s + v * w[k], 0)))
        for (let k = 0; k < n; k++) g[k] += (ids.reduce((s, i, j) => s + p[j] * c.x[i][k], 0) - c.x[pick][k]) / data.length
        left.delete(pick)
      }
    }
    for (let k = 0; k < n; k++) w[k] = Math.max(0, w[k] - 0.15 * g[k])
  }
  return w
}

const loss = (data: Case[], stage: Stage, m: Weights, wetKnown = false) =>
  data.reduce((s, c) => s - Math.log(Math.max(1e-6, chances(c.field, stage, m, wetKnown && c.wet ? 1 : 0)[c.win])), 0) / data.length
const hits = (data: Case[], stage: Stage, m: Weights) => data.filter((c) => { const p = chances(c.field, stage, m); return p.indexOf(Math.max(...p)) === c.win }).length
const best = (grid: number[], f: (v: number) => number) => grid.reduce((a, v) => { const l = f(v); return l < a.l ? { v, l } : a }, { v: grid[0], l: Infinity }).v

async function main() {
  const all = (await Promise.all([2023, 2024, 2025, 2026].map(getWeekends))).flat().filter((w) => w.result.length)
  console.log('races', all.length, 'wet', all.filter((w) => w.wet).map((w) => `${w.year} ${w.name}`).join(', '))
  const empty = (decay: number): Weights => ({ decay, wetScale: 1, w: { before: [], practice: [], qualifying: [] } })
  // Choose decay and penalty by leave-one-season-out on the training years only.
  let pick = { decay: 0, l2: 0, l: Infinity }
  for (const decay of [0.8, 0.85, 0.9]) for (const l2 of [0.01, 0.03]) {
    let l = 0
    for (const stage of STAGES) {
      const train = cases(all, stage, decay).filter((c) => c.year < 2026)
      for (const y of [2023, 2024, 2025]) {
        const m = empty(decay)
        m.w[stage] = fit(train.filter((c) => c.year !== y), l2)
        l += loss(train.filter((c) => c.year === y), stage, m)
      }
    }
    if (l < pick.l) pick = { decay, l2, l }
  }
  const m = empty(pick.decay)
  for (const stage of STAGES) {
    const train = cases(all, stage, m.decay).filter((c) => c.year < 2026)
    m.w[stage] = fit(train, pick.l2)
    const k = best([0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4], (s) => loss(train, stage, { ...m, w: { ...m.w, [stage]: m.w[stage].map((v) => v * s) } }))
    m.w[stage] = m.w[stage].map((v) => Number((v * k).toFixed(3))) // rescaled so win chances, not podiums, are calibrated
  }
  const wetCases = STAGES.map((s) => [s, cases(all, s, m.decay).filter((c) => c.wet && c.year < 2026)] as const)
  m.wetScale = best([0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], (v) => wetCases.reduce((a, [s, d]) => a + loss(d, s, { ...m, wetScale: v }, true), 0))
  console.log('wet races, log loss by scale:', [0.6, 0.7, 0.8, 0.9, 1].map((v) => `${v}: ${(wetCases.reduce((a, [s, d]) => a + loss(d, s, { ...m, wetScale: v }, true), 0) / 3).toFixed(3)}`).join(', '))
  console.log('chosen', pick, JSON.stringify(m), JSON.stringify(FEATURES))
  const buckets = [0, 0.05, 0.15, 0.3, 0.5, 1.01].map(() => ({ n: 0, p: 0, won: 0 }))
  for (const stage of STAGES) {
    const test = cases(all, stage, m.decay).filter((c) => c.year === 2026)
    const uniform = test.reduce((s, c) => s + Math.log(c.field.length), 0) / test.length
    const pole = test.filter((c) => c.field[c.win].grid === 1).length
    console.log(`2026 ${stage}: favourite won ${hits(test, stage, m)}/${test.length}, log loss ${loss(test, stage, m).toFixed(3)} (even odds ${uniform.toFixed(3)})${stage === 'qualifying' ? `, pole won ${pole}` : ''}`)
    for (const c of test) chances(c.field, stage, m).forEach((p, i) => { const b = buckets[[0.05, 0.15, 0.3, 0.5, 1.01].findIndex((e) => p < e)]; b.n++; b.p += p; b.won += Number(i === c.win) })
  }
  console.log('calibration', buckets.filter((b) => b.n).map((b) => `said ${(100 * b.p / b.n).toFixed(0)}% won ${(100 * b.won / b.n).toFixed(0)}% (n=${b.n})`).join('; '))
}
main()
