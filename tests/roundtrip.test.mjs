// Protocol rehearsal of docs/device-acceptance.md, not a two-machine or timing
// sign-off. Focus, touch, reminder approval and screen continuity are UI checks.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { WebSocket } from 'ws'

function mailbox(source, decode = (value) => value) {
  const queue = []
  source.on('message', (raw) => queue.push(decode(raw)))
  return async (match, label) => {
    const signal = AbortSignal.timeout(5000)
    for (;;) {
      const i = queue.findIndex(match)
      if (i >= 0) return queue.splice(i, 1)[0]
      await once(source, 'message', { signal }).catch((error) => {
        throw Error('Waiting for ' + label, { cause: error })
      })
    }
  }
}

async function worldService(t) {
  const dir = mkdtempSync(join(tmpdir(), 'deskpet-roundtrip-'))
  // Freeze only the child wall clock before loading the existing clock controls.
  // IPC, socket traffic, the scheduler and SQLite remain real, including the
  // exact 2099/2100 ms delivery and 9999/10000 ms cooldown boundaries under load.
  const clock = new URL('./network-clock.cjs', import.meta.url)
  const setup =
    'const now = Date.now(); Date.now = () => now; await import(' + JSON.stringify(clock.href) + ')'
  const child = fork('dist/server.cjs', {
    execArgv: ['--import', 'data:text/javascript,' + encodeURIComponent(setup)],
    env: { HOST: '127.0.0.1', PORT: '0', DATA_DIR: dir },
    windowsHide: true,
  })
  const receive = mailbox(child)
  const sockets = []
  let db
  t.after(async () => {
    for (const socket of sockets) socket.terminate()
    db?.close()
    if (child.exitCode === null && child.signalCode === null) {
      const ended = once(child, 'exit')
      child.kill()
      await ended
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const { port } = await receive((m) => m.port, 'port')
  await receive((m) => m === 'ready', 'ready')
  db = new DatabaseSync(join(dir, 'world.sqlite'), { readOnly: true })
  const step = async (advance) => {
    child.send({ advance })
    await receive((m) => m.advanced === advance, 'clock step')
  }
  async function connect(name) {
    const socket = new WebSocket('ws://127.0.0.1:' + port + '/world')
    sockets.push(socket)
    const read = mailbox(socket, (data) => JSON.parse(data))
    const send = (message) => socket.send(JSON.stringify(message))
    const take = (type) => read((m) => m.type === type, name + ' ' + type)
    await once(socket, 'open')
    send({ kind: 'hello', name, token: randomBytes(32).toString('hex') })
    assert.equal((await take('sync')).view, null)
    return {
      take,
      async call(command, expected) {
        const id = command.id ?? randomUUID()
        send({ ...command, id })
        const reply = await take('reply')
        assert.equal(reply.id, id)
        if (expected) assert.match(reply.error, expected)
        else assert.equal(reply.error, undefined, name + ' ' + command.kind + ': ' + reply.error)
        return reply.error ?? null
      },
    }
  }
  return { connect, db, step }
}

test(
  'ten uninterrupted paired rounds: chase, stop, carry, box, share back and return',
  { timeout: 45000 },
  async (t) => {
    const { connect, db, step } = await worldService(t)
    const a = await connect('A'),
      b = await connect('B')
    const seats = [a, b]
    await a.call({ kind: 'invite' })
    const { code } = await a.take('code')
    await b.call({ kind: 'join', code })
    const { request, checkWords } = await a.take('request')
    assert.equal((await b.take('note')).checkWords, checkWords)
    await a.call({ kind: 'approve', request })
    const first = (await a.take('sync')).view
    const { room } = first
    let world = first.world
    const deliveries = new Set(),
      receipts = new Map()
    async function view(side, inbox = [], initial) {
      const v = initial ?? (await seats[side].take('sync')).view
      assert.equal(v.room, room)
      assert.equal(v.side, side)
      assert.deepEqual(v.inbox, inbox)
      return v.world
    }
    assert.deepEqual(await view(0, [], first), await view(1))
    async function transition(inboxA, inboxB) {
      const next = await view(0, inboxA)
      assert.deepEqual(next, await view(1, inboxB))
      assert.equal(next.rev, world.rev + 1)
      world = next
    }
    async function command(side, action, expected) {
      const c = { room, revision: world.rev, id: randomUUID(), ...action }
      const error = await seats[side].call(c, expected)
      if (receipts.has(c.id)) assert.equal(receipts.get(c.id), error)
      receipts.set(c.id, error)
      return c
    }
    function settled(side) {
      const sign = side ? 1 : -1
      assert.equal(world.trip, null)
      assert.equal(world.ball.at, 0)
      assert.ok(sign * world.ball.x > 0 && sign * world.pet > 0)
      assert.equal(Boolean(world.returnAt), !!side)
    }
    async function pass(from, early) {
      const direction = from ? -1 : 1
      const to = 1 - from
      settled(from)
      const launch = await command(from, {
        kind: 'throw',
        x: -0.3 * direction,
        y: 0.12,
        vx: 0.8 * direction,
        vy: 1.2,
      })
      await transition()
      assert.equal(world.trip.kind, 'chase')
      assert.equal(world.ball.vx, launch.vx)
      await command(from, launch)
      assert.deepEqual(await view(from), world)
      for (const seat of seats.keys())
        await command(seat, { kind: 'place', x: seat ? 0.4 : -0.4 }, /等线团/)
      await step(early ? 915 : 1450)
      await command(from, { kind: 'stop' }, /落地滚动/)
      await command(to, { kind: 'stop' })
      await transition()
      const distance = world.ball.x * direction
      assert.ok(early ? distance > 0.26 && distance < 0.3 : distance > 0.34 && distance < 0.37)
      assert.ok(Math.abs(world.pet * direction - distance - 0.12) < 1e-8)
      assert.equal(world.ball.at, 0)
      assert.equal(world.trip.kind, 'chase')
      await step(670)
      await transition()
      settled(to)
    }
    async function share(from, route, template) {
      const to = 1 - from
      const before = world
      const send = await command(from, { kind: 'send', template })
      await transition()
      const gift = world.shares.find((g) => g.from === from)
      assert.equal(gift.route, route)
      assert.equal(gift.template, template)
      assert.equal(deliveries.has(gift.id), false)
      if (route === 'pet') assert.equal(world.trip.kind, 'carry')
      else {
        assert.equal(world.pet, before.pet)
        assert.deepEqual(world.ball, before.ball)
        assert.equal(world.trip, null)
      }
      await command(from, send)
      assert.deepEqual(await view(from), world)
      const collect = { kind: 'collect', giftId: gift.id }
      await step(2099)
      await command(to, collect, /不可领取/)
      await step(1)
      if (route === 'pet') await transition(to === 0 ? [gift] : [], to === 1 ? [gift] : [])
      else assert.deepEqual(await view(to, [gift]), world)
      settled(to)
      await command(from, collect, /不可领取/)
      const receipt = await command(to, collect)
      await command(to, receipt)
      await command(to, collect, /不可领取/)
      deliveries.add(gift.id)
      return send
    }
    const saved = db.prepare('SELECT data FROM rooms WHERE id=?')
    let oldestSend
    for (let round = 0; round < 10; round++) {
      const early = round % 2 === 0
      await pass(0, early)
      await command(0, { kind: 'place', x: -0.4 }, /等线团/)
      await command(1, { kind: 'place', x: 0.45 })
      await transition()
      assert.equal(world.pet, 0.45)
      const carried = await share(1, 'pet', 'sweet')
      oldestSend ??= carried
      await step(7899)
      const tooSoon = await command(1, { kind: 'send', template: 'sweet' }, /刚送过/)
      await step(1)
      await command(1, tooSoon, /刚送过/)
      await command(1, carried)
      assert.deepEqual(await view(1), world)
      await share(1, 'box', 'sweet')
      await share(0, 'pet', 'luck')
      await pass(1, !early)
      const snapshot = JSON.parse(saved.get(room).data)
      assert.deepEqual(snapshot.inbox, [])
      assert.deepEqual(snapshot.world, world)
      assert.equal(deliveries.size, (round + 1) * 3)
      await step(10000)
    }
    // A stale receipt must outlive the visible history: this command is no
    // longer in world.shares, the sender is off cooldown and the room is idle.
    await command(1, oldestSend)
    assert.deepEqual(await view(1), world)
    assert.deepEqual(JSON.parse(saved.get(room).data).inbox, [])
    const rows = db.prepare('SELECT command,error FROM receipts WHERE room=?').all(room)
    assert.equal(rows.length, receipts.size)
    assert.deepEqual(new Map(rows.map((row) => [row.command, row.error])), receipts)
    t.diagnostic(
      'Loopback + child clock: 20 throws/stops, 20 carried gifts, 10 boxes, ' +
        deliveries.size +
        ' unique deliveries, ' +
        rows.length +
        ' distinct receipts',
    )
  },
)
