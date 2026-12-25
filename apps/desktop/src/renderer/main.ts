import { btn, esc, panelContent } from './panels'
import type { Bridge } from '../preload/desktop-bridge'
import type {
  Action,
  Command,
  LocalState,
  View,
  ServerMessage,
  Memory,
} from '../../../../packages/protocol/messages'
import { stageControls, practice, receive, clearGift } from './stage'
import { icon, pet, potato } from './art'
import { propose, readForm, restoreForm, updateForm } from './care-form'
import {
  actionable,
  canSuggest,
  dayKey,
  eligible,
  inferDue,
  quickTimes,
  sensitive,
} from '../main/reminders'
declare global {
  interface Window {
    desk: Bridge
  }
}
const api = window.desk,
  el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const uid = () => crypto.randomUUID()
const tabs = [
  ['home', '小窝'],
  ['heart', '关怀'],
  ['book', '生活手记'],
  ['link', '连接'],
]
const panel = el('panel'),
  body = el('body'),
  toast = el('toast')
let local: LocalState,
  view: View | null = null,
  connected = false,
  offset = 0,
  tab = 0,
  visible = true,
  ai = false,
  profile = '',
  endpoint = ''
let code = '',
  request = '',
  guest = '',
  notice = '',
  editing = '',
  deadline = 0,
  toastTimer = 0,
  replaying = false,
  confirmLeave = false
let reminderId = '',
  latency = 0,
  maxLatency = 0,
  samples = 0
function latencyLabel() {
  const target = document.getElementById('latency')
  if (target)
    target.textContent = samples
      ? '本机到服务端 ' + latency + ' ms · 峰值 ' + maxLatency + ' ms · ' + samples + ' 次'
      : '正在测量本机到服务端的往返时间'
}
let inboxBusy = false,
  week = false,
  expires = 0,
  savingDraft = false,
  checkingReminder = false
// Unsaved drafts never leave this renderer. Clear them when the room changes.
const drafts = new Map<string, ReturnType<typeof readForm>>()
function captureDraft() {
  if (tab === 1 && document.getElementById('memory')) drafts.set(editing, readForm())
}
function setDue(date: string) {
  input('due').value = date
  captureDraft()
}

const command = (a: Action): Command => ({
  ...a,
  id: uid(),
  room: view?.room || '',
  revision: view?.world.rev ?? 0,
})
function tip(message: string, due = false) {
  clearTimeout(toastTimer)
  toast.textContent = message
  toast.hidden = false
  toast.classList.toggle('due', due)
  toast.onclick = () => {
    toast.hidden = true
    if (due) {
      editing = ''
      open(1)
    }
  }
  toastTimer = window.setTimeout(() => (toast.hidden = true), due ? 13000 : 3300)
}
const save = () =>
  api.save(local).catch(() => {
    tip('本机保存失败，请检查磁盘')
    throw Error('写入失败')
  })
function log(text: string) {
  local.events.unshift({ text, room: local.room || '', at: Date.now() })
  local.events = local.events.slice(0, 160)
}
function controls() {
  el('network').textContent = connected
    ? view
      ? '已连接 · ' + escSide()
      : '服务已连接'
    : '正在重连'
  el('network').className = connected ? '' : 'off'
  input('share').disabled = Boolean(local.pending)
  el('remember').toggleAttribute('data-warm', !local.focus && !!local.received?.length)
  el('share').innerHTML =
    potato() +
    (local.pending
      ? '正在确认…'
      : view
        ? '大的给 ' + esc(view.partner.slice(0, 8))
        : local.room
          ? '暂时离线'
          : '试着分一下')
  el('share').title = view ? '点击立即把大的一半送给 ' + view.partner : '仅本机预览'
  if (view && !local.pending)
    el('share').dataset.preview = '大的给 ' + view.partner + '，小的留在这里'
  else delete el('share').dataset.preview
  el('focus').innerHTML = icon(local.focus ? 'sun' : 'moon') + (local.focus ? '结束专注' : '专注')
  el('focus').className = local.focus ? 'on' : ''
}
function escSide() {
  return view?.side === 0 ? '左岸' : '右岸'
}
function open(n: number) {
  panel.hidden = false
  tab = n
  confirmLeave = false
  render()
}
function close() {
  panel.hidden = true
  api.edit(false)
}
const records = () =>
  local.memories.filter((m) => m.room === (local.room || '')).sort((a, b) => a.due - b.due)
function render() {
  if (panel.hidden) return
  api.edit(tab === 1 || tab === 3)
  document.querySelector('nav')!.innerHTML = tabs
    .map(([i, label], n) => btn('tab:' + n, icon(i) + label, n === tab ? 'selected' : ''))
    .join('')
  body.innerHTML = panelContent(tab, {
    local,
    view,
    connected,
    ai,
    profile,
    endpoint,
    request,
    guest,
    code,
    notice,
    confirmLeave,
    editing,
    week,
    reminderId,
    records,
    escSide,
  })
  if (tab === 1) restoreForm(drafts.get(editing))
  if (tab === 3) {
    countdown()
    latencyLabel()
  }
  body.scrollTop = 0
}
function countdown() {
  const slot = document.getElementById('expires')
  if (!slot || !code) return
  const seconds = Math.max(0, Math.ceil((expires - Date.now() - offset) / 1000))
  slot.textContent = seconds
    ? '剩余 ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    : '已过期'
}
async function share(luck = false, source?: Memory) {
  if (
    source &&
    (!view ||
      !records().includes(source) ||
      !source.offered ||
      local.focus ||
      !canSuggest(source, view.room, Date.now()))
  )
    return tip('建议已失效，请重新查看')
  if (local.pending) return tip('正在等待上一次发送结果')
  if (!view) {
    if (!connected || local.room) return tip('暂时离线，未发送')
    practice()
    tip('本机试吃 · 配对后才能送给对方')
    close()
    return
  }
  if (!connected) return tip('暂时不能送，请等连接恢复')
  const a = command({ kind: 'send', template: luck ? 'luck' : 'sweet' })
  local.pending = a
  local.pendingAt = Date.now()
  local.source = source?.id
  controls()
  try {
    await save()
  } catch {
    local.pending = undefined
    local.source = undefined
    controls()
    return
  }
  if (view?.room === a.room && local.pending?.id === a.id) {
    api.submit(a)
    close()
  }
}
async function focus() {
  local.focus = !local.focus
  local.focusUntil = undefined
  if (local.focus) {
    toast.hidden = true
    close()
  }
  controls()
  await save()
  if (!local.focus) {
    await deliver()
    if (!panel.hidden && tab === 1) render()
  }
}
async function action(key: string) {
  const [op, arg] = key.split(':')
  const m = records().find((x) => x.id === arg)
  if (m && local.pending && local.source === m.id) return tip('正在确认这份心意，请稍后修改')
  switch (op) {
    case 'reset-ping':
      maxLatency = samples = 0
      return latencyLabel()
    case 'period':
      week = !week
      return render()
    case 'timed':
      if (!local.focus) await focus()
      local.focusUntil = Date.now() + 25 * 60000
      await save()
      close()
      return tip('25 分钟后结束专注')
    case 'purge':
      local.memories = local.memories.filter((x) => x.room === (local.room || '') || x.id !== arg)
      await save()
      return render()
    case 'next':
      if (!view || !connected || view.world.trip || view.world.ball.at || local.focus || inboxBusy)
        return tip('等线团停稳、连接恢复并结束专注后再打开')
      local.inboxPaused = false
      deadline = 0
      close()
      return deliver(true)
    case 'export':
      try {
        if (await api.exportDiary()) tip('已导出收发片段，不含备忘')
      } catch {
        tip('导出失败，请检查文件权限')
      }
      return
    case 'tab':
      editing = ''
      return open(+arg)
    case 'fold':
      return close()
    case 'pair':
      return open(3)
    case 'quit':
      return api.quit()
    case 'preview':
      practice()
      close()
      return tip('这是本机预览，未发给任何人')
    case 'home':
      api.submit(command({ kind: 'home' }))
      return close()
    case 'name':
      if (input('name').value.trim() && input('name').value.trim() !== local.name) {
        local.name = input('name').value.trim()
        code = request = notice = ''
        await save()
        tip('昵称已保存')
      }
      return
    case 'copy':
      await navigator.clipboard.writeText(code)
      return tip('邀请码已复制')
    case 'invite':
    case 'cancel':
      api.submit(command({ kind: op }))
      code = request = notice = ''
      return render()
    case 'join':
      api.submit(command({ kind: 'join', code: input('join').value.trim() }))
      return
    case 'approve':
      api.submit(command({ kind: 'approve', request }))
      return
    case 'leave':
      if (!confirmLeave) {
        confirmLeave = true
        return render()
      }
      api.submit(command({ kind: 'leave' }))
      return
    case 'care':
      editing = ''
      return open(1)
    case 'log':
      return open(2)
    case 'edit':
      editing = arg
      return open(1)
    case 'quick': {
      const choice = quickTimes[Number(arg)]
      if (choice) setDue(inferDue(choice))
      return
    }
    case 'parse':
    case 'model':
      return propose(api, op === 'model', captureDraft)
    case 'save': {
      if (savingDraft) return
      const { partnerCare, eventDate } = readForm()
      const text = input('memory').value.trim(),
        due = +new Date(input('due').value)
      if (!text || !Number.isFinite(due) || due <= Date.now())
        return tip('请写下内容并选择未来的时间')
      if (partnerCare && (!view || sensitive(text)))
        return tip('请先确认配对对象，敏感事项只在本机提醒')
      if (partnerCare && eventDate && dayKey(due) >= eventDate)
        return tip('请把提醒设在事件日之前，或清空事件日期')
      if (editing && (!records().some((x) => x.id === editing) || local.source === editing))
        return tip('来源已变化，请重新查看')
      savingDraft = true
      const prior = local.memories
      const draftId = editing
      local.memories = prior.filter((x) => x.id !== draftId)
      local.memories.push({
        id: uid(),
        room: local.room || '',
        text,
        due,
        partnerCare,
        eventDate: partnerCare ? eventDate : undefined,
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        offered: false,
        done: false,
      })
      const room = local.room
      const button = body.querySelector<HTMLButtonElement>('[data-do="save"]')!
      button.disabled = true
      try {
        await save()
      } catch {
        if (room === local.room) local.memories = prior
        button.disabled = false
        return
      } finally {
        savingDraft = false
      }
      if (room !== local.room) return
      drafts.delete(draftId)
      if (editing === draftId) editing = ''
      if (tab !== 1 || panel.hidden) return
      tip('已记在本机')
      return open(2)
    }
    case 'gift':
      if (m) return share(/面试|考试|答辩/.test(m.text), m)
      return
    case 'delete':
    case 'skip':
    case 'later':
      if (!m) return
      if (local.source === m.id) local.source = undefined
      toast.hidden = true
      drafts.delete(m.id)
      if (m.id === editing) editing = ''
      if (op === 'delete') local.memories = local.memories.filter((x) => x !== m)
      if (op === 'skip') m.done = true
      if (op === 'later') {
        if (m.partnerCare && m.eventDate && dayKey(Date.now() + 1800000, m.zone) >= m.eventDate)
          return tip('事件日将至，请手动改期')
        m.snoozed = true
        m.due = Date.now() + 1800000
        m.offered = false
        tip('30 分钟后再提醒')
      }
      await save()
      return render()
  }
}
async function deliver(manual = false) {
  if (!view || !connected || local.focus || !visible || inboxBusy || Date.now() < deadline) return
  if (!manual && (local.plate || local.inboxPaused)) return
  if (view.world.trip || view.world.ball.at) return
  local.received = (local.received || []).filter((g) => Date.now() + offset - g.at < 7 * 86400000)
  const g = local.received.shift()
  if (!g) return
  inboxBusy = true
  const room = view.room,
    prior = local.plate
  const entry = {
    text: '收到 · ' + (g.template === 'luck' ? '星结好运' : '大的那半红薯'),
    room,
    at: Date.now(),
  }
  const rollback = () => {
    if (local.room !== room) return
    local.events = local.events.filter((e) => e !== entry)
    local.received?.unshift(g)
    local.plate = prior
    local.inboxPaused = false
  }
  try {
    local.plate = g
    local.events = [entry, ...local.events].slice(0, 160)
    local.inboxPaused = !!local.received.length
    try {
      await save()
    } catch {
      rollback()
      return
    }
    if (local.room !== room) return
    if (
      !view ||
      view.room !== room ||
      local.focus ||
      !visible ||
      view.world.trip ||
      view.world.ball.at
    ) {
      rollback()
      await save()
      return
    }
    receive(g)
    tip(view.partner + ' 把大的一半留给了你' + (g.template === 'luck' ? ' ★' : ''))
    deadline = Date.now() + 9000
    if (tab === 2) render()
  } finally {
    inboxBusy = false
    controls()
  }
}
async function onMessage(msg: ServerMessage) {
  if (msg.type === 'pong') {
    const now = Date.now()
    const rtt = now - msg.sent
    if (view && rtt >= 0 && rtt < 14000) {
      samples++
      latency = rtt
      maxLatency = Math.max(maxLatency, rtt)
      latencyLabel()
    }
    offset = msg.now - now + (rtt >= 0 && rtt < 2000 ? rtt / 2 : 0)
    return
  }
  if (msg.type === 'offline') {
    if (!connected) return
    connected = false
    view = null
    code = request = notice = ''
    replaying = false
    controls()
    if (tab === 3 || tab === 0 || (tab === 1 && local.room)) render()
    return
  }
  if (msg.type === 'sync') {
    const old = local.room || '',
      next = msg.view?.room || '',
      first = !connected
    if (first || Math.abs(Date.now() + offset - msg.now) > 1500) offset = msg.now - Date.now()
    connected = true
    view = msg.view
    if (old !== next) {
      code = request = notice = ''
      clearGift()
      local.received = []
      local.inboxPaused = false
      local.source = undefined
      maxLatency = samples = 0
      reminderId = ''
      deadline = 0
      replaying = false
      toast.hidden = true
      local.plate = undefined
      local.seen = []
      local.pending = undefined
      local.share = false
      if (old) {
        local.events = local.events.filter((e) => e.room !== old)
        for (const m of local.memories)
          if (m.room === old) {
            m.partnerCare = false
            m.done = true
          }
      }
      drafts.clear()
      local.room = next
      editing = ''
      await save()
      if (!panel.hidden) open(next ? 0 : 3)
    }
    controls()
    if (view) {
      if (first && local.plate) {
        if (msg.now - local.plate.at < 7 * 86400000) receive(local.plate, true)
        else {
          local.plate = undefined
          clearGift()
          await save()
        }
      }
      if (first && local.pending && !replaying) {
        if (
          local.pending.room === view.room &&
          Date.now() >= (local.pendingAt || 0) &&
          Date.now() - (local.pendingAt || 0) < 120000
        ) {
          replaying = true
          api.submit(local.pending)
        } else {
          local.pending = undefined
          local.source = undefined
          await save()
          controls()
          tip('旧请求已停止重试，请核对小窝')
        }
      }
      for (const g of view.inbox) {
        if (!local.seen.includes(g.id)) {
          const prevSeen = local.seen,
            prevInbox = local.received
          local.seen = [...local.seen.slice(-199), g.id]
          local.received = [...(local.received || []), g]
          try {
            await save()
          } catch (e) {
            local.seen = prevSeen
            local.received = prevInbox
            throw e
          }
        }
        api.submit(command({ kind: 'collect', giftId: g.id }))
      }
      if (view.inbox.length) {
        controls()
        if (tab === 2) render()
      }
      await deliver()
    }
    if (first || tab === 0 || (tab === 3 && !!view)) render()
    return
  }
  if (msg.type === 'reply') {
    if (local.pending?.kind === 'send' && msg.id === local.pending.id) {
      if (!msg.error) {
        log('送出 · ' + (local.pending.template === 'luck' ? '星结好运' : '大的那半红薯'))
        const m = records().find((x) => x.id === local.source)
        if (m) m.done = true
      }
      local.pending = undefined
      local.source = undefined
      replaying = false
      await save()
      controls()
    }
    if (msg.error) tip(msg.error)
    return
  }
  if (msg.type === 'code') {
    expires = msg.until
    code = msg.code
    notice = ''
  }
  if (msg.type === 'request') {
    request = msg.request
    guest = msg.name
  }
  if (msg.type === 'note') {
    if (msg.text.startsWith('等 ')) notice = msg.text
    else {
      request = notice = code = ''
      tip(msg.text)
    }
  }
  if (tab === 3 && !panel.hidden) render()
}
async function start() {
  const init = await api.init()
  local = init.local
  profile = init.profile
  endpoint = init.endpoint
  ai = init.ai
  el('brand').innerHTML = pet + '咫尺 <small>WITHIN REACH</small>'
  el('collapse').innerHTML = icon('down')
  el('house').innerHTML = icon('home')
  el('remember').innerHTML = icon('book')
  el('reveal').addEventListener('click', () => {
    if (inboxBusy || !local.plate) return
    local.plate = undefined
    local.inboxPaused = !!local.received?.length
    if (local.inboxPaused) tip('食盒里还有心意，想看时打开手记')
    void save()
    controls()
    if (tab === 2) render()
  })
  el('collapse').onclick = close
  el('house').onclick = () => (panel.hidden ? open(0) : close())
  const button = el('share')
  let press: { x: number; y: number; room?: string; dragged: boolean } | undefined
  button.onpointerdown = (e) => {
    press = { x: e.clientX, y: e.clientY, room: view?.room, dragged: false }
  }
  button.onpointermove = (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) press.dragged = true
  }
  button.onpointerleave = button.onpointercancel = () => {
    press = undefined
  }
  button.onclick = (e) => {
    if (e.detail === 0 || (e.detail === 1 && press && !press.dragged && press.room === view?.room))
      void share()
    press = undefined
  }
  el('remember').onclick = () => open(2)
  el('focus').onclick = focus
  panel.onclick = (e) => {
    const k = (e.target as Element).closest('button')?.dataset.do
    if (k) void action(k)
  }
  panel.oninput = (e) => {
    if (tab === 1) {
      const id = (e.target as Element).id
      if (id === 'memory') el('candidate').textContent = ''
      updateForm()
      captureDraft()
    }
  }
  panel.onchange = (e) => {
    if ((e.target as Element).id === 'presence') {
      local.share = input('presence').checked
      void save()
    }
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close()
  })
  api.onPanel((v) => (v === 'focus' ? void focus() : open(0)))
  api.visible((v) => {
    visible = v
    if (!visible) {
      close()
      toast.hidden = true
    }
  })
  let chain = Promise.resolve()
  api.events((msg) => {
    chain = chain.then(() => onMessage(msg)).catch(() => tip('状态更新失败，请检查本机存储'))
  })
  api.start()
  controls()
  if (!local.room && !local.focus) open(0)
  stageControls(
    () => ({
      now: Date.now() + offset,
      focus: local.focus,
      visible,
      waiting: !!local.received?.length,
      connected,
      paired: !!local.room,
      view,
    }),
    (a) => api.submit(command(a)),
    tip,
  )
  setInterval(() => {
    countdown()
    if (checkingReminder) return
    checkingReminder = true
    void tick()
      .catch(() => tip('无法更新提醒，请检查本机存储'))
      .finally(() => {
        checkingReminder = false
      })
  }, 1000)
}
async function tick() {
  if (local.focus && local.focusUntil && Date.now() >= local.focusUntil) await focus()
  if (local.focus || !visible) return
  if (local.received?.length && connected && view) await deliver()
  if (inboxBusy || Date.now() < deadline || (!toast.hidden && toast.classList.contains('due')))
    return
  const due = eligible(records(), local.room || '', false, Date.now(), local.lastSuggestion)
  if (!due) return
  const prior = local.lastSuggestion
  due.offered = true
  if (due.partnerCare) local.lastSuggestion = dayKey(Date.now())
  const rollback = () => {
    due.offered = false
    local.lastSuggestion = prior
  }
  try {
    await save()
  } catch {
    rollback()
    return
  }
  if (!local.focus && visible && records().includes(due) && actionable(due, Date.now())) {
    reminderId = due.id
    tip('有件记挂的事 · 点这里看看', true)
    if (tab === 1 && !panel.hidden && !input('memory').value) render()
  } else {
    rollback()
    await save()
  }
}
void start()
