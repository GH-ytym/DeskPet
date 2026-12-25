import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const { outputFiles } = await build({
  entryPoints: ['apps/desktop/src/renderer/moments.ts'],
  bundle: true,
  format: 'esm',
  write: false,
})
const { recordMoment, expireMoments, dailyMoments } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const at = +new Date(2026, 11, 31, 15)
const result = { room: 'here', wishEnabled: true, moment: { id: '1', at } }
test('legacy servers, stale results, room changes and repeated snapshots cannot create a star', () => {
  for (const change of [
    { room: 'gone' },
    { moment: undefined },
    { wishEnabled: undefined },
    { moment: { id: '2', at: at - 86400000 } },
    { moment: { id: '3', at: at + 6000 } },
  ]) {
    const local = { room: 'here' }
    assert.equal(recordMoment(local, { ...result, ...change }, at), false)
    assert.deepEqual(local, { room: 'here' })
  }
  const local = { room: 'here' }
  assert.equal(recordMoment(local, result, at), true)
  assert.equal(recordMoment(local, result, at), false)
  local.moments = []
  assert.equal(recordMoment(local, result, at), false)
  assert.equal(local.moments.length, 0)
})
test('one bookmark per local day, kept for seven calendar days across year boundary', () => {
  const local = { room: 'here' }
  recordMoment(local, result, at)
  recordMoment(local, { ...result, moment: { id: 'new', at: at + 600000 } }, at + 600000)
  assert.deepEqual(local.moments, [{ id: 'new', at: at + 600000 }])
  const next = +new Date(2027, 0, 1, 12)
  recordMoment(local, { ...result, moment: { id: 'later', at: next } }, next)
  assert.equal(dailyMoments(local.moments, next, false).length, 1)
  assert.equal(dailyMoments(local.moments, next, true).length, 2)
  assert.equal(expireMoments(local, +new Date(2027, 0, 6, 23, 59)), false)
  assert.equal(expireMoments(local, +new Date(2027, 0, 7)), true)
  assert.deepEqual(local.moments, [{ id: 'later', at: next }])
})
