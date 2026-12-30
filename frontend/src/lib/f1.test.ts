import test from 'node:test'
import assert from 'node:assert/strict'
import { compareLaps, gapText, lapTime, lastBefore, projector, trackStatus, visible } from './f1.ts'

test('lapTime formats and carries rounding into the minute', () => {
  assert.equal(lapTime(84.544), '1:24.544')
  assert.equal(lapTime(59.9996), '1:00.000')
  assert.equal(lapTime(18.7), '18.700')
  assert.equal(lapTime(null), '–')
})

test('gapText', () => {
  assert.deepEqual([gapText(0), gapText(1.672), gapText('+1 LAP'), gapText(null)], ['Leader', '+1.672', '+1 lap', '–'])
})

test('lastBefore', () => {
  const at = (t: number) => lastBefore([10, 20, 30], t, (x) => x)
  assert.deepEqual([at(5), at(10), at(25), at(99)], [-1, 0, 1, 2])
})

test('trackStatus tells VSC from safety car and ignores sector flags', () => {
  const c = (t: number, message: string, flag: string | null = null, scope: string | null = null) => ({ t, message, flag, scope, category: '', lap: 1, driver: null })
  const out = trackStatus([
    c(1, 'YELLOW IN TRACK SECTOR 4', 'YELLOW', 'Sector'), c(2, 'VSC DEPLOYED'), c(3, 'VSC ENDING'), c(4, 'TRACK CLEAR', 'CLEAR', 'Track'),
    c(5, 'SAFETY CAR DEPLOYED'), c(6, 'RED FLAG', 'RED', 'Track'), c(7, 'CHEQUERED FLAG', 'CHEQUERED', 'Track'),
  ])
  assert.deepEqual(out.map((s) => [s.t, s.status]), [[-Infinity, 'clear'], [2, 'vsc'], [4, 'clear'], [5, 'sc'], [6, 'red'], [7, 'finished']])
})

test('compareLaps: the final delta equals the official lap time difference', () => {
  const lap = (speed: number) => {
    const t = Array.from({ length: 50 }, (_, i) => i * 1000)
    const flat = t.map(() => 0)
    return { t, d: t.map((ms) => (ms / 1000) * speed), speed: t.map(() => speed), throttle: flat, brake: flat, gear: flat, rpm: flat, x: flat, y: flat }
  }
  const out = compareLaps(lap(60), lap(59), 49.2, 49.9, 100)
  assert.ok(Math.abs(out.delta[99] - 0.7) < 1e-9)
  assert.equal(out.delta[0], 0)
  assert.equal(out.dist.length, 100)
})

test('projector keeps every point inside the box', () => {
  const o = { x: [0, 100, 100, 0], y: [0, 0, 400, 400], rotation: 90 }
  const p = projector(o)
  o.x.forEach((x, i) => {
    const [a, b] = p.project(x, o.y[i])
    assert.ok(a >= 59.9 && a <= p.width - 59.9 && b >= 59.9 && b <= p.height - 59.9)
  })
})

test('visible lightens dark colours and leaves bright ones alone', () => {
  assert.equal(visible('#F47600'), '#F47600')
  assert.notEqual(visible('#101A60'), '#101A60')
  assert.equal(visible('#None'), '#8DA3AB')
})
