import test from 'node:test'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'
import { WebSocket } from 'ws'

const minute = 60000,
  day = 1440 * minute
const options = { bundle: true, platform: 'node', target: 'node22' }
const { outputFiles } = await build({
  ...options,
  entryPoints: ['apps/server/src/moments.ts'],
  format: 'esm',
  write: false,
})
const { Wishes, publicMoment } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('wishes require two different members in one room; bursts do not extend the window', () => {
  const wishes = new Wishes()
  const room = { id: 'one' },
    other = { id: 'two' }
  const now = 1000000
  const noMatch = () => assert.fail('unexpected match')
  wishes.touch(room, 0, 'start', now, noMatch)
  wishes.touch(other, 1, 'start', now + 1, noMatch)
  wishes.touch(room, 0, 'double', now + 2000, noMatch)
  wishes.touch(room, 0, 'start', now + 9 * minute, noMatch)
  const boundary = now + 10 * minute
  wishes.touch(room, 1, 'later', boundary, noMatch)
  wishes.touch(room, 0, 'double', boundary + 1, noMatch)
  // Same ID on different sides denotes independent device commands.
  const at = boundary + 10 * minute - 1
  const save = (m) => {
    room.moment = m
  }
  assert.ok(wishes.touch(room, 0, 'later', at, save))
  const visible = { id: room.moment.id, at }
  assert.deepEqual(publicMoment(room.moment, at + day - 1), visible)
  assert.equal(publicMoment(room.moment, at + day), undefined)
  wishes.touch(room, 0, 'early', at + 10 * minute - 1, noMatch)
  wishes.touch(room, 1, 'new', at + 10 * minute, noMatch)
  wishes.touch(room, 0, 'early', at + 10 * minute + 1, noMatch)
  assert.ok(wishes.touch(room, 0, 'next', at + 10 * minute + 2, save))
  assert.notEqual(room.moment.id, visible.id)
})

test('a failed save consumes neither touch; unpair and expiry clear private state', () => {
  const wishes = new Wishes()
  const room = { id: 'retry' }
  const noMatch = () => assert.fail('unexpected match')
  wishes.touch(room, 0, 'a', 100, noMatch)
  assert.throws(
    () =>
      wishes.touch(room, 1, 'b', 200, () => {
        throw Error('write failed')
      }),
    /write failed/,
  )
  assert.ok(
    wishes.touch(room, 1, 'b', 300, (m) => {
      room.moment = m
    }),
  )
  wishes.touch(room, 0, 'c', 11 * minute, noMatch)
  wishes.forget(room.id)
  assert.equal(wishes.seen(room, 0, 'c', 11 * minute), false)
  wishes.touch(room, 1, 'd', 12 * minute, noMatch)
  wishes.sweep(12 * minute + day)
  assert.equal(wishes.seen(room, 1, 'd', 12 * minute + day), false)
})

async function service(t) {
  const dir = mkdtempSync(join(tmpdir(), 'deskpet-moments-'))
  const bundle = join(dir, 'server.cjs')
  let child, port
  const sockets = new Set()
  async function stop() {
    for (const socket of sockets) socket.terminate()
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit')
      child.kill()
      await done
    }
  }
  t.after(async () => {
    await stop()
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  await build({ ...options, entryPoints: ['apps/server/src/main.ts'], outfile: bundle })
  async function restart() {
    await stop()
    child = fork(bundle, {
      execArgv: ['--require', './tests/network-clock.cjs'],
      windowsHide: true,
      env: { HOST: '127.0.0.1', PORT: '0', DATA_DIR: dir },
    })
    const signal = AbortSignal.timeout(5000)
    do {
      const [message] = await once(child, 'message', { signal })
      port = message.port
    } while (!port)
  }
  await restart()
  async function advance(ms) {
    const signal = AbortSignal.timeout(5000)
    child.send({ advance: ms })
    while (true) {
      const [m] = await once(child, 'message', { signal })
      if (m.advanced === ms) return
    }
  }
  const tokens = new Map()
  async function connect(name) {
    if (!tokens.has(name)) tokens.set(name, randomBytes(32).toString('hex'))
    const ws = new WebSocket('ws://127.0.0.1:' + port + '/world')
    sockets.add(ws)
    ws.on('close', () => sockets.delete(ws))
    const messages = []
    ws.on('message', (data) => messages.push(JSON.parse(data)))
    await once(ws, 'open')
    function send(command) {
      ws.send(JSON.stringify(command))
    }
    async function take(type, id) {
      const start = Date.now()
      while (Date.now() - start < 5000) {
        const index = messages.findIndex((m) => m.type === type && (!id || m.id === id))
        if (index >= 0) return messages.splice(index, 1)[0]
        await sleep(5)
      }
      throw Error(name + ': missing ' + type)
    }
    async function call(command) {
      const id = command.id ?? randomUUID()
      send({ ...command, id })
      return take('reply', id)
    }
    async function silent() {
      // A round trip is a barrier for preceding frames on this same socket.
      send({ kind: 'ping', sent: 0 })
      await take('pong')
      assert.deepEqual(messages, [])
    }
    send({ kind: 'hello', name, token: tokens.get(name) })
    const { view } = await take('sync')
    return { call, take, silent, view, close: () => ws.terminate() }
  }
  function snapshot() {
    const db = new DatabaseSync(join(dir, 'world.sqlite'), { readOnly: true })
    try {
      return {
        rooms: db
          .prepare('SELECT data FROM rooms')
          .all()
          .map((row) => JSON.parse(row.data)),
        receipts: db.prepare('SELECT count(*) AS n FROM receipts').get().n,
      }
    } finally {
      db.close()
    }
  }
  return { connect, advance, restart, snapshot }
}

async function pair(a, b) {
  await a.call({ kind: 'invite' })
  const { code } = await a.take('code')
  await b.call({ kind: 'join', code })
  await b.take('note')
  const { request } = await a.take('request')
  await a.call({ kind: 'approve', request })
  const { view } = await a.take('sync')
  const peer = (await b.take('sync')).view
  assert.ok(view.wishEnabled && peer.wishEnabled)
  assert.equal(peer.room, view.room)
  assert.ok(!view.moment && !peer.moment)
  return view
}

test('only a mutual moment is durable and visible, with no world revision or receipt side channel', async (t) => {
  const { connect, restart, advance, snapshot } = await service(t)
  let a = await connect('a'),
    b = await connect('b')
  const { room, world } = await pair(a, b)
  const wish = async (sender, id) => {
    const reply = await sender.call({ kind: 'wish', room, id, revision: -1 })
    assert.deepEqual(reply, { type: 'reply', id })
  }
  const original = snapshot()
  for (const id of ['private', 'private', 'burst-1', 'burst-2']) await wish(a, id)
  await b.silent()
  await a.silent()
  assert.deepEqual(snapshot(), original)

  // Restart removes the unilateral intent. Reconnect alone neither creates
  // a match nor leaks what was clicked before the restart.
  await restart()
  a = await connect('a')
  b = await connect('b')
  await wish(b, 'b1')
  await a.silent()
  assert.deepEqual(snapshot(), original)
  await wish(a, 'a1')
  const shared = await a.take('sync')
  const first = shared.view.moment
  assert.deepEqual(Object.keys(first).sort(), ['at', 'id'])
  assert.ok(first.id && first.at <= shared.now && first.at > 0)
  assert.deepEqual(shared.view.world, world)
  assert.deepEqual((await b.take('sync')).view.moment, first)
  const committed = snapshot()
  assert.equal(committed.receipts, 0)
  assert.deepEqual(committed.rooms[0].world, world)
  assert.ok(!JSON.stringify(committed).includes('private'))
  await wish(a, 'cool-a')
  await wish(b, 'cool-b')
  await b.silent()
  await a.silent()
  assert.deepEqual(snapshot(), committed)

  await restart()
  a = await connect('a')
  b = await connect('b')
  assert.deepEqual(a.view.moment, first)
  assert.deepEqual(b.view.moment, first)
  await wish(a, 'restarted')
  await wish(b, 'restarted')
  await advance(11 * minute)
  await wish(a, 'a1')
  await wish(b, 'b1')
  await wish(a, 'a2')
  await a.silent()
  await b.silent()
  assert.deepEqual(snapshot(), committed)
  a.close()
  await wish(b, 'b2')
  const second = (await b.take('sync')).view.moment
  assert.notEqual(second.id, first.id)
  assert.ok(!JSON.stringify(snapshot()).includes(first.id))
  a = await connect('a')
  assert.deepEqual(a.view.moment, second)
  const place = { id: 'ordinary', kind: 'place', x: -0.5, room, revision: world.rev }
  assert.ok((await a.call({ ...place, id: 'a2' })).error)
  assert.ok(!(await a.call(place)).error)
  assert.ok((await a.call({ id: place.id, kind: 'wish', room })).error)
  assert.deepEqual((await b.take('sync')).view.moment, second)
  await a.take('sync')
  await advance(day + 1)
  for (const c of [a, b]) {
    const { view } = await c.take('sync')
    assert.equal(view.moment, undefined)
    assert.equal(view.world.rev, world.rev + 1)
  }
  assert.equal(snapshot().rooms[0].moment, undefined)
  await wish(a, 'last')
  await a.call({ kind: 'leave', room })
  for (const c of [a, b]) assert.equal((await c.take('sync')).view, null)
  assert.deepEqual(snapshot(), { rooms: [], receipts: 0 })
  const next = await pair(a, b)
  assert.ok((await a.call({ kind: 'wish', room })).error)
  assert.ok(!(await b.call({ kind: 'wish', room: next.room })).error)
  await a.silent()
})

test('simultaneous wishes preserve an existing gift reservation and deliver only one match', async (t) => {
  const { connect, snapshot, advance } = await service(t)
  const a = await connect('a'),
    b = await connect('b')
  const { room } = await pair(a, b)
  assert.ok(!(await a.call({ kind: 'send', template: 'sweet', room })).error)
  const reserved = (await a.take('sync')).view.world
  assert.equal(reserved.trip.kind, 'carry')
  await b.take('sync')
  const command = { kind: 'wish', room, id: 'same-id-on-two-devices' }
  const replies = await Promise.all([
    a.call(command),
    b.call(command),
    a.call(command),
    b.call(command),
  ])
  assert.ok(replies.every((r) => !r.error))
  const left = (await a.take('sync')).view,
    right = (await b.take('sync')).view
  assert.ok(left.moment)
  assert.deepEqual(left.moment, right.moment)
  assert.deepEqual(left.world, reserved)
  assert.deepEqual(right.world, reserved)
  assert.equal(snapshot().receipts, 1)
  await a.silent()
  await b.silent()
  await advance(3000)
  const delivered = (await b.take('sync')).view
  assert.deepEqual(delivered.inbox, reserved.shares)
  assert.deepEqual(delivered.moment, left.moment)
  assert.equal(delivered.world.trip, null)
})
