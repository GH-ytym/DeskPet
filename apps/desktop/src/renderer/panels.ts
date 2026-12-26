import { connectionPanel, type Pairing } from './connection-panel'
import { dailyMoments } from './moments'
import type { LocalState } from '../../../../packages/protocol/messages'
import { icon, pet } from './art'
import { homePanel } from './home-panel'
import { esc, btn, date } from './panel-elements'
import { diarySummary } from './diary-summary'
import { dayKey, actionable, canSuggest, localDate, quickTimes } from '../main/reminders'
type PanelState = Pairing & {
  ai: boolean
  serverNow: number
  reminderId: string
  week: boolean
  selectedDay: string
  editing: string
  records: () => LocalState['memories']
}
export function panelContent(tab: number, state: PanelState) {
  const { local, view, ai, week, editing, records } = state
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
      `<div class="diary-head"><h2>${m ? '编辑这件事' : '有什么想记住的事？'}</h2><small class="local-tag">${icon('lock')}仅存本机</small></div><div class="notepaper">
      <textarea maxlength="200" aria-label="提醒内容" id="memory" placeholder="小雨下周三面试，前一天晚上八点提醒我">${esc(m?.text || '')}</textarea>
      <div class="extract"><div id="date-options" hidden role="group" aria-label="为这一天选择提醒时刻"></div>${btn('parse', icon('clock') + '<span id="time-hint">本机提取时间</span>')}${ai ? btn('model', icon('spark') + '提取选中文字') : ''}<small>${ai ? '先选中，再授权' : '不会自动发送'}</small></div></div>
      <small id="candidate" role="status"></small>
      <div class="quick-times" role="group" aria-label="快捷选择时间">${quickTimes.map((label, i) => btn('quick:' + i, label, 'time-chip')).join('')}</div>
      <label class="due-line">提醒时间 <input id="due" type="datetime-local" value="${m ? localDate(new Date(m.due)) : ''}"></label>
      <label id="partner-opt" ${local.room ? '' : 'hidden'}><input id="partner-care" type="checkbox" ${m?.partnerCare ? 'checked' : ''}>到时提醒我给「${esc(view?.partner || '当前伙伴 · 离线')}」送心意</label>
      <label id="event-opt" ${m?.partnerCare ? '' : 'hidden'}>事件日期 <input id="event" type="date" value="${esc(m?.eventDate || '')}"><small>可选 · 提前一天或更早提醒</small></label>
      <div class="actions">${btn('save', m ? '保存修改' : '确认记下', 'primary')}${btn('log', '查看手记')}</div>
      <small>${view ? '关怀建议 8–22 点每天最多一次，私人提醒按设定时间。' : '未配对时只提醒自己。'}${m?.zone ? '原时区：' + esc(m.zone) + '，当前显示本机时间。' : ''}</small>`
    )
  }
  function diary() {
    const list = records()
    const { history, events, days, stats } = diarySummary(local, week)
    const selected = week && days.find((d) => d.key === state.selectedDay)
    const fragments = selected ? events.filter((e) => dayKey(e.at) === selected.key) : events
    const timeline = fragments
      .map((e) => `<p class="entry">${date(e.at)}　${esc(e.text)}</p>`)
      .join('')
    const { sent, received: got } = stats
    const stars = local.room ? dailyMoments(local.moments ?? [], state.serverNow, week) : []
    const upcoming = list.filter((m) => !m.done && m.due > Date.now()).length
    const summary = events.length
      ? `${week ? '有 ' + stats.days + ' 天有收发记录。' : ''}送出 ${sent} 份心意，收到 ${got} 份暖意。`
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
      ${
        week
          ? `<div class="week-strip" role="list" aria-label="近七天的收发记录">${days
              .map((d) => {
                const label = d.key + '：送出 ' + d.sent + '，收到 ' + d.received
                return `<span role="listitem"><button data-do="day:${d.key}" aria-label="${label}" aria-pressed="${!!selected && d.key === selected.key}" title="${label}" class="${d.sent + d.received ? 'active' : ''}">周${d.label}<b>${d.sent + d.received || '·'}</b></button></span>`
              })
              .join('')}</div>
 ${selected ? `<div class="day-replay"><b>${selected.key} · 小窝片段</b>${timeline || '<p>这一天没有收发记录。</p>'}</div>` : ''}
 <div class="line-footer"><small>${selected ? '再点一次收起' : '一天一盏灯 · 点日期回看'}</small>${btn('postcard', icon('mail') + '制作明信片', 'time-chip')}</div>`
          : ''
      }
      ${bookmarks}
      ${inbox ? `<div class="row"><span class="grow">有心意在食盒里保温</span>${local.focus ? '结束专注后可查看' : btn('next', '打开食盒')}</div>` : ''}
      <div class="row"><b class="grow">我的备忘</b>${btn('care', '＋ 记一件事')}</div>
      ${list.length ? '' : '<p class="empty">还没有备忘。下一次，想记得什么？</p>'}
      ${list
        .map(
          (
            m,
          ) => `<div class="row memo"><div class="grow">${esc(m.text)}<p>${date(m.due)} · ${m.done ? '已结束' : m.due > Date.now() ? (m.partnerCare ? '关怀建议' : '待提醒') : actionable(m, Date.now()) ? '已到期' : '已过期'}${m.eventDate ? ' · 事件 ' + esc(m.eventDate) : ''}</p></div>
        ${m.done ? '' : btn('skip:' + m.id, icon('check') + '<span class="sr">完成</span>')}
        ${btn('edit:' + m.id, icon('edit') + '<span class="sr">编辑</span>') + btn('delete:' + m.id, icon('trash') + '<span class="sr">删除</span>')}</div>`,
        )
        .join('')}
      ${!selected && events.length ? '<h2>小窝片段</h2>' : ''}
      ${selected ? '' : timeline}
      ${history.length ? btn('export', '导出全部收发片段', 'time-chip') : ''}
      ${archive.length ? `<details><summary>其他配对与单人备忘 · 已暂停</summary>${archive.map((m) => `<div class="row"><span class="grow">${esc(m.text)}</span>${btn('purge:' + m.id, '删除')}</div>`).join('')}</details>` : ''}
      <p><small>仅汇总本机实际记录的互动，不读取其他应用。导出不含私人备忘。</small></p>`
  }
  return [() => homePanel(local, view), care, diary, () => connectionPanel(state)][tab]()
}
