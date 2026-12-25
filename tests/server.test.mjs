import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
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
    env: { ...process.env, PORT: String(port), DATA_DIR: dir },
  })
  server.stderr.pipe(process.stderr)
  await Promise.race([
    once(server.stdout, 'data'),
    pause(5000).then(() => {
      throw Error('server timeout')
    }),
  ])
}
async function client(name, token = randomBytes(32).toString('hex')) {
  const socket = new WebSocket('ws://127.0.0.1:' + port + '/world')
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
    assert.ok(!(await a.call(command)).error)
    assert.ok((await a.call({ ...command, template: 'sweet' })).error)
    const done = once(server, 'exit')
    server.kill()
    await done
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
    assert.ok(!(await reB.call({ kind: 'collect', room, giftId })).error)
    await pause(150)
    assert.ok(!reA.messages.some((m) => m.type === 'sync'))
    await reB.call({ room, kind: 'leave' })
    await reA.wait((m) => m.type === 'sync' && !m.view)
    assert.ok((await reA.call(command)).error)
  } finally {
    for (const socket of sockets) socket.terminate()
    server?.kill()
  }
})
