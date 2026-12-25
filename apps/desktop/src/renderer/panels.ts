import type { LocalState, View } from '../../../../packages/protocol/messages'
import { landscape, icon, pet } from './art'
import { actionable, localDate, quickTimes } from '../main/reminders'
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
        btn('preview', '自己试一试') +
        '</div>'
      )
    return (
      hero(
        '和 ' + esc(view.partner.slice(0, 6)) + ' 的小窝',
        esc(mood[view.mood] || '未共享状态'),
      ) +
      '<h2>把球甩向' +
      (view.side === 0 ? '右边 →' : '左边 ←') +
      '</h2><p>松手的速度决定它飞多远，落地滚动时点一下就能停住。<br>不想打扰对方？点一下底部的红薯，把大的那半送过去。</p><div class="actions">' +
      btn('fold', '回到桌角 ' + icon('down'), 'primary') +
      btn('home', '送线团回窝') +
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
 <div class="row"><span class="grow">对方的环境状态</span><strong>${mood[view.mood]}</strong></div>
 <label><input id="presence" type="checkbox" ${local.share ? 'checked' : ''}>允许共享本机粗略状态</label>
 <p>只按白天 / 夜间和离开 5 分钟自动更新。默认关闭，不发送软件、屏幕、已读或专注状态。</p>
 <small>本地档案：${esc(profile)}</small>
 <div class="actions">${btn('leave', confirmLeave ? '确认解除并清除本机共享记录' : '解除配对', 'warn')}${btn('quit', '退出桌宠')}</div>`
    return `<h2>连接另一个桌角</h2><div class="row"><input id="name" maxlength="14" value="${esc(local.name)}" aria-label="自己的昵称">${btn('name', '保存昵称')}</div>
 ${request ? '<div class="status">' + esc(guest) + ' 申请加入你的小窝<div class="actions">' + btn('approve', '确认配对', 'primary') + btn('cancel', '拒绝') + '</div></div>' : code ? '<div class="row"><div class="grow"><small>一次性邀请码 · 5 分钟有效</small><div class="code">' + code + '</div></div>' + btn('copy', icon('copy') + '复制') + btn('cancel', '取消') + '</div>' : notice ? '<div class="status">' + esc(notice) + ' ' + btn('cancel', '取消') + '</div>' : '<div class="actions">' + btn('invite', '生成邀请码', 'primary') + '<span class="sub">或输入对方的 8 位数字</span></div><div class="row"><input id="join" inputmode="numeric" maxlength="8" placeholder="输入配对码">' + btn('join', '申请加入 ' + icon('arrow'), 'secondary') + '</div>'}
 <p>请先核对彼此的昵称。邀请码仅通过你信任的方式发送。</p><small>本地档案：${esc(profile)}</small> ${btn('quit', '退出桌宠', '')}`
  }
  function care() {
    const m = records().find((x) => x.id === editing)
    const due = records().find((x) => actionable(x, Date.now()))
    const suggestion =
      due && !view && !local.focus
        ? '<div class="status">提醒：' +
          esc(due.text) +
          '<div class="actions">' +
          btn('skip:' + due.id, '知道了') +
          btn('later:' + due.id, '稍后') +
          '</div></div>'
        : due && view && !local.focus
          ? `<div class="status"><b>${esc(due.text)}</b><br>这是你记下的事。要让线团带一份${/面试|考试|答辩/.test(due.text) ? '星结好运' : '热乎的红薯'}吗？<div class="actions">${btn('gift:' + due.id, '送给 ' + esc(view.partner), 'primary')}${btn('later:' + due.id, '稍后')}${btn('skip:' + due.id, '这次不用')}</div></div>`
          : ''
    return (
      suggestion +
      `<h2>${m ? '编辑这件事' : '有什么想记住的事？'}</h2>
 <textarea maxlength="200" aria-label="提醒内容" id="memory" placeholder="例如：小雨下周三面试，前一天晚上 8 点提醒我">${esc(m?.text || '')}</textarea>
 <div class="row">${btn('parse', icon('clock') + '本机提取时间')}${ai ? btn('model', icon('spark') + '模型提取') : ''}<small>${ai ? '可选外部模型' : '本机规则 · 无需密钥'}</small></div>
 <div class="quick-times" role="group" aria-label="快捷选择时间">${quickTimes.map((label, i) => btn('quick:' + i, label, 'time-chip')).join('')}</div>
 <label>确认提醒时间 <input style="width:226px" id="due" type="datetime-local" value="${m ? localDate(new Date(m.due)) : ''}"></label>
 <div class="actions">${btn('save', m ? '保存修改' : '确认记下', 'primary')}${btn('log', '查看手记')}</div>
 <small>${local.room && !connected ? '离线可用 · 保存在本机，不会自动发送。' : view ? '仅本机保存，不发送提醒原文。' : '未配对时只记给自己，配对后单独管理。'} 到点只给本人建议。</small>`
    )
  }
  function diary() {
    const list = records()
    const events = local.events.filter(
      (e) =>
        e.room === (local.room || '') &&
        new Date(e.at).toDateString() === new Date().toDateString(),
    )
    const sent = events.filter((e) => e.text.startsWith('送出')).length,
      got = events.filter((e) => e.text.startsWith('收到')).length
    return (
      `<h2>今天的生活小结</h2><div class="status">${sent || got ? '今天' + (sent ? '送出 ' + sent + ' 份心意' : '') + (got ? (sent ? '，' : '') + '收到 ' + got + ' 份暖意' : '') + '。' : '今天的小窝很安静。'}还有 ${list.filter((m) => !m.done && m.due > Date.now()).length} 件事等你记挂。</div>
 <div class="row"><b class="grow">我的备忘</b>${btn('care', '＋ 记一件事')}</div>` +
      list
        .map(
          (m) =>
            `<div class="row"><div class="grow">${esc(m.text)}<p>${date(m.due)} · ${m.done ? '已结束' : m.due > Date.now() ? '待提醒' : '已到期'}</p></div>${m.done ? '' : btn('skip:' + m.id, icon('check'))}${btn('edit:' + m.id, icon('edit'))}${btn('delete:' + m.id, icon('trash'))}</div>`,
        )
        .join('') +
      (events.length ? '<h2>今天的片段</h2>' : '') +
      events.map((e) => '<p>' + date(e.at) + '　' + esc(e.text) + '</p>').join('') +
      '<small>仅汇总本机实际记录的互动，不读取其他应用。</small>'
    )
  }

  return [welcome, care, diary, pairing][tab]()
}
