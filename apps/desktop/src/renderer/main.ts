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
import { actionable, eligible, inferDue, quickTimes } from '../main/reminders'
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
let inboxBusy = false
// Unsaved drafts never leave this renderer. Clear them when the room changes.
const drafts = new Map<string, { text: string; due: string }>()
function captureDraft() {
  if (tab === 1 && document.getElementById('memory'))
    drafts.set(editing, { text: input('memory').value, due: input('due').value })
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
    if (due) open(1)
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
    records,
    escSide,
  })
  if (tab === 1) {
    const draft = drafts.get(editing)
    if (draft) {
      input('memory').value = draft.text
      input('due').value = draft.due
    }
  }
  body.scrollTop = 0
}
async function share(luck = false, source?: Memory) {
  if (local.pending) return tip('正在等待上一次发送结果')
  if (!view) {
    if (!connected || local.room) return tip('暂时离线，未发送')
    practice()
    tip('本机试吃 · 配对后才能送给对方')
    close()
    return
  }
  if (!connected) return tip('暂时不能送，请等连接恢复')
  if (source && (source.room !== view.room || local.focus || !actionable(source, Date.now())))
    return tip('这条建议已失效，请检查手记')
  const a = command({ kind: 'send', template: luck ? 'luck' : 'sweet' })
  local.pending = a
  local.pendingAt = Date.now()
  local.source = source?.id
  controls()
  try {
    await save()
  } catch {
    local.pending = undefined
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
  if (local.focus) {
    toast.hidden = true
    close()
  }
  controls()
  await save()
  if (!local.focus) await deliver()
}
async function action(key: string) {
  const [op, arg] = key.split(':')
  const m = records().find((x) => x.id === arg)
  switch (op) {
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
    case 'parse': {
      const t = inferDue(input('memory').value)
      setDue(t)
      return tip(t ? '请核对下方日期和提醒时间' : '时间还不明确，请在下方选择')
    }
    case 'model': {
      const text = input('memory').value
      if (!text || /医院|手术|复查|药|病|健康/.test(text)) return tip('请使用本机提取或手动填写')
      const requestedRoom = local.room,
        requestedEdit = editing,
        requestedTime = input('due').value
      if (!confirm('只把下面这段文字发送给已配置的模型服务，是否继续？\n\n' + text)) return
      try {
        const draft = await api.extract(text)
        if (
          tab === 1 &&
          !panel.hidden &&
          local.room === requestedRoom &&
          editing === requestedEdit &&
          input('due').value === requestedTime &&
          input('memory').value === text
        ) {
          setDue(draft.date)
          tip(draft.date ? '模型候选 · 请核对时间后保存' : '模型尚不能确定日期，请手填')
        }
      } catch {
        tip('模型暂不可用，请用本机提取或手填')
      }
      return
    }
    case 'save': {
      const text = input('memory').value.trim(),
        due = +new Date(input('due').value)
      if (!text || !Number.isFinite(due) || due <= Date.now())
        return tip('请写下内容并选择未来的时间')
      const prior = local.memories
      const draftId = editing
      local.memories = prior.filter((x) => x.id !== draftId)
      local.memories.push({
        id: uid(),
        room: local.room || '',
        text,
        due,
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
      toast.hidden = true
      drafts.delete(m.id)
      if (m.id === editing) editing = ''
      if (op === 'delete') local.memories = local.memories.filter((x) => x !== m)
      if (op === 'skip') m.done = true
      if (op === 'later') {
        m.due = Date.now() + 1800000
        m.offered = false
        tip('30 分钟后再提醒')
      }
      await save()
      return render()
  }
}
async function deliver() {
  if (!view || !connected || local.focus || !visible || inboxBusy || Date.now() < deadline) return
  const waiting = local.received || []
  if (view.world.trip || view.world.ball.at) return
  const g = waiting.shift()
  if (!g || Date.now() + offset - g.at > 7 * 86400000) return
  inboxBusy = true
  try {
    local.plate = g
    log('收到 · ' + (g.template === 'luck' ? '星结好运' : '大的那半红薯'))
    await save()
    if (local.focus || !visible) {
      local.events.shift()
      local.received?.unshift(g)
      local.plate = undefined
      await save()
      return
    }
    receive(g)
    tip(view.partner + ' 把大的一半留给了你' + (g.template === 'luck' ? ' ★' : ''))
    deadline = Date.now() + 9000
  } finally {
    inboxBusy = false
  }
}
async function onMessage(msg: ServerMessage) {
  if (msg.type === 'pong') {
    offset = msg.now - (Date.now() + msg.sent) / 2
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
    if (first) offset = msg.now - Date.now()
    connected = true
    view = msg.view
    if (old !== next) {
      code = request = notice = ''
      clearGift()
      local.received = []
      local.plate = undefined
      local.seen = []
      local.pending = undefined
      local.share = false
      if (old) {
        local.events = local.events.filter((e) => e.room !== old)
        local.memories = local.memories.filter((m) => m.room !== old)
      }
      drafts.clear()
      local.room = next
      editing = ''
      await save()
      if (!local.focus && !panel.hidden) open(next ? 0 : 3)
    }
    controls()
    if (view) {
      if (first && local.plate) receive(local.plate, true)
      if (first && local.pending && !replaying) {
        if (Date.now() - (local.pendingAt || 0) < 120000) {
          replaying = true
          api.submit(local.pending)
        } else {
          local.pending = undefined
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
  if (!local.focus && tab === 3 && !panel.hidden) render()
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
    local.plate = undefined
    void save()
  })
  el('collapse').onclick = close
  el('house').onclick = () => (panel.hidden ? open(0) : close())
  el('share').onclick = () => share()
  el('remember').onclick = () => open(2)
  el('focus').onclick = focus
  panel.onclick = (e) => {
    const k = (e.target as Element).closest('button')?.dataset.do
    if (k) void action(k)
  }
  panel.oninput = captureDraft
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
  api.visible((v) => (visible = v))
  let chain = Promise.resolve()
  api.events((msg) => {
    chain = chain.then(() => onMessage(msg)).catch(() => tip('状态更新失败，请检查本机存储'))
  })
  api.start()
  controls()
  if (!local.room && !local.focus) open(0)
  stageControls(
    () => ({ now: Date.now() + offset, focus: local.focus, connected, paired: !!local.room, view }),
    (a) => api.submit(command(a)),
    tip,
  )
  setInterval(async () => {
    if (local.focus || !visible) return
    if (local.received?.length && connected && view) {
      local.received = local.received.filter((g) => Date.now() + offset - g.at < 7 * 86400000)
      await deliver()
    }
    if (inboxBusy || Date.now() < deadline || (!toast.hidden && toast.classList.contains('due')))
      return
    const due = eligible(records(), local.room || '', false, Date.now())
    if (!due) return
    due.offered = true
    try {
      await save()
    } catch {
      due.offered = false
      return
    }
    if (!local.focus && visible && records().includes(due)) {
      tip('有件记挂的事 · 点这里看看', true)
      if (tab === 1 && !panel.hidden && !input('memory').value) render()
    } else if (records().includes(due)) {
      due.offered = false
      await save()
    }
  }, 1000)
}
void start()
