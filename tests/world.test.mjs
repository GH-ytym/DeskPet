import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
async function source(name) {
  const { outputFiles } = await build({
    entryPoints: [name],
    bundle: true,
    write: false,
    format: 'esm',
  })
  return import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  )
}
const { fresh, advance, sample, perform, petAt, restAt } = await source(
  'packages/world/simulation.ts',
)
const { inferDue, eligible } = await source('apps/desktop/src/main/reminders.ts')
test('travel eases in and out without drifting through the seam', () => {
  const w = fresh()
  w.pet = 0.5
  w.trip = { kind: 'chase', from: -0.5, start: 100, end: 1100, priorReturn: 0 }
  const at = (t) => petAt(w, t)
  assert.equal(at(0), -0.5)
  assert.equal(at(600), 0)
  assert.equal(at(1200), 0.5)
  for (let i = 101; i <= 1100; i++) assert.ok(at(i) > at(i - 1))
  assert.ok(at(101) - at(100) < 0.01 * (at(601) - at(600)))
  assert.ok(at(1100) - at(1099) < 0.01 * (at(601) - at(600)))
})
const now = 123000
const send = { kind: 'send', template: 'sweet' }
test('crossing preserves velocity at seam; receiver can change the chase target', () => {
  const w = fresh()
  perform(w, 0, { kind: 'throw', x: -0.3, y: 0.12, vx: 0.8, vy: 1.2 }, now, 'a')
  const t = now + 90 + 375
  assert.ok(sample(w.ball, t - 1).x < 0 && sample(w.ball, t + 1).x > 0)
  const goal = w.pet
  assert.ok(goal > 0)
  assert.equal(petAt(w, now), -0.39)
  perform(w, 1, { kind: 'stop' }, now + 900, 'b')
  assert.ok(w.pet > 0 && w.pet < goal)
  assert.equal(w.returnAt, w.trip.end + 180000)
  assert.throws(() => perform(w, 0, { kind: 'place', x: -0.3 }, now + 905, 'bad'))
  advance(w, now + 4000)
  assert.equal(w.trip, null)
  advance(w, now + 195000)
  assert.ok(w.pet < 0 && !w.trip && !w.returnAt)
})
test('two simultaneous gifts do not clone or take the pet', () => {
  const w = fresh()
  const a = perform(w, 0, send, now, '1')
  const b = perform(w, 1, send, now, '2')
  assert.equal(a.route, 'pet')
  assert.equal(b.route, 'box')
  assert.throws(() => perform(w, 1, send, now + 2, '3'))
  assert.equal(w.shares.length, 2)
  advance(w, now + 2300)
  assert.ok(w.pet > 0 && w.ball.x > 0)
  advance(w, now + 190000)
  assert.ok(w.pet < 0)
})
test('absent pet sends a box; bad coordinates and very weak throws', () => {
  const w = fresh()
  assert.equal(perform(w, 1, send, now, '1').route, 'box')
  assert.throws(() => perform(w, 0, { kind: 'throw', x: -0.1, y: 0, vx: NaN, vy: 0 }, now, '2'))
  perform(w, 0, { kind: 'throw', x: -0.3, y: 0, vx: 0.01, vy: 0.8 }, now, '3')
  assert.equal(w.trip, null)
  advance(w, now + 3000)
  assert.ok(w.ball.x < 0 && w.pet < 0 && !w.returnAt)
})
test('the first flight alone decides a crossing in both directions', () => {
  for (const actor of [0, 1]) {
    const sign = actor ? -1 : 1
    const w = fresh()
    w.pet *= sign
    w.ball.x *= sign
    perform(w, actor, { kind: 'throw', x: -0.45 * sign, y: 0, vx: sign, vy: 0.8 }, now, 'short')
    assert.equal(w.trip, null)
    for (let t = now; t < now + 2000; t += 20) assert.ok(sample(w.ball, t).x * sign < 0)
    advance(w, now + 3000)
    perform(
      w,
      actor,
      { kind: 'throw', x: -0.4 * sign, y: 0.35, vx: 0.8 * sign, vy: 1.2 },
      now + 3000,
      'cross',
    )
    const seam = sample(w.ball, w.ball.at + 500)
    assert.ok(Math.abs(seam.x) < 1e-9 && Math.abs(seam.y - 0.45) < 1e-9)
    assert.ok(w.trip && w.pet * sign > 0)
    assert.throws(() => perform(w, actor, { kind: 'stop' }, w.ball.at + 500, 'air'))
    assert.throws(() => perform(w, 1 - actor, { kind: 'home' }, w.ball.at + 500, 'locked'))
  }
})
test('return waits for a local roll, and a suspended server returns only once', () => {
  const w = fresh()
  perform(w, 0, send, now, 'gift')
  const due = w.returnAt
  advance(w, due - 200)
  perform(w, 1, { kind: 'throw', x: 0.35, y: 0, vx: 0.1, vy: 0.7 }, due - 100, 'local')
  const end = restAt(w.ball)
  const suspended = structuredClone(w)
  advance(w, due)
  assert.ok(!w.trip && w.ball.at)
  const stopped = structuredClone(w)
  perform(stopped, 1, { kind: 'stop' }, end - 50, 'stop-local')
  assert.equal(stopped.trip.start, end - 50)
  assert.equal(stopped.returnAt, 0)
  advance(w, end)
  assert.equal(w.trip.start, end)
  assert.equal(w.trip.kind, 'carry')
  advance(w, end + 5000)
  advance(suspended, end + 5000)
  assert.ok(w.pet < 0 && !w.returnAt && !w.trip)
  assert.equal(suspended.pet, w.pet)
  assert.deepEqual(suspended.ball, w.ball)
  assert.equal(advance(suspended, end + 600000), false)
})
test('relative reminders use local minutes and avoid silent partial parsing', () => {
  const at = new Date(2026, 11, 31, 23, 55)
  for (const [text, expected] of [
    ['十分钟后提醒我休息', '2027-01-01T00:05'],
    ['半小时后喝水', '2027-01-01T00:25'],
    ['两小时后收衣服', '2027-01-01T01:55'],
    ['１ 小时后出门', '2027-01-01T00:55'],
    ['明早九点', '2027-01-01T09:00'],
    ['1月2日 09:00', '2027-01-02T09:00'],
    ['明天凌晨12点', '2027-01-01T00:00'],
    ['1小时20分钟后', '2027-01-01T01:15'],
    ['一个半小时后', '2027-01-01T01:25'],
    ['1小时60分钟后', ''],
    ['1.5小时后', ''],
    ['0分钟后', ''],
    ['明天10分钟后', ''],
  ])
    assert.equal(inferDue(text, at), expected, text)
  assert.equal(inferDue('十分钟后', new Date(+at + 57000)), '2027-01-01T00:06')
})

test('Chinese dates require time and confirm before scheduling', () => {
  const ref = new Date(2026, 11, 25, 11)
  assert.equal(inferDue('下周三面试，前一天晚上 8 点提醒我', ref), '2026-12-29T20:00')
  assert.equal(inferDue('今晚八点提醒我', ref), '2026-12-25T20:00')
  assert.equal(inferDue('明天 09:15', ref), '2026-12-26T09:15')
  assert.equal(inferDue('妈妈改天去医院', ref), '')
  assert.equal(inferDue('明天面试', ref), '')
  assert.equal(inferDue('2月31日 13:00', ref), '')
  const m = { room: 'a', offered: false, done: false, due: +ref }
  assert.equal(eligible([m], 'a', false, +ref), m)
  for (const args of [
    ['b', false, +ref],
    ['a', true, +ref],
    ['a', false, +ref + 86400000],
  ])
    assert.equal(eligible([m], ...args), undefined)
})
