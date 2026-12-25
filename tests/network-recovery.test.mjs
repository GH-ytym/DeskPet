import test from 'node:test'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket, WebSocketServer } from 'ws'

const host = '127.0.0.1'
const url = (port) => 'ws://' + host + ':' + port + '/world'

async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'deskpet-network-'))
  const child = fork('dist/server.cjs', {
    windowsHide: true,
    execArgv: ['--require', './tests/network-clock.cjs'],
    env: { HOST: host, PORT: '0', DATA_DIR: dir },
  })
  const sockets = new Set()
  const relays = []
  t.after(async () => {
    for (const socket of sockets) socket.terminate()
    await Promise.all(relays.map((server) => new Promise((resolve) => server.close(resolve))))
    if (child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit')
      child.kill()
      await done
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  const messages = []
  child.on('message', (m) => messages.push(m))
  async function wait(queue, match, label) {
    const limit = performance.now() + 5000
    while (performance.now() < limit) {
      const index = queue.findIndex(match)
      if (index >= 0) return queue.splice(index, 1)[0]
      assert.equal(child.exitCode, null, 'service exited')
      await sleep(5)
    }
    throw Error('timeout: ' + label)
  }
  const { port } = await wait(messages, (m) => m.port, 'service port')
  async function advance(ms) {
    child.send({ advance: ms })
    await wait(messages, (m) => m.advanced === ms, 'clock change')
  }
  function track(ws) {
    sockets.add(ws)
    ws.on('error', () => ws.terminate())
    ws.on('close', () => sockets.delete(ws))
    return ws
  }
  // Forward real frames in both directions; never synthesize a server response.
  async function relay({ delay = 0, dropId } = {}) {
    const server = new WebSocketServer({ host, port: 0, path: '/world' })
    relays.push(server)
    const lost = []
    server.on('connection', (down) => {
      track(down)
      const up = track(new WebSocket(url(port)))
      for (const [source, target] of [
        [down, up],
        [up, down],
      ]) {
        source.on('close', () => target.terminate())
        source.on('message', (data) => {
          if (source === up && dropId) {
            const frame = JSON.parse(data)
            if (frame.type === 'reply' && frame.id === dropId) {
              lost.push(frame)
              return down.terminate()
            }
          }
          const send = () => {
            if (target.readyState === WebSocket.OPEN) target.send(data, { binary: false })
          }
          const forward = () => (delay ? setTimeout(send, delay).unref() : send())
          if (target.readyState === WebSocket.CONNECTING) target.once('open', forward)
          else forward()
        })
      }
    })
    await once(server, 'listening')
    return { via: server.address().port, lost }
  }
  const tokens = new Map()
  async function connect(name, via = port) {
    if (!tokens.has(name)) tokens.set(name, randomBytes(32).toString('hex'))
    const socket = track(new WebSocket(url(via)))
    const inbox = []
    socket.on('message', (data) => inbox.push(JSON.parse(data)))
    const take = (type, match = () => true) =>
      wait(inbox, (m) => m.type === type && match(m), name + ' ' + type)
    const send = (a) => socket.send(JSON.stringify(a))
    async function call(a) {
      const id = a.id ?? randomUUID()
      send({ ...a, id })
      return take('reply', (m) => m.id === id)
    }
    await once(socket, 'open')
    send({ kind: 'hello', name, token: tokens.get(name) })
    const { view } = await take('sync')
    const closed = () => once(socket, 'close', { signal: AbortSignal.timeout(5000) })
    async function disconnect() {
      const done = closed()
      socket.terminate()
      await done
    }
    return { disconnect, take, call, send, inbox, view, closed }
  }
  return { advance, relay, connect }
}

async function pair(a, b) {
  assert.ok(!(await a.call({ kind: 'invite' })).error)
  const { code } = await a.take('code')
  assert.ok(!(await b.call({ kind: 'join', code })).error)
  const { request } = await a.take('request')
  assert.ok(!(await a.call({ kind: 'approve', request })).error)
  const { view } = await a.take('sync')
  assert.equal((await b.take('sync')).view.room, view.room)
  return view
}

test('expired codes and already pending approvals cannot grant a room', async (t) => {
  const { connect, advance } = await fixture(t)
  const a = await connect('a'),
    b = await connect('b')
  for (const pending of [false, true]) {
    await a.call({ kind: 'invite' })
    const { code } = await a.take('code')
    if (pending) assert.ok(!(await b.call({ kind: 'join', code })).error)
    const request = pending ? (await a.take('request')).request : null
    await advance(301000)
    if (pending) assert.match((await a.call({ kind: 'approve', request })).error, /过期/)
    assert.match((await b.call({ kind: 'join', code })).error, /无效/)
    await a.take('note', (m) => m.text.includes('过期'))
  }
  assert.equal((await connect('b')).view, null)
})

test('200 ms injected RTT: disconnect in flight, reconnect to settled ball without replay', async (t) => {
  const { connect, relay } = await fixture(t)
  const { via } = await relay({ delay: 100 })
  const a = await connect('a'),
    b = await connect('b', via)
  const { room, world } = await pair(a, b)
  const sent = performance.now()
  b.send({ kind: 'ping', sent })
  await b.take('pong', (m) => m.sent === sent)
  const rtt = performance.now() - sent
  t.diagnostic('loopback relay RTT: ' + Math.round(rtt) + ' ms')
  assert.ok(rtt >= 180)
  const launch = { kind: 'throw', room, revision: world.rev, x: -0.3, y: 0.12, vx: 0.8, vy: 1.2 }
  assert.ok(!(await a.call(launch)).error)
  const flight = (await b.take('sync')).view.world
  assert.equal(flight.trip.kind, 'chase')
  assert.ok(flight.ball.at && flight.ball.vx > 0)
  await b.disconnect()
  // The ball and chase finish in real time with B disconnected.
  const final = await a.take('sync', (m) => !m.view.world.trip)
  const back = await connect('b', via)
  const landed = back.view.world
  assert.equal(landed.trip, null)
  assert.equal(landed.ball.at, 0)
  assert.ok(landed.ball.x > 0 && landed.pet > 0 && landed.rev > flight.rev)
  assert.deepEqual(landed, final.view.world)
  assert.ok(!(await back.call({ kind: 'place', x: 0.4, room, revision: landed.rev })).error)
  assert.ok(back.inbox.every((m) => !m.view || !m.view.world.ball.at))
})

test('lost committed reply: retry after cooldown, offline peer collects just once after automatic return', async (t) => {
  const { connect, relay, advance } = await fixture(t)
  const id = randomUUID()
  const { via, lost } = await relay({ dropId: id })
  const a = await connect('a', via),
    b = await connect('b')
  const { room } = await pair(a, b)
  await b.disconnect()
  const command = { kind: 'send', template: 'sweet', id, room }
  const dropped = a.closed()
  a.send(command)
  await dropped
  assert.deepEqual(lost, [{ type: 'reply', id }])
  assert.ok(!a.inbox.some((m) => m.type === 'reply' && m.id === id))
  await advance(15000)
  const sender = await connect('a')
  const before = sender.view.world
  assert.ok(before.pet > 0 && before.returnAt && !before.trip)
  assert.equal(before.shares.length, 1)
  assert.ok(!(await sender.call(command)).error)
  assert.deepEqual((await sender.take('sync')).view.world, before)
  await advance(190000)
  const home = (await sender.take('sync')).view.world
  assert.ok(home.pet < 0 && home.ball.x < 0 && !home.trip && !home.returnAt)
  const receiver = await connect('b')
  assert.deepEqual(receiver.view.world, home)
  assert.deepEqual(receiver.view.inbox, before.shares)
  const collect = { kind: 'collect', room, giftId: before.shares[0].id, id: randomUUID() }
  assert.ok(!(await receiver.call(collect)).error)
  assert.ok(!(await receiver.call(collect)).error)
  await advance(190000)
  const again = await connect('b')
  assert.deepEqual(again.view.inbox, [])
  assert.deepEqual(again.view.world, home)
  assert.ok(!sender.inbox.some((m) => m.type === 'sync'))
})
