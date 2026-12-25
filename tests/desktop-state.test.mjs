import { build } from 'esbuild'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './apps/desktop/src/renderer/world-clock'; export * from './apps/desktop/src/renderer/inbox'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const { WorldClock, pruneInbox, takePlate } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('world clock favors low RTT and never replays a leg after a delayed response', () => {
  const clock = new WorldClock()
  const epoch = 1800000000000
  clock.reset(epoch, 0)
  clock.observe(epoch + 103, 6, 100)
  clock.observe(epoch + 370, 180, 400)
  clock.observe(epoch + 790, 360, 800)
  clock.observe(epoch + 2000, 3000, 1000)
  assert.equal(clock.read(2000), epoch + 2006)
  clock.observe(epoch + 18900, 200, 19100)
  let last = clock.read(19100)
  for (let t = 19101; t < 21200; t++) {
    const now = clock.read(t)
    assert.ok(now > last && now - last < 1.1)
    last = now
  }
  assert.equal(clock.read(21200), epoch + 21100)
  clock.reset(epoch + 86400000, 22000)
  assert.equal(clock.read(22001), epoch + 86400001)
})
const room = 'test-room'
const week = 7 * 86400000
const gift = (id, at = 0) => ({ id, at, template: 'sweet' })
test('a paused, expired plate and its queue cannot swallow the next week of gifts', () => {
  const inbox = { room, plate: gift('a'), received: [gift('b')], inboxPaused: true, events: [] }
  assert.equal(pruneInbox(inbox, week - 1), false)
  assert.equal(pruneInbox(inbox, week), true)
  assert.ok(!inbox.plate && !inbox.received.length && !inbox.inboxPaused)
  inbox.received.push(gift('c', week))
  assert.equal(takePlate(inbox, room, false, week).gift.id, 'c')
  assert.equal(inbox.events.length, 1)
})
test('switching to focus during local persistence rolls back only the selected item', () => {
  const events = Array.from({ length: 160 }, (_, i) => ({ at: i, text: 'saved', room }))
  const state = { room, received: [gift('first'), gift('second')], events }
  const attempt = takePlate(state, room, false, 123)
  assert.ok(state.inboxPaused)
  state.received.push(gift('later'))
  attempt.rollback()
  attempt.rollback()
  assert.deepEqual(state.events, events)
  assert.deepEqual(
    state.received.map((g) => g.id),
    ['first', 'second', 'later'],
  )
  assert.ok(!state.plate)
  assert.ok(takePlate(state, room, false, 456))
  assert.equal(takePlate(state, room, false, 457), undefined)
  const next = takePlate(state, room, true, 458)
  assert.equal(next.gift.id, 'second')
  state.room = 'new'
  state.plate = undefined
  state.events = []
  state.received = []
  next.rollback()
  assert.equal(state.events.length + state.received.length, 0)
  assert.ok(!state.plate)
})
