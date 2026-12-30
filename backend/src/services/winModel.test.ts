import test from 'node:test'
import assert from 'node:assert/strict'
import { chances, inputs, stageOf, type Pace, type Weekend, type Weights } from './winModel'

const codes = Array.from({ length: 12 }, (_, i) => `D${i}`)
const entries = (order: string[]): Pace[] => order.map((driver, i) => ({ driver, team: `T${driver}`, position: i + 1, gap: i * 0.2 }))
const session = (name: string, order: string[]) => ({ key: 1, name, start: '', end: '', entries: entries(order) })
const past: Weekend[] = Array.from({ length: 5 }, (_, i) => ({
  key: i, year: 2025, name: '', circuitKey: 1, start: '', wet: false, grid: {}, people: {},
  sessions: [session('Qualifying', codes)], result: entries(codes),
}))
const W: Weights = { decay: 0.85, wetScale: 0.9, w: { before: [1, 1, 1], practice: [1, 1, 1, 1], qualifying: [1, 1, 1, 1, 1] } }
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

test('chances add up to one and favour the driver in form', () => {
  const p = chances(inputs(past, [], {}, W.decay), 'before', W)
  assert.ok(Math.abs(sum(p) - 1) < 1e-9)
  assert.equal(p.indexOf(Math.max(...p)), 0)
})

test('rain narrows the field but keeps the total at one', () => {
  const f = inputs(past, [], {}, W.decay)
  const wet = chances(f, 'before', W, 1)
  assert.ok(Math.max(...wet) < Math.max(...chances(f, 'before', W, 0)))
  assert.ok(Math.abs(sum(wet) - 1) < 1e-9)
})

test('a better grid slot raises the chance', () => {
  const q = [session('Qualifying', codes)]
  assert.equal(stageOf(q), 'qualifying')
  const at = (grid: number) => chances(inputs(past, q, { D3: grid }, W.decay), 'qualifying', W)[3]
  assert.ok(at(1) > at(12))
})

test('FP1 stand-ins do not join the line-up; a driver change in FP2 does', () => {
  const guest = ['NEW', ...codes.slice(1)]
  const names = (n: string) => inputs(past, [session(n, guest)], {}, W.decay).map((x) => x.driver)
  assert.ok(!names('Practice 1').includes('NEW'))
  assert.ok(names('Practice 2').includes('NEW'))
})
