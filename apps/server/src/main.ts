import { createServer } from 'node:http'
import { createHash, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { Store, type Room } from './storage'
import { advance, fresh, perform, type Side } from '../../../packages/world/simulation'
import type { Command, ServerMessage } from '../../../packages/protocol/messages'

const dir = resolve(process.env.DATA_DIR || '.data')
mkdirSync(dir, { recursive: true })
const store = new Store(resolve(dir, 'world.sqlite'))
const server = createServer((req, res) => {
  res.statusCode = req.url === '/health' ? 200 : 404
  res.end(res.statusCode === 200 ? 'within-reach/1' : '')
})
const wss = new WebSocketServer({ server, path: '/world', maxPayload: 4096 })
type Client = { ws: WebSocket; key: string; name: string; alive: boolean }
const clients = new Map<string, Client>()
type Invite = { owner: Client; guest?: Client; until: number; request: string }
const invites = new Map<string, Invite>()
const attempts = new Map<string, { at: number; n: number }>()
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const say = (c: Client, msg: ServerMessage) => {
  if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(msg))
}
const note = (c: Client, text: string) => say(c, { type: 'note', text })
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg)
}
function cancel(c: Client, reason = '邀请已取消') {
  for (const [code, inv] of invites)
    if (inv.owner === c || inv.guest === c) {
      invites.delete(code)
      if (reason) {
        note(inv.owner, reason)
        if (inv.guest) note(inv.guest, reason)
      }
    }
}
function sync(c: Client, r = store.find(c.key)) {
  const now = Date.now()
  if (!r) return say(c, { type: 'sync', view: null, now })
  const i = r.keys.indexOf(c.key) as Side
  if (i < 0) return
  const m = r.moods[1 - i]
  say(c, {
    type: 'sync',
    now,
    view: {
      room: r.id,
      side: i,
      world: r.world,
      partner: r.names[1 - i],
      mood: m.until > now ? m.value : '',
      inbox: r.inbox.filter((g) => g.from !== i && g.arrives <= now),
    },
  })
}
function broadcast(r: Room) {
  for (const key of r.keys) {
    const c = clients.get(key)
    if (c) sync(c, r)
  }
}
function pair(c: Client, a: Command, ip: string) {
  if (a.kind === 'cancel') {
    cancel(c)
    return
  }
  if (a.kind === 'invite') {
    cancel(c, '')
    let code = ''
    do {
      code = String(randomInt(10000000, 100000000))
    } while (invites.has(code))
    const until = Date.now() + 300000
    invites.set(code, { owner: c, until, request: randomUUID() })
    say(c, { type: 'code', code, until })
    return
  }
  if (a.kind === 'join') {
    const rate = attempts.get(ip) ?? { at: Date.now(), n: 0 }
    if (Date.now() - rate.at > 60000) {
      rate.at = Date.now()
      rate.n = 0
    }
    attempts.set(ip, rate)
    check(++rate.n <= 15, '尝试太频繁，请稍后再试')
    const inv = invites.get(a.code)
    check(inv && inv.until > Date.now() && inv.owner !== c && !inv.guest, '配对码无效或已使用')
    cancel(c, '')
    inv.guest = c
    say(inv.owner, { type: 'request', name: c.name, request: inv.request })
    return note(c, '等 ' + inv.owner.name + ' 确认配对')
  }
  if (a.kind === 'approve') {
    const inv = [...invites.values()].find((v) => v.owner === c && v.request === a.request)
    check(inv?.guest && inv.until > Date.now() && !store.find(inv.guest.key), '邀请已过期')
    const r: Room = {
      id: randomUUID(),
      keys: [c.key, inv.guest.key],
      names: [c.name, inv.guest.name],
      world: fresh(),
      moods: [
        { value: '', until: 0 },
        { value: '', until: 0 },
      ],
      inbox: [],
    }
    store.save(r)
    cancel(c, '')
    broadcast(r)
    return
  }
  throw Error('请先完成配对')
}
const week = 7 * 86400000
function settle(r: Room, t: number) {
  let dirty = advance(r.world, t)
  for (const m of r.moods)
    if (m.value && m.until <= t) {
      m.value = ''
      dirty = true
    }
  const keep = r.inbox.filter((g) => t - g.at < week)
  if (keep.length !== r.inbox.length) {
    r.inbox = keep
    dirty = true
  }
  if (dirty) store.save(r)
  return dirty
}
function command(c: Client, a: Command, ip: string) {
  const r = store.find(c.key)
  if (!r) return pair(c, a, ip)
  check(r.id === a.room, '关系已变更，请刷新')
  const actor = r.keys.indexOf(c.key) as Side,
    now = Date.now()
  if (a.kind === 'leave') {
    store.drop(r.id)
    for (const k of r.keys) {
      const peer = clients.get(k)
      if (peer) sync(peer, null)
    }
    return
  }
  if (settle(r, now)) broadcast(r)
  if (a.kind === 'mood') {
    check(['', 'work', 'rest', 'away', 'quiet'].includes(a.value), '状态无效')
    r.moods[actor] = { value: a.value, until: now + 90000 }
    store.save(r)
    broadcast(r)
    return
  }
  const changed = store.once(r, c.key, a.id, hash(JSON.stringify(a)), () => {
    if (a.kind === 'collect') {
      const g = r.inbox.find((g) => g.id === a.giftId && g.from !== actor && g.arrives <= now)
      check(g, '该物品不可领取')
      r.inbox = r.inbox.filter((x) => x !== g)
    } else {
      if (a.kind !== 'send') check(r.world.rev === a.revision, '画面刚刚发生变化，请再试一次')
      const gift = perform(r.world, actor, a, now, randomUUID())
      if (gift) r.inbox.push(gift)
    }
  })
  if (changed && a.kind !== 'collect') broadcast(r)
  else sync(c, r)
}
wss.on('connection', (ws, req) => {
  const c: Client = { ws, key: '', name: '', alive: true }
  const ip = req.socket.remoteAddress || ''
  const timeout = setTimeout(() => {
    if (!c.key) ws.close()
  }, 5000)
  let n = 0,
    windowAt = Date.now()
  ws.on('pong', () => (c.alive = true))
  ws.on('error', () => ws.terminate())
  ws.on('close', () => {
    clearTimeout(timeout)
    cancel(c)
    if (clients.get(c.key) === c) clients.delete(c.key)
  })
  ws.on('message', (raw) => {
    let id = ''
    try {
      if (Date.now() - windowAt >= 1000) {
        n = 0
        windowAt = Date.now()
      }
      if (++n > 30) return ws.close(1008)
      const msg = JSON.parse(raw.toString())
      if (!c.key) {
        if (
          msg.kind !== 'hello' ||
          typeof msg.token !== 'string' ||
          !/^[a-f0-9]{64}$/.test(msg.token) ||
          typeof msg.name !== 'string'
        )
          return ws.close(1008)
        c.key = hash(msg.token)
        c.name = msg.name.trim().slice(0, 18) || '朋友'
        clients.get(c.key)?.ws.close(4001)
        clients.set(c.key, c)
        sync(c)
        return
      }
      if (clients.get(c.key) !== c) return
      if (msg.kind === 'ping')
        return say(c, { type: 'pong', sent: Number(msg.sent), now: Date.now() })
      if (typeof msg.id !== 'string' || msg.id.length > 64 || !msg.id) return ws.close(1008)
      id = msg.id
      command(c, msg, ip)
      say(c, { type: 'reply', id })
    } catch (e) {
      say(c, {
        type: 'reply',
        id,
        error:
          e instanceof Error && /^[\u4e00-\u9fff]/.test(e.message)
            ? e.message
            : '请求未完成，请检查后重试',
      })
    }
  })
})
let last = 0
setInterval(() => {
  const now = Date.now()
  for (const inv of invites.values()) if (inv.until <= now) cancel(inv.owner, '配对码已过期')
  for (const r of store.all()) {
    const changed = settle(r, now)
    if (changed || r.inbox.some((g) => g.arrives > last && g.arrives <= now)) broadcast(r)
  }
  last = now
}, 120)
setInterval(() => {
  for (const c of clients.values()) {
    if (!c.alive) {
      c.ws.terminate()
      continue
    }
    c.alive = false
    c.ws.ping()
  }
  for (const [ip, a] of attempts) if (Date.now() - a.at > 60000) attempts.delete(ip)
  store.db.prepare('DELETE FROM receipts WHERE at < ?').run(Date.now() - 86400000)
}, 30000)
const port = Number(process.env.PORT || 4186),
  host = process.env.HOST || '127.0.0.1'
server.listen(port, host, () => console.log('DeskPet ready: ws://' + host + ':' + port + '/world'))
