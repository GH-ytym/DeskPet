import { createServer } from 'node:http'
import { createHash, randomInt, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { acquireInstanceLock } from './instance-lock'
import { Store, type Room } from './storage'
import { expiresAt, publicMoment, Wishes } from './moments'
import {
  advance,
  CommandRejected,
  fresh,
  perform,
  restAt,
  type Side,
} from '../../../packages/world/simulation'
import type { Command, ServerMessage } from '../../../packages/protocol/messages'

const dir = resolve(process.env.DATA_DIR || '.data')
mkdirSync(dir, { recursive: true })
// Claim the directory before either migrations or startup timeline settlement.
const instanceLock = acquireInstanceLock(dir)
if (!instanceLock) {
  console.error('此数据目录已有咫尺服务运行，请先从托盘退出原服务。更换端口不能共用同一数据目录。')
  process.exit(73)
}
const store = new Store(resolve(dir, 'world.sqlite'))
process.once('exit', () => {
  store.db.close()
  instanceLock.close()
})
const wishes = new Wishes()
const server = createServer((req, res) => {
  res.statusCode = req.url === '/health' ? 200 : 404
  res.end(res.statusCode === 200 ? 'within-reach/1' : '')
})
const wss = new WebSocketServer({ server, path: '/world', maxPayload: 4096 })
type Client = {
  ws: WebSocket
  key: string
  name: string
  alive: boolean
  offered?: string
  offeredAt?: number
}
const clients = new Map<string, Client>()
const current = (c: Client) => clients.get(c.key) === c && c.ws.readyState === WebSocket.OPEN
type Invite = { owner: Client; guest?: Client; until: number; request: string }
const invites = new Map<string, Invite>()
const attempts = new Map<string, { at: number; n: number }>()
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const say = (c: Client, msg: ServerMessage) => {
  if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(msg))
}
const note = (c: Client, text: string) => say(c, { type: 'note', text })
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new CommandRejected(msg)
}
function cancel(c: Client, reason = '邀请已取消', silentSelf = false) {
  for (const [code, inv] of invites)
    if (inv.owner === c || inv.guest === c) {
      invites.delete(code)
      if (reason) {
        if (!silentSelf || inv.owner !== c) note(inv.owner, reason)
        if (inv.guest && (!silentSelf || inv.guest !== c)) note(inv.guest, reason)
      }
    }
}
const week = 7 * 86400000
function nextDelivery(c: Client, r: Room, side: number) {
  const gift = r.inbox.find((g) => g.from !== side)
  if (!gift) return
  const delay = gift.id === c.offered ? 30000 : 120
  return { gift, due: Math.max(gift.arrives, (c.offeredAt || 0) + delay) }
}
function sync(c: Client, r: Room | null) {
  const now = Date.now()
  if (!r) return say(c, { type: 'sync', view: null, now })
  const i = r.keys.indexOf(c.key) as Side
  if (i < 0) return
  const m = r.moods[1 - i]
  // The renderer persists each delivery before collecting it. Offer only one
  // at a time, so a week of offline gifts cannot overflow a frame or the rate limit.
  const delivery = nextDelivery(c, r, i)
  const gift =
    delivery && delivery.due <= now && now - delivery.gift.at < week ? delivery.gift : null
  if (gift) {
    c.offered = gift.id
    c.offeredAt = now
  }
  say(c, {
    type: 'sync',
    now,
    view: {
      room: r.id,
      side: i,
      world: r.world,
      partner: r.names[1 - i],
      mood: m.until > now ? m.value : '',
      inbox: gift ? [gift] : [],
      wishEnabled: true,
      moment: publicMoment(r.moment, now),
    },
  })
}
function broadcast(r: Room) {
  for (const key of r.keys) {
    const c = clients.get(key)
    if (c) sync(c, r)
  }
}

// Two disjoint lists keep the words short, distinct and easy to read aloud.
// These are a visual cross-check only, never an approval credential.
const firstWords = `松果 栗子 花生 核桃 杏仁 桂圆 葡萄 苹果
柚子 菠萝 草莓 荔枝 橙子 桃子 柠檬 椰子
布丁 饼干 奶糖 果冻 面包 蛋糕 米糕 奶酪
桃花 茉莉 莲花 牡丹 竹叶 枫叶 麦穗 樱花
小熊 兔子 海豚 狐狸 小猫 松鼠 麋鹿 企鹅
蝴蝶 蜜蜂 燕子 海鸥 小鸭 麻雀 金鱼 熊猫
气球 风筝 灯笼 风铃 铃铛 雨伞 星星 月牙
牛奶 豆浆 奶茶 果汁 棉花 蜂蜜 汤圆 饭团`.split(/\s+/)
const secondWords = `云朵 彩虹 雪花 晚霞 晴空 晨光 夕阳 星空
山谷 森林 草原 湖泊 溪流 沙滩 海岛 绿洲
花园 河边 竹林 草地 树屋 木桥 灯塔 风车
公园 广场 小镇 校园 书店 茶馆 车站 码头
火车 帆船 城堡 飞机 雪山 田野 春风 秋雨
信封 邮票 画笔 铅笔 积木 秋千 滑梯 木马
贝壳 珍珠 蓝天 白帆 萤火 海浪 烟花 烛光
丝带 水晶 窗台 小屋 落叶 路灯 钢琴 吉他`.split(/\s+/)

function pair(c: Client, a: Command, ip: string) {
  if (a.kind === 'cancel') {
    cancel(c)
    return
  }
  if (a.kind === 'invite') {
    cancel(c)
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
    check(
      inv && inv.until > Date.now() && inv.owner.key !== c.key && current(inv.owner) && !inv.guest,
      '配对码无效或已使用',
    )
    const checkWords =
      firstWords[randomInt(firstWords.length)] + ' · ' + secondWords[randomInt(secondWords.length)]
    cancel(c)
    inv.guest = c
    // Keep the words local to this join: no invite, room, log or receipt retains them.
    say(inv.owner, { type: 'request', name: c.name, request: inv.request, checkWords })
    return say(c, { type: 'note', text: '等 ' + inv.owner.name + ' 确认配对', checkWords })
  }
  if (a.kind === 'approve') {
    const inv = [...invites.values()].find((v) => v.owner === c && v.request === a.request)
    check(
      inv?.guest &&
        inv.until > Date.now() &&
        inv.guest.key !== c.key &&
        current(inv.guest) &&
        !store.find(inv.guest.key),
      '邀请已过期',
    )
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
  throw new CommandRejected('请先完成配对')
}
// Keep deadlines, not whole rooms, in memory. Idle rooms require no polling I/O.
const wakeAt = new Map<string, number>()
function schedule(r: Room) {
  const w = r.world
  let next = Math.min(w.trip?.end ?? Infinity, restAt(w.ball) || Infinity)
  if (r.moment) next = Math.min(next, expiresAt(r.moment))
  if (!w.trip && !w.ball.at && w.returnAt) next = Math.min(next, w.returnAt)
  for (const m of r.moods) if (m.value) next = Math.min(next, m.until)
  for (const g of w.shares) next = Math.min(next, g.at + week)
  for (const g of r.inbox) next = Math.min(next, g.at + week)
  for (const [i, key] of r.keys.entries()) {
    const c = clients.get(key)
    if (c) next = Math.min(next, nextDelivery(c, r, i)?.due ?? Infinity)
  }
  if (Number.isFinite(next)) wakeAt.set(r.id, next)
  else wakeAt.delete(r.id)
}
function settle(r: Room, t: number, changed = false) {
  let dirty = advance(r.world, t) || changed
  if (r.moment && expiresAt(r.moment) <= t) {
    delete r.moment
    dirty = true
  }
  for (const m of r.moods)
    if (m.value && m.until <= t) {
      m.value = ''
      dirty = true
    }
  const shares = r.world.shares.filter((g) => t - g.at < week)
  if (shares.length !== r.world.shares.length) {
    r.world.shares = shares
    r.world.rev++
    dirty = true
  }
  const size = r.inbox.length
  r.inbox = r.inbox.filter((g) => t - g.at < week)
  if (dirty || r.inbox.length !== size) store.save(r)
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
    wishes.forget(r.id)
    wakeAt.delete(r.id)
    for (const k of r.keys) {
      const peer = clients.get(k)
      if (peer) sync(peer, null)
    }
    return
  }
  // A private touch must not write a receipt, refresh another socket, or
  // advance public state. Only a completed match goes through room storage.
  if (a.kind === 'wish') {
    check(!store.hasReceipt(r.id, c.key, a.id), '请刷新后重试')
    const matched = wishes.touch(r, actor, a.id, now, (moment) => {
      r.moment = moment
      // Save the result and any due transitions in one SQLite statement.
      settle(r, now, true)
    })
    if (matched) {
      broadcast(r)
      schedule(r)
    }
    return
  }
  if (settle(r, now)) broadcast(r)
  if (a.kind === 'mood') {
    check(['', 'work', 'rest', 'away', 'quiet'].includes(a.value), '状态无效')
    const changed = r.moods[actor].value !== a.value
    if (!changed && !a.value) return
    r.moods[actor] = { value: a.value, until: now + 90000 }
    store.save(r)
    if (changed) broadcast(r)
    schedule(r)
    return
  }
  check(!wishes.seen(r, actor, a.id, now), '请刷新后重试')
  const digest = hash(
    JSON.stringify(Object.entries(a).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
  )
  const changed = store.once(
    r,
    c.key,
    a.id,
    digest,
    () => {
      if (a.kind === 'collect') {
        const g = r.inbox.find((g) => g.id === a.giftId && g.from !== actor && g.arrives <= now)
        check(g, '该物品不可领取')
        r.inbox = r.inbox.filter((x) => x !== g)
      } else {
        if (a.kind !== 'send') check(r.world.rev === a.revision, '画面刚刚发生变化，请再试一次')
        const gift = perform(r.world, actor, a, now, randomUUID())
        if (gift) r.inbox.push(gift)
      }
    },
    hash(JSON.stringify(a)),
  )
  if (a.kind !== 'collect') {
    if (changed) broadcast(r)
    else sync(c, r)
  }
  schedule(r)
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
        c.name =
          Array.from(msg.name.replace(/[\p{Cc}\p{Bidi_Control}]/gu, '').trim())
            .slice(0, 18)
            .join('') || '朋友'
        const old = clients.get(c.key)
        if (old) {
          cancel(old, '邀请已取消', true)
          old.ws.close(4001)
        }
        clearTimeout(timeout)
        clients.set(c.key, c)
        const room = store.find(c.key)
        if (room && settle(room, Date.now())) broadcast(room)
        else sync(c, room)
        if (room) schedule(room)
        return
      }
      if (!current(c)) return
      if (msg.kind === 'ping') {
        if (!Number.isFinite(msg.sent)) return ws.close(1008)
        return say(c, { type: 'pong', sent: msg.sent, now: Date.now() })
      }
      if (typeof msg.id !== 'string' || msg.id.length > 64 || !msg.id) return ws.close(1008)
      id = msg.id
      command(c, msg, ip)
      say(c, { type: 'reply', id })
    } catch (e) {
      say(c, {
        type: 'reply',
        id,
        error: e instanceof CommandRejected ? e.message : '请求未完成，请检查后重试',
      })
    }
  })
})
const startedAt = Date.now()
for (const r of store.all()) {
  settle(r, startedAt)
  schedule(r)
}
setInterval(() => {
  const now = Date.now()
  for (const inv of invites.values()) if (inv.until <= now) cancel(inv.owner, '配对码已过期')
  for (const [id, due] of wakeAt) {
    if (due > now) continue
    try {
      const r = store.read(id)
      if (!r) {
        wakeAt.delete(id)
        continue
      }
      if (settle(r, now)) broadcast(r)
      else {
        for (const [i, key] of r.keys.entries()) {
          const peer = clients.get(key)
          if (peer && (nextDelivery(peer, r, i)?.due ?? Infinity) <= now) sync(peer, r)
        }
      }
      schedule(r)
    } catch {
      wakeAt.set(id, now + 1000)
      console.error('Room update failed; retrying')
    }
  }
}, 120)
setInterval(() => {
  wishes.sweep(Date.now())
  for (const c of clients.values()) {
    if (!c.alive) {
      c.ws.terminate()
      continue
    }
    c.alive = false
    c.ws.ping()
  }
  for (const [ip, a] of attempts) if (Date.now() - a.at > 60000) attempts.delete(ip)
  try {
    store.db.prepare('DELETE FROM receipts WHERE at < ?').run(Date.now() - 86400000)
  } catch {
    console.error('Receipt cleanup failed; retrying')
  }
}, 30000)
const port = Number(process.env.PORT || 4186),
  host = process.env.HOST || '127.0.0.1'
if (process.send) process.once('disconnect', () => process.exit(0))
server.listen(port, host, () => {
  console.log('DeskPet ready: ws://' + host + ':' + port + '/world')
  process.send?.('ready')
})
