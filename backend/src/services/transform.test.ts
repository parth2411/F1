import test from 'node:test'
import assert from 'node:assert/strict'
import { integrateDistance, packFrames, positionByLap } from './transform'

const iso = (ms: number) => new Date(ms).toISOString()

test('positionByLap reads the position at the end of each lap', () => {
  const laps = [
    { driver: 1, lap: 1, t: 0, time: 90 },
    { driver: 1, lap: 2, t: 90_000, time: 90 },
    { driver: 1, lap: 3, t: null, time: null },
  ]
  const events = [
    { t: 100_000, driver: 1, position: 3 },
    { t: -5000, driver: 1, position: 5 },
    { t: 50_000, driver: 2, position: 1 },
  ]
  assert.deepEqual(positionByLap(laps, events).map((l) => l.position), [5, 3, null])
})

test('packFrames aligns cars on one time axis and drops 0,0 samples', () => {
  const rows = [
    { date: iso(2000), driver_number: 4, x: 10, y: 20 },
    { date: iso(1000), driver_number: 4, x: 0, y: 0 },
    { date: iso(1000), driver_number: 1, x: 5, y: 6 },
  ]
  assert.deepEqual(packFrames(rows, 1000), { t: [0, 1000], cars: { '4': [null, null, 10, 20], '1': [5, 6, null, null] } })
})

test('integrateDistance: 10 s at a constant 180 km/h is 500 m', () => {
  const car = Array.from({ length: 13 }, (_, i) => ({ date: iso(i * 1000), speed: 180, throttle: 104, brake: 0, n_gear: 6, rpm: 10000 }))
  const loc = [{ date: iso(0), x: 100, y: 100 }, { date: iso(12_000), x: 220, y: 100 }]
  const out = integrateDistance(car, loc, 1000, 11_000)
  assert.equal(out.d.at(0), 0)
  assert.equal(out.d.at(-1), 500)
  assert.equal(out.t.at(-1), 10_000)
  assert.equal(out.throttle[0], 100)
  assert.equal(out.x[0], 110)
})

test('integrateDistance adds samples exactly on the lap edges', () => {
  const car = Array.from({ length: 6 }, (_, i) => ({ date: iso(i * 1000), speed: 100 + i * 10, throttle: 100, brake: 0, n_gear: 6, rpm: 10000 }))
  const out = integrateDistance(car, [], 500, 4500)
  assert.deepEqual([out.t.at(0), out.d.at(0), out.speed.at(0)], [0, 0, 105])
  assert.deepEqual([out.t.at(-1), out.speed.at(-1)], [4000, 145])
  assert.equal(out.x[0], null)
})
