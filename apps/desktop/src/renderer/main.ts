import { expireMoments, recordMoment } from './moments'
import { clearMoment, playMoment } from './moment-scene'
import { pruneInbox, takePlate } from './inbox'
import { WorldClock } from './world-clock'
import { previewCard, saveCard, dismissCard } from './postcard-preview'
import { landscapePhase } from './diary-summary'
import { tapPass } from './stage-motion'
import { side } from '../../../../packages/world/simulation'
import { esc } from './panel-elements'
import { tabDestination, updatePanel, resetPanel } from './panel-host'
import { panelContent } from './panels'
import type { Bridge } from '../preload/desktop-bridge'
import type {
  Action,
  Command,
  LocalState,
  View,
  ServerMessage,
  Memory,
} from '../../../../packages/protocol/messages'
import { stageControls, stopButterflies, practice, receive, clearGift } from './stage'
import { icon, pet, potato } from './art'
import { formChanged, pickDate, propose, readForm, refreshTimeHint, restoreForm } from './care-form'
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
const clock = new WorldClock()
const api = window.desk,
  el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const uid = () => crypto.randomUUID()
const panel = el('panel'),
  body = el('body'),
  toast = el('toast')
let local: LocalState,
  view: View | null = null,
  connected = false,
  tab = 0,
  visible = true,
  ai = false,
  profile = '',
  endpoint = ''
let code = '',
  request = '',
  guest = '',
  notice = '',
  checkWords = '',
  failure = '',
  joinDraft = '',
  nameDraft: string | undefined,
  keyboard = false,
  diaryDay = '',
  selectedDay = '',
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
let lastWish = -Infinity
let momentUntil = 0
function resetMoment() {
  clearMoment()
  momentUntil = 0
  el('wish').classList.remove('holding')
}
function wish() {
  if (
    !connected ||
    !view?.wishEnabled ||
    view.room !== local.room ||
    !visible ||
    performance.now() - lastWish < 1200
  )
    return
  lastWish = performance.now()
  // One local pulse, regardless of what the other person did. Never retry a private gesture.
  el('wish').classList.add('holding')
  window.setTimeout(() => el('wish').classList.remove('holding'), 1050)
  api.submit(command({ kind: 'wish' }))
  if (tab === 0) close()
}
function showMoment(side: 0 | 1, elapsed = 0, mode: 'live' | 'preview' | 'replay' = 'live') {
  if (
    local.focus ||
    !visible ||
    inboxBusy ||
    view?.world.trip ||
    view?.world.ball.at ||
    performance.now() < deadline ||
    !toast.hidden ||
    elapsed > 1800
  )
    return false
  momentUntil = performance.now() + 5500 - elapsed
  playMoment(side, elapsed, mode)
  return true
}
async function noticeMoment(snapshot: View) {
  const prior = local.moments,
    priorId = local.lastMomentId
  if (!recordMoment(local, snapshot, clock.read())) return
  try {
    await save()
  } catch {
    if (local.room === snapshot.room) {
      local.moments = prior
      local.lastMomentId = priorId
    }
    return
  }
  if (view?.room !== snapshot.room || local.lastMomentId !== snapshot.moment?.id) return
  if (tab === 2 && !local.focus && visible) render()
  if (!local.received?.length)
    showMoment(snapshot.side, Math.max(0, clock.read() - snapshot.moment!.at))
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
  formChanged('due')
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
  el('wish').hidden = !view?.wishEnabled
  input('share').disabled = Boolean(local.pending)
  el('remember').toggleAttribute('data-warm', !local.focus && !!local.received?.length)
  el('share').innerHTML =
    potato() +
    '<span>' +
    (local.pending
      ? '正在确认…'
      : view
        ? '大的给 ' + esc(view.partner)
        : local.room
          ? '暂时离线'
          : '试着分一下') +
    '</span>'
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
function clearPairing() {
  code = request = notice = guest = checkWords = joinDraft = ''
  expires = 0
}
let startButterflies: () => boolean = () => false
function open(n: number, day = '') {
  stopButterflies()
  dismissCard()
  if (panel.hidden) resetPanel()
  panel.hidden = false
  selectedDay = day
  tab = n
  confirmLeave = false
  render()
}
function close() {
  dismissCard()
  keyboard = false
  panel.hidden = true
  api.edit(false)
}
const records = () =>
  local.memories.filter((m) => m.room === (local.room || '')).sort((a, b) => a.due - b.due)
function render() {
  if (panel.hidden) return
  api.edit(keyboard || tab === 1 || tab === 3)
  if (tab === 0 || tab === 2) diaryDay = dayKey(Date.now())
  const markup = panelContent(tab, {
    failure,
    checkWords,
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
    selectedDay,
    reminderId,
    serverNow: clock.read(),
    records,
    escSide,
  })
  updatePanel(tab, markup, editing, () => {
    if (tab === 1) restoreForm(drafts.get(editing))
    if (tab === 3) {
      const verify = document.getElementById('verified') as HTMLInputElement | null
      if (verify) {
        const button = body.querySelector<HTMLButtonElement>('[data-do="approve"]')!
        button.disabled = true
        verify.onchange = () => {
          button.disabled = !verify.checked
        }
      }
      if (document.getElementById('join')) input('join').value = joinDraft
      if (document.getElementById('name') && nameDraft !== undefined && !input('name').readOnly)
        input('name').value = nameDraft
      countdown()
      latencyLabel()
    }
  })
}
function countdown() {
  const slot = document.getElementById('expires')
  if (!slot || !code) return
  const seconds = Math.max(0, Math.ceil((expires - clock.read()) / 1000))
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
    resetMoment()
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
    resetMoment()
    toast.hidden = true
    close()
  }
  controls()
  await save()
  if (!local.focus) {
    await deliver()
    if (!panel.hidden) render()
  }
}
async function action(key: string) {
  const [op, arg] = key.split(':')
  const m = records().find((x) => x.id === arg)
  if (m && local.pending && local.source === m.id) return tip('正在确认这份心意，请稍后修改')
  switch (op) {
    case 'postcard':
      if (week && tab === 2) {
        keyboard = true
        api.edit(true)
        return previewCard(local)
      }
      return
    case 'card-save':
      return saveCard(local.room || '')
    case 'card-close':
      return dismissCard()
    case 'end-focus':
      if (local.focus) await focus()
      return
    case 'send':
      if (view) return share()
      return
    case 'pass':
      if (
        !view ||
        !connected ||
        view.world.ball.at ||
        view.world.trip ||
        side(view.world.pet) !== view.side ||
        side(view.world.ball.x) !== view.side
      )
        return tip('等线团和球回到这边再传吧')
      api.submit(command(tapPass(view.side, view.world.ball.x)))
      return close()
    case 'wish':
      return wish()
    case 'preview-moment':
      if (local.room || view) return
      if (local.focus) return tip('结束专注后可以预览星轨')
      toast.hidden = true
      clearGift()
      if (showMoment(0, 0, 'preview')) close()
      return
    case 'replay':
      if (!local.room || !local.moments?.some((x) => x.at === Number(arg))) return
      if (local.focus) return tip('结束专注后可以回看星轨')
      if (view?.world.trip || view?.world.ball.at || inboxBusy) return tip('等线团停稳再看星轨')
      toast.hidden = true
      deadline = 0
      if (showMoment(view?.side ?? 0, 0, 'replay')) close()
      return
    case 'clear-moments':
      local.moments = []
      resetMoment()
      await save()
      return render()
    case 'reset-ping':
      maxLatency = samples = 0
      return latencyLabel()
    case 'day':
      if (tab !== 2 || !week) return
      selectedDay = selectedDay === arg ? '' : arg
      return render()
    case 'lamp':
      if (!view || tab !== 0) return
      week = true
      return open(2, arg)
    case 'week':
      week = true
      return open(2)
    case 'period':
      selectedDay = ''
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
      if (+arg === tab) return
      editing = ''
      return open(+arg)
    case 'fold':
      return close()
    case 'pair':
      return open(3)
    case 'quit':
      return api.quit()
    case 'flutter':
      if (startButterflies()) close()
      else tip('等线团休息好、收下心意再玩吧')
      return
    case 'preview':
      resetMoment()
      practice()
      close()
      return tip('这是本机预览，未发给任何人')
    case 'home':
      api.submit(command({ kind: 'home' }))
      return close()
    case 'name':
      if (!input('name').value.trim()) return tip('请填写昵称')
      if (input('name').value.trim() !== local.name) {
        const previous = local.name
        local.name = input('name')
          .value.trim()
          .replace(/[\p{Cc}\p{Bidi_Control}]/gu, '')
          .trim()
        if (!local.name) {
          local.name = previous
          return tip('请填写有效昵称')
        }
        clearPairing()
        try {
          await save()
        } catch {
          local.name = previous
          return
        }
        nameDraft = undefined
        tip('昵称已保存')
      }
      return
    case 'copy':
      if (!code || clock.read() >= expires) return tip('邀请码已过期，请取消后重新生成')
      try {
        await navigator.clipboard.writeText(code)
      } catch {
        return tip('无法复制，请手动选择邀请码')
      }
      return tip('邀请码已复制')
    case 'invite':
    case 'cancel':
      if (op === 'invite' && input('name').value.trim() !== local.name)
        return tip('请先保存修改后的昵称')
      api.submit(command({ kind: op }))
      clearPairing()
      return render()
    case 'join':
      if (input('name').value.trim() !== local.name) return tip('请先保存修改后的昵称')
      if (!/^\d{8}$/.test(joinDraft)) return tip('请输入 8 位数字邀请码')
      api.submit(command({ kind: 'join', code: joinDraft }))
      return
    case 'approve':
      if (guest === local.name && !input('verified')?.checked)
        return tip('昵称相同，请先与对方核对')
      if (code && clock.read() >= expires) return tip('邀请已过期，请重新生成')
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
    case 'pick-date':
      if (tab === 1) pickDate(arg, captureDraft)
      return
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
async function prune() {
  if (!view || inboxBusy) return
  const prior = local.plate
  if (!pruneInbox(local, clock.read())) return
  if (prior && !local.plate) clearGift()
  controls()
  if (tab === 2) render()
  await save()
}
async function deliver(manual = false) {
  if (!view || !connected || local.focus || !visible || inboxBusy || performance.now() < deadline)
    return
  if (view.world.trip || view.world.ball.at) return
  const room = view.room
  const item = takePlate(local, room, manual, Date.now())
  if (!item) return
  const { gift: g, rollback } = item
  inboxBusy = true
  try {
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
    resetMoment()
    receive(g)
    tip(view.partner + ' 把大的一半留给了你' + (g.template === 'luck' ? ' ★' : ''))
    deadline = performance.now() + 9000
    if (tab === 0 || tab === 2) render()
  } finally {
    inboxBusy = false
    controls()
  }
}
async function onMessage(msg: ServerMessage, receivedAt: number) {
  if (msg.type === 'pong') {
    const rtt = msg.rtt ?? -1
    clock.observe(msg.now, rtt, receivedAt)
    if (view && rtt >= 0 && rtt < 14000) {
      samples++
      latency = Math.round(rtt)
      maxLatency = Math.max(maxLatency, latency)
      latencyLabel()
    }
    return
  }
  if (msg.type === 'offline') {
    failure = msg.reason || ''
    if (!connected) {
      if (tab === 3) render()
      return
    }
    connected = false
    resetMoment()
    view = null
    clearPairing()
    replaying = false
    controls()
    if (tab === 3 || tab === 0 || (tab === 1 && local.room)) render()
    return
  }
  if (msg.type === 'sync') {
    const old = local.room || '',
      next = msg.view?.room || '',
      first = !connected
    if (first) clock.reset(msg.now, receivedAt)
    connected = true
    failure = ''
    view = msg.view
    if (old !== next) {
      dismissCard()
      nameDraft = undefined
      clearPairing()
      clearGift()
      resetMoment()
      lastWish = -Infinity
      local.moments = []
      local.lastMomentId = undefined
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
      if (!panel.hidden) open(!next && tab === 3 ? 3 : 0)
    }
    controls()
    if (view) {
      await prune()
      if (first && local.plate) receive(local.plate, true)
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
      if (view.world.trip || view.world.ball.at) resetMoment()
      await deliver()
      if (view?.moment) await noticeMoment(view)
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
      if (tab === 0 || tab === 2) render()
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
    checkWords = msg.checkWords || ''
    request = msg.request
    guest = msg.name
  }
  if (msg.type === 'note') {
    if (msg.text.startsWith('等 ')) {
      notice = msg.text
      checkWords = msg.checkWords || ''
      joinDraft = ''
    } else {
      clearPairing()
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
  el('wish').innerHTML = icon('heart')
  el('wish').onclick = wish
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
  let tilePress: { x: number; y: number; room?: string } | undefined
  panel.onpointerdown = (e) => {
    tilePress = (e.target as Element).closest('[data-do="send"]')
      ? { x: e.clientX, y: e.clientY, room: view?.room }
      : undefined
  }
  panel.onpointercancel = () => {
    tilePress = undefined
  }
  panel.onclick = (e) => {
    const k = (e.target as Element).closest('button')?.dataset.do
    if (
      k === 'send' &&
      e.detail > 0 &&
      (!tilePress ||
        tilePress.room !== view?.room ||
        Math.hypot(e.clientX - tilePress.x, e.clientY - tilePress.y) > 9)
    )
      return
    tilePress = undefined
    if (k) void action(k)
  }
  panel.oninput = (e) => {
    const field = e.target as HTMLInputElement
    if (field.id === 'name') nameDraft = field.value
    if (field.id === 'join') {
      const value = field.value.normalize('NFKC').replace(/[\s-]/g, '')
      if (value !== field.value) field.value = value
      joinDraft = value
    }
    if (tab === 1) {
      formChanged(field.id)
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
    if (panel.hidden || e.isComposing || document.querySelector('dialog[open]')) return
    if (e.key === 'Escape') return close()
    if (e.key === 'Enter' && (e.target as HTMLElement).id === 'join') {
      e.preventDefault()
      void action('join')
      return
    }
    if (e.key === 'Tab') keyboard = true
    const lamp = (e.target as HTMLElement).closest<HTMLButtonElement>('.lamp-row button')
    if (lamp && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      const lamps = Array.from(body.querySelectorAll<HTMLButtonElement>('.lamp-row button'))
      const i = lamps.indexOf(lamp)
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? lamps.length - 1
            : (i + (e.key === 'ArrowLeft' ? -1 : 1) + lamps.length) % lamps.length
      lamps.forEach((b, j) => (b.tabIndex = j === next ? 0 : -1))
      lamps[next].focus()
      return
    }
    const next = tabDestination(e, tab)
    if (next === undefined) return
    e.preventDefault()
    keyboard = true
    void action('tab:' + next)
    el('tab-' + next).focus()
  })
  api.onPanel((v) => {
    if (v === 'focus') return void focus()
    keyboard = v === 'keyboard'
    open(0)
    if (keyboard) el('tab-0').focus()
  })
  api.visible((v) => {
    visible = v
    if (!visible) stopButterflies()
    if (!visible) {
      resetMoment()
      close()
      toast.hidden = true
    }
  })
  let chain = Promise.resolve()
  api.events((msg) => {
    const receivedAt = performance.now()
    chain = chain
      .then(() => onMessage(msg, receivedAt))
      .catch(() => tip('状态更新失败，请检查本机存储'))
  })
  api.start()
  controls()
  if (!local.room && !local.focus) open(0)
  startButterflies = stageControls(
    () => ({
      now: clock.read(),
      focus: local.focus,
      visible,
      waiting: !!local.received?.length,
      occupied:
        performance.now() < momentUntil ||
        !!local.plate ||
        inboxBusy ||
        (!toast.hidden && toast.classList.contains('due')),
      connected,
      paired: !!local.room,
      view,
    }),
    (a) => api.submit(command(a)),
    tip,
    close,
  )
  let lastMinute = Math.floor(Date.now() / 60000)
  setInterval(() => {
    countdown()
    const minute = Math.floor(Date.now() / 60000)
    if (minute !== lastMinute && tab === 1 && !panel.hidden) refreshTimeHint()
    lastMinute = minute
    if (
      tab === 0 &&
      !panel.hidden &&
      (body.querySelector<HTMLElement>('.hero')?.dataset.phase !== landscapePhase() ||
        diaryDay !== dayKey(Date.now()))
    )
      render()
    if (tab === 2 && !panel.hidden && diaryDay !== dayKey(Date.now())) render()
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
  await prune()
  if (expireMoments(local, clock.read())) {
    await save()
    if (tab === 2) render()
  }
  if (local.focus && local.focusUntil && Date.now() >= local.focusUntil) await focus()
  if (local.focus || !visible) return
  if (local.received?.length && connected && view) await deliver()
  if (
    inboxBusy ||
    performance.now() < Math.max(deadline, momentUntil) ||
    (!toast.hidden && toast.classList.contains('due'))
  )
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
