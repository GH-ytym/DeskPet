import test from 'node:test'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { on, once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { build } from 'esbuild'
import { WebSocket } from 'ws'

test(
  'same-name pairing words belong only to the two pending screens, never to approval or storage',
  { timeout: 15000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'deskpet-pairing-'))
    const bundle = join(dir, 'server.cjs')
    const sockets = []
    let child
    t.after(async () => {
      for (const ws of sockets) ws.terminate()
      if (child && child.exitCode === null && child.signalCode === null) {
        const exit = once(child, 'exit')
        child.kill()
        await exit
      }
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    })
    await build({
      entryPoints: ['apps/server/src/main.ts'],
      outfile: bundle,
      bundle: true,
      platform: 'node',
    })
    child = fork(bundle, {
      windowsHide: true,
      execArgv: ['--require', './tests/network-clock.cjs'],
      env: { HOST: '127.0.0.1', PORT: '0', DATA_DIR: dir },
    })
    const events = on(child, 'message', { signal: t.signal })
    let port
    while (!port) port = (await events.next()).value[0].port

    // Read in wire order: unexpected frames or extra words on any other message fail the test.
    async function client() {
      const ws = new WebSocket('ws://127.0.0.1:' + port + '/world')
      sockets.push(ws)
      const inbox = on(ws, 'message', { signal: t.signal, close: ['close'] })
      const send = (command) => {
        const id = randomUUID()
        ws.send(JSON.stringify({ ...command, id }))
        return id
      }
      async function next(type, withWords = false) {
        const frame = JSON.parse((await inbox.next()).value[0])
        assert.equal(frame.type, type)
        assert.equal('checkWords' in frame, withWords)
        return frame
      }
      async function reply(id, rejected = false) {
        const response = await next('reply')
        assert.equal(response.id, id)
        assert.equal(Boolean(response.error), rejected)
      }
      await once(ws, 'open')
      send({ kind: 'hello', name: '同名', token: randomBytes(32).toString('hex') })
      assert.equal((await next('sync')).view, null)
      return { send, next, reply }
    }
    const owner = await client(),
      guest = await client(),
      third = await client()
    async function apply() {
      const invite = owner.send({ kind: 'invite' })
      const { code } = await owner.next('code')
      await owner.reply(invite)
      const join = guest.send({ kind: 'join', code, checkWords: '客户端伪造' })
      const request = await owner.next('request', true)
      const waiting = await guest.next('note', true)
      await guest.reply(join)
      assert.equal(request.name, '同名')
      assert.equal(waiting.text, '等 同名 确认配对')
      assert.equal(waiting.checkWords, request.checkWords)
      assert.match(request.checkWords, /^\p{Script=Han}{2} · \p{Script=Han}{2}$/u)
      const [first, second] = request.checkWords.split(' · ')
      assert.notEqual(first, second)
      assert.ok(!('request' in waiting))
      await third.reply(third.send({ kind: 'join', code }), true)
      return request
    }
    const original = await apply()
    await owner.reply(owner.send({ kind: 'approve', request: original.checkWords }), true)
    await third.reply(third.send({ kind: 'approve', request: original.request }), true)
    const cancel = guest.send({ kind: 'cancel' })
    for (const c of [owner, guest]) assert.match((await c.next('note')).text, /取消/)
    await guest.reply(cancel)
    const expired = await apply()
    assert.notEqual(original.request, expired.request)
    await owner.reply(owner.send({ kind: 'approve', request: original.request }), true)
    child.send({ advance: 301000 })
    for (const c of [owner, guest]) assert.match((await c.next('note')).text, /过期/)
    await owner.reply(owner.send({ kind: 'approve', request: expired.request }), true)

    const valid = await apply()
    // A legacy client sends only the original request ID.
    const approve = owner.send({ kind: 'approve', request: valid.request })
    const { view } = await owner.next('sync')
    const peer = (await guest.next('sync')).view
    assert.ok(view.room && peer.room === view.room)
    await owner.reply(approve)
    const db = new DatabaseSync(join(dir, 'world.sqlite'), { readOnly: true })
    try {
      const { data } = db.prepare('SELECT data FROM rooms WHERE id=?').get(view.room)
      const retained = data + JSON.stringify([view, peer])
      assert.ok(!retained.includes('checkWords'))
      for (const prompt of [original, expired, valid])
        assert.ok(!retained.includes(prompt.checkWords))
      assert.equal(db.prepare('SELECT count(*) AS n FROM receipts').get().n, 0)
    } finally {
      db.close()
    }
    const leave = owner.send({ kind: 'leave', room: view.room })
    for (const c of [owner, guest]) assert.equal((await c.next('sync')).view, null)
    await owner.reply(leave)
    await owner.reply(owner.send({ kind: 'approve', request: valid.request }), true)
  },
)
