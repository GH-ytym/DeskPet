import { dailyMoments } from './moments'
import type { LocalState, View } from '../../../../packages/protocol/messages'
import { landscape, icon, pet } from './art'
import { actionable, canSuggest, dayKey, localDate, quickTimes } from '../main/reminders'
export const esc = (v: string) => v.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
export const btn = (id: string, html: string, cls = 'secondary') =>
  '<button data-do="' + id + '" class="' + cls + '">' + html + '</button>'
const date = (t: number) =>
  new Date(t).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const mood: Record<string, string> = {
  work: '白天 · 伏案时光',
  rest: '夜间 · 小憩时光',
  away: '暂离',
  quiet: '静静歇会儿',
  '': '未共享状态',
}

type PanelState = {
  local: LocalState
  view: View | null
  connected: boolean
  ai: boolean
  profile: string
  endpoint: string
  request: string
  guest: string
  code: string
  notice: string
  confirmLeave: boolean
  serverNow: number
  reminderId: string
  week: boolean
  editing: string
  records: () => LocalState['memories']
  escSide: () => string
}
export function panelContent(tab: number, state: PanelState) {
  const {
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
    week,
    editing,
    records,
    escSide,
  } = state
  function hero(title: string, subtitle: string) {
    return `<div class="hero">${landscape}<div class="animal">${pet}</div><div class="overline">线团的日常</div><h1>${title}</h1><small>${subtitle}</small></div>`
  }
  function welcome() {
    if (!view && local.room)
      return (
        hero('线团正在找路。', '小窝暂时离线，连接恢复后自动同步。') +
        '<h2>先记在这里</h2><p>你可以照常记事、查看手记和接收本机提醒。离线期间不会发送心意。</p><div class="actions">' +
        btn('care', '记一件事', 'primary') +
        btn('log', '查看手记') +
        btn('quit', '退出桌宠', '') +
        '</div>'
      )
    if (!view)
      return (
        hero('今天，分你一半。', '一只小兽，住在两个人的桌角。') +
        '<h2>先和线团打个招呼</h2><p>摸摸它的脑袋，或按住它，挪到喜欢的桌角。<br>配对后，它会把大的那半烤红薯送到对方桌上。</p><div class="actions">' +
        btn('pair', icon('link') + '邀请或加入', 'primary') +
        btn('preview', '试分红薯') +
        btn('preview-moment', icon('heart') + '预览碰爪', 'wish-pill') +
        '</div>'
      )
    return (
      hero(
        '和 ' + esc(view.partner.slice(0, 6)) + ' 的小窝',
        esc(mood[view.mood] || '未共享状态'),
      ) +
      (view.wishEnabled
        ? `<div class="wish-strip">${btn('wish', icon('heart') + ' 刚好想你', 'wish-pill')}<small>只点一次，悄悄藏好。<br>10 分钟内两人都点了，星星才会碰爪。</small></div>`
        : '') +
      '<h2>把球甩向' +
      (view.side === 0 ? '右边 →' : '左边 ←') +
      '</h2><p>轻点球就能传过去，也能甩出。滚动时点一下就能停住。<br>不想打扰对方？点一下底部的红薯，把大的那半送过去。</p><div class="actions">' +
      btn('fold', '回到桌角 ' + icon('down'), 'primary') +
      btn('home', '送线团回窝') +
      (view.wishEnabled
        ? local.focus
          ? '<small>' +
            (local.focusUntil ? '专注到 ' + date(local.focusUntil) : '正在专注') +
            '</small>'
          : btn('timed', icon('moon') + '25 分钟', 'time-chip')
        : '') +
      '</div>'
    )
  }
  function pairing() {
    if (!connected)
      return (
        '<h2>正在连接小窝…</h2><p>请确认服务端正在运行。</p><small>' + esc(endpoint) + '</small>'
      )
    if (view)
      return `<h2>${esc(local.name)} 与 ${esc(view.partner)}</h2><p>本机位于${escSide()}。跨屏时向${view.side === 0 ? '右' : '左'}侧抛球。</p>
 <div class="row"><small id="latency" class="grow"></small>${btn('reset-ping', '重新计时', 'time-chip')}</div>
 <div class="row"><span class="grow">对方的环境状态</span><strong>${esc(mood[view.mood] || '未共享状态')}</strong></div>
 <label><input id="presence" type="checkbox" ${local.share ? 'checked' : ''}>允许共享本机粗略状态</label>
 <p>只按白天 / 夜间和离开 5 分钟自动更新。默认关闭，不发送软件、屏幕、已读或专注状态。</p>
 <small>本地档案：${esc(profile)}</small>
 <div class="actions">${btn('leave', confirmLeave ? '确认解除并清除本机共享记录' : '解除配对', 'warn')}${btn('quit', '退出桌宠')}</div>`
    return `<h2>连接另一个桌角</h2><div class="row"><input id="name" maxlength="14" value="${esc(local.name)}" aria-label="自己的昵称">${btn('name', '保存昵称')}</div>
 ${request ? '<div class="status">' + esc(guest) + ' 申请加入你的小窝<div class="actions">' + btn('approve', '确认配对', 'primary') + btn('cancel', '拒绝') + '</div></div>' : code ? '<div class="row"><div class="grow"><small>一次性邀请码 · <span id="expires">5 分钟有效</span></small><div class="code">' + esc(code) + '</div></div>' + btn('copy', icon('copy') + '复制') + btn('cancel', '取消') + '</div>' : notice ? '<div class="status">' + esc(notice) + ' ' + btn('cancel', '取消') + '</div>' : '<div class="actions">' + btn('invite', '生成邀请码', 'primary') + '<span class="sub">或输入对方的 8 位数字</span></div><div class="row"><input id="join" inputmode="numeric" maxlength="8" placeholder="输入配对码">' + btn('join', '申请加入 ' + icon('arrow'), 'secondary') + '</div>'}
 <p>请先核对彼此的昵称。邀请码仅通过你信任的方式发送。</p><small>本地档案：${esc(profile)}</small> ${btn('quit', '退出桌宠', '')}`
  }
  function care() {
    const m = records().find((x) => x.id === editing)
    const due =
      !local.focus &&
      !m &&
      records()
        .sort((a, b) => Number(b.id === state.reminderId) - Number(a.id === state.reminderId))
        .find((x) => actionable(x, Date.now()) && (!x.partnerCare || x.offered))
    let suggestion = ''
    if (due) {
      const partner = view && canSuggest(due, view.room, Date.now()) ? esc(view.partner) : ''
      const template = /面试|考试|答辩/.test(due.text) ? '星结好运' : '大的那半红薯'
      suggestion = `<div class="status"><b>提醒：${esc(due.text)}</b>
      ${partner ? `<p>只送出「${template}」，不附上备忘。</p>` : ''}
      <details><summary>为什么提醒我？</summary>你在本机设置了 ${date(due.due)} 的${due.partnerCare ? '关怀建议' : '私人提醒'}。${btn('edit:' + due.id, '改期') + btn('delete:' + due.id, '删除')}</details>
      <div class="actions">${partner ? btn('gift:' + due.id, '送' + template + '给 ' + partner, 'primary') : ''}
      ${btn('later:' + due.id, '稍后') + btn('skip:' + due.id, partner ? '这次不用' : '知道了')}</div></div>`
    }
    return (
      suggestion +
      `<h2>${m ? '编辑这件事' : '有什么想记住的事？'}</h2>
      <textarea maxlength="200" aria-label="提醒内容" id="memory" placeholder="小雨下周三面试，前一天晚上八点提醒我">${esc(m?.text || '')}</textarea>
      <div class="extract">${btn('parse', icon('clock') + '本机提取时间')}${ai ? btn('model', icon('spark') + '提取选中文字') : ''}<small>${ai ? '先选中，再授权' : '仅在本机处理'}</small></div>
      <small id="candidate" role="status"></small>
      <div class="quick-times" role="group" aria-label="快捷选择时间">${quickTimes.map((label, i) => btn('quick:' + i, label, 'time-chip')).join('')}</div>
      <label>提醒时间 <input id="due" type="datetime-local" value="${m ? localDate(new Date(m.due)) : ''}"></label>
      <label id="partner-opt" ${local.room ? '' : 'hidden'}><input id="partner-care" type="checkbox" ${m?.partnerCare ? 'checked' : ''}>到时建议我给「${esc(view?.partner || '当前伙伴 · 离线')}」送一份心意</label>
      <label id="event-opt" ${m?.partnerCare ? '' : 'hidden'}>事件日期 <input id="event" type="date" value="${esc(m?.eventDate || '')}"><small>可选 · 提前一天或更早提醒</small></label>
      <div class="actions">${btn('save', m ? '保存修改' : '确认记下', 'primary')}${btn('log', '查看手记')}</div>
      <small>仅保存在本机，不会自动发送。${view ? '关怀建议 8–22 点每天最多一次，私人提醒按设定时间。' : '未选对象时只提醒自己。'}${m?.zone ? '原时区：' + esc(m.zone) + '，当前显示本机时间。' : ''}</small>`
    )
  }
  function diary() {
    const list = records()
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    if (week) start.setDate(start.getDate() - 6)
    const history = local.events.filter((e) => e.room === (local.room || ''))
    const events = history.filter((e) => e.at >= +start && e.at <= Date.now())
    const sent = events.filter((e) => e.text.startsWith('送出')).length,
      got = events.length - sent
    const days = new Set(events.map((e) => dayKey(e.at))).size
    const stars = local.room ? dailyMoments(local.moments ?? [], state.serverNow, week) : []
    const upcoming = list.filter((m) => !m.done && m.due > Date.now()).length
    const summary = events.length
      ? `${week ? '有 ' + days + ' 天有收发记录。' : ''}送出 ${sent} 份心意，收到 ${got} 份暖意。`
      : stars.length
        ? '两颗星星刚好在这里相遇了。'
        : '小窝很安静。'
    const inbox = local.received?.length
    const bookmarks = stars.length
      ? `<div class="moment-book">
        <div class="moment-head">${icon('spark')}<b>刚好想你</b><small>本机回看 · 近 7 天</small></div>
        ${stars.map((m) => `<div class="moment-line"><span class="grow">${date(m.at)}　两颗星星碰了爪</span>${btn('replay:' + m.at, '回看星轨', 'replay')}</div>`).join('')}
        <details><summary>关于这个片段</summary><p>只有双方都点过心形，才会在这里留下当天最近的一次相遇。匹配结果在服务端保留 24 小时供重连。回看、清除只影响本机，不随收发记录导出。</p>${btn('clear-moments', '清除本机全部星轨', 'warn')}</details>
      </div>`
      : ''
    const archive = local.memories.filter((x) => x.room !== (local.room || ''))
    return `<div class="diary-head"><h2>${week ? '近七天' : '今天'}的生活小结</h2>${btn('period', week ? '看今天' : '近七天', 'time-chip')}</div>
      <div class="digest"><div>${summary}<br><small>${upcoming ? '还有 ' + upcoming + ' 件事等你记挂。' : '暂时没有要提醒的事。'}</small></div><div class="animal">${pet}</div></div>
      ${bookmarks}
      ${inbox ? `<div class="row"><span class="grow">有心意在食盒里保温</span>${local.focus ? '结束专注后可查看' : btn('next', '打开食盒')}</div>` : ''}
      <div class="row"><b class="grow">我的备忘</b>${btn('care', '＋ 记一件事')}</div>
      ${list
        .map(
          (
            m,
          ) => `<div class="row"><div class="grow">${esc(m.text)}<p>${date(m.due)} · ${m.done ? '已结束' : m.due > Date.now() ? (m.partnerCare ? '关怀建议' : '待提醒') : actionable(m, Date.now()) ? '已到期' : '已过期'}${m.eventDate ? ' · 事件 ' + esc(m.eventDate) : ''}</p></div>
        ${m.done ? '' : btn('skip:' + m.id, icon('check') + '<span class="sr">完成</span>')}
        ${btn('edit:' + m.id, icon('edit') + '<span class="sr">编辑</span>') + btn('delete:' + m.id, icon('trash') + '<span class="sr">删除</span>')}</div>`,
        )
        .join('')}
      ${events.length ? '<h2>小窝片段</h2>' : ''}
      ${events.map((e) => `<p class="entry">${date(e.at)}　${esc(e.text)}</p>`).join('')}
      ${history.length ? btn('export', '导出全部收发片段', 'time-chip') : ''}
      ${archive.length ? `<details><summary>其他配对与单人备忘 · 已暂停</summary>${archive.map((m) => `<div class="row"><span class="grow">${esc(m.text)}</span>${btn('purge:' + m.id, '删除')}</div>`).join('')}</details>` : ''}
      <p><small>仅汇总本机实际记录的互动，不读取其他应用。导出不含私人备忘。</small></p>`
  }
  if (tab === 0 && view?.wishEnabled) {
    return '<div class="paired-home">' + welcome() + '</div>'
  }
  return (
    [welcome, care, diary, pairing][tab]() +
    (tab === 0
      ? '<div class="focus-row">' +
        (local.focus
          ? local.focusUntil
            ? '专注到 ' + date(local.focusUntil)
            : '正在专注'
          : btn('timed', icon('moon') + '专注 25 分钟', 'time-chip')) +
        '</div>'
      : '')
  )
}
