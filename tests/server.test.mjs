import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
const port = Number(process.env.TEST_PORT || 42187)
const dir = resolve('.data/test-' + randomUUID())
mkdirSync(dir, { recursive: true })
let server
const sockets = []
async function boot() {
  server = spawn(process.execPath, ['dist/server.cjs'], {
    windowsHide: true,
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_DIR: dir },
  })
  server.stderr.pipe(process.stderr)
  await Promise.race([
    once(server.stdout, 'data'),
    pause(5000, undefined, { ref: false }).then(() => {
      throw Error('server timeout')
    }),
  ])
}
async function shutdown() {
  for (const socket of sockets.splice(0)) socket.terminate()
  if (!server || server.exitCode !== null || server.signalCode !== null) return
  const done = once(server, 'exit')
  server.kill()
  await done
}
after(async () => {
  await shutdown()
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
})
async function client(name, token = randomBytes(32).toString('hex')) {
  const tlsPort = Number(process.env.TEST_TLS_PORT)
  const socket = new WebSocket(
    (tlsPort ? 'wss' : 'ws') + '://127.0.0.1:' + (tlsPort || port) + '/world',
  )
  sockets.push(socket)
  const messages = []
  socket.on('message', (s) => messages.push(JSON.parse(s)))
  await once(socket, 'open')
  const send = (a) => socket.send(JSON.stringify(a))
  const wait = async (pred) => {
    const stop = Date.now() + 5000
    while (Date.now() < stop) {
      const i = messages.findIndex(pred)
      if (i !== -1) return messages.splice(i, 1)[0]
      await pause(15)
    }
    throw Error('missing server response to ' + name)
  }
  send({ kind: 'hello', name, token })
  const view = (await wait((m) => m.type === 'sync')).view
  const call = async (a) => {
    const id = a.id || randomUUID()
    send({ ...a, id })
    return await wait((m) => m.type === 'reply' && m.id === id)
  }
  return { call, wait, view, token, messages }
}
test('legacy receipts survive upgrade, and a failed receipt write rolls back the world', async () => {
  const db = new DatabaseSync(resolve(dir, 'world.sqlite'))
  const token = randomBytes(32).toString('hex')
  const hash = (s) => createHash('sha256').update(s).digest('hex')
  const room = randomUUID()
  const command = { kind: 'send', template: 'sweet', room, id: 'legacy' }
  const data = {
    id: room,
    keys: [hash(token), randomUUID()],
    names: ['legacy', 'peer'],
    world: {
      rev: 1,
      pet: -0.39,
      ball: { x: -0.18, y: 0, vx: 0, vy: 0, at: 0 },
      trip: null,
      returnAt: 0,
      shares: [],
    },
    inbox: [],
    moods: [
      { value: '', until: 0 },
      { value: '', until: 0 },
    ],
  }
  try {
    db.exec(`
      CREATE TABLE rooms(id TEXT PRIMARY KEY,a TEXT NOT NULL,b TEXT NOT NULL,data TEXT NOT NULL);
      CREATE TABLE receipts(room TEXT,actor TEXT,command TEXT,digest TEXT,at INTEGER,PRIMARY KEY(room,actor,command));
      CREATE TRIGGER fail_write BEFORE INSERT ON receipts WHEN NEW.command='rollback'
      BEGIN SELECT RAISE(ABORT,'simulated write error'); END;
    `)
    db.prepare('INSERT INTO rooms VALUES(?,?,?,?)').run(room, ...data.keys, JSON.stringify(data))
    db.prepare('INSERT INTO receipts VALUES(?,?,?,?,?)').run(
      room,
      data.keys[0],
      command.id,
      hash(JSON.stringify(command)),
      Date.now(),
    )
    await boot()
    const a = await client('legacy', token)
    assert.ok(!(await a.call(command)).error)
    assert.ok((await a.call({ ...command, id: 'rollback' })).error)
    const snapshot = JSON.parse(db.prepare('SELECT data FROM rooms WHERE id=?').get(room).data)
    assert.deepEqual(snapshot, data)
    assert.throws(
      () =>
        db.prepare('INSERT INTO rooms VALUES(?,?,?,?)').run('other', 'third', data.keys[0], '{}'),
      /already paired/,
    )
    assert.ok(!(await a.call({ ...command, id: 'accepted' })).error)
    await a.call({ kind: 'leave', room })
    assert.equal(db.prepare('SELECT count(*) AS n FROM receipts WHERE room=?').get(room).n, 0)
  } finally {
    await shutdown()
    db.close()
  }
})
test('only a live, distinct guest can be approved; superseded invites notify both sides', async () => {
  try {
    await boot()
    const owner = await client('owner')
    const guest = await client('guest')
    await owner.call({ kind: 'invite' })
    const { code } = await owner.wait((m) => m.type === 'code')
    assert.ok((await owner.call({ kind: 'join', code })).error)
    await guest.call({ kind: 'join', code })
    const { request } = await owner.wait((m) => m.type === 'request')
    const replacement = await client('replacement', guest.token)
    await owner.wait((m) => m.type === 'note' && m.text.includes('取消'))
    assert.ok((await owner.call({ kind: 'approve', request })).error)
    assert.ok((await replacement.call({ kind: 'join', code })).error)
    await owner.call({ kind: 'invite' })
    const second = await owner.wait((m) => m.type === 'code')
    await replacement.call({ kind: 'join', code: second.code })
    await owner.wait((m) => m.type === 'request')
    await owner.call({ kind: 'invite' })
    await replacement.wait((m) => m.type === 'note' && m.text.includes('取消'))
  } finally {
    await shutdown()
  }
})
test('real sockets: pairing consent, idempotency, private inbox, restart, revocation', async () => {
  try {
    await boot()
    const a = await client('a'),
      b = await client('b'),
      other = await client('outside')
    await a.call({ kind: 'invite' })
    const { code } = await a.wait((m) => m.type === 'code')
    await b.call({ kind: 'join', code })
    assert.equal(b.view, null)
    const { request } = await a.wait((m) => m.type === 'request')
    assert.ok((await other.call({ kind: 'approve', request })).error)
    await a.call({ kind: 'approve', request })
    const { room } = (await a.wait((m) => m.view?.partner === 'b')).view
    assert.ok((await other.call({ kind: 'join', code })).error)
    assert.ok((await other.call({ kind: 'send', room, template: 'sweet' })).error)
    const command = { room, kind: 'send', id: 'same', template: 'luck' }
    assert.ok(!(await a.call(command)).error)
    assert.ok(!(await a.call({ template: 'luck', id: 'same', room, kind: 'send' })).error)
    assert.ok(!(await a.call(command)).error)
    assert.ok((await a.call({ ...command, template: 'sweet' })).error)
    const rejected = { ...command, id: 'too-early' }
    const rejection = (await a.call(rejected)).error
    assert.match(rejection, /刚送过/)
    await shutdown()
    await boot()
    const reA = await client('a', a.token),
      reB = await client('b', b.token)
    assert.ok(!(await reA.call(command)).error)
    const v = reB.view.inbox.length ? reB.view : (await reB.wait((m) => m.view?.inbox.length)).view
    assert.equal(v.inbox.length, 1)
    assert.equal(v.world.shares.length, 1)
    const giftId = v.inbox[0].id
    assert.ok((await reA.call({ kind: 'collect', room, giftId })).error)
    reA.messages.length = 0
    const collect = { kind: 'collect', room, giftId, id: 'collect-once' }
    assert.ok(!(await reB.call(collect)).error)
    assert.ok(!(await reB.call(collect)).error)
    await pause(150)
    assert.ok(!reA.messages.some((m) => m.type === 'sync'))
    await shutdown()
    // Simulate waking up after an interrupted trip and a long offline queue.
    const db = new DatabaseSync(resolve(dir, 'world.sqlite'))
    try {
      const data = JSON.parse(db.prepare('SELECT data FROM rooms WHERE id=?').get(room).data)
      const at = Date.now() - 300000
      data.world.returnAt = at + 180000
      data.world.trip = { kind: 'carry', from: -0.39, start: at - 1150, end: at, priorReturn: 0 }
      const gift = { ...v.inbox[0], at, arrives: at + 2100 }
      const expired = { ...gift, id: 'expired', at: Date.now() - 8 * 86400000 }
      data.world.shares = [expired]
      data.inbox = [expired, { ...gift, id: 'first' }, { ...gift, id: 'second' }]
      db.prepare('UPDATE rooms SET data=? WHERE id=?').run(JSON.stringify(data), room)
    } finally {
      db.close()
    }
    await boot()
    const home = await client('a', a.token)
    assert.equal(home.view.world.trip, null)
    assert.ok(home.view.world.pet < 0)
    assert.equal(home.view.world.returnAt, 0)
    assert.deepEqual(home.view.world.shares, [])
    assert.equal((await home.call(rejected)).error, rejection)
    const receiver = await client('b', b.token)
    assert.deepEqual(
      receiver.view.inbox.map((g) => g.id),
      ['first'],
    )
    await receiver.call({ kind: 'collect', room, giftId: 'first' })
    const next = await receiver.wait((m) => m.view?.inbox.length)
    assert.deepEqual(
      next.view.inbox.map((g) => g.id),
      ['second'],
    )
    assert.equal(next.view.world.rev, home.view.world.rev)
    assert.ok(!home.messages.some((m) => m.type === 'sync'))
    await receiver.call({ room, kind: 'leave' })
    await home.wait((m) => m.type === 'sync' && !m.view)
    assert.ok((await home.call(command)).error)
  } finally {
    await shutdown()
  }
})
