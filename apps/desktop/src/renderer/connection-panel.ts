import type { LocalState, View } from '../../../../packages/protocol/messages'
import { esc, btn, mood } from './panel-elements'
import { icon } from './art'

export type Pairing = {
  local: LocalState
  view: View | null
  connected: boolean
  profile: string
  endpoint: string
  failure: string
  request: string
  guest: string
  code: string
  notice: string
  checkWords: string
  confirmLeave: boolean
  escSide: () => string
}

export function connectionPanel(s: Pairing) {
  const { view, local, request, notice, guest, checkWords, code, confirmLeave } = s
  const quit = btn('quit', '退出桌宠', 'text-button')
  if (!s.connected)
    return `<h2>正在连接小窝…</h2>
 <div class="status">${esc(s.failure || '请确认两端使用同一个服务地址，稍后会自动重试。')}<p>${esc(s.endpoint)}</p></div>
 <div class="actions">${btn('care', '本机记事', 'primary') + btn('log', '生活手记') + quit}</div>`
  if (view)
    return `<div class="link-banner"><strong>${esc(local.name)} 与 ${esc(view.partner)}</strong>
 <small>本机在${s.escSide()} · 向${view.side === 0 ? '右' : '左'}抛球就能跨屏</small></div>
 <div class="row"><span class="grow">对方的环境状态</span><strong>${esc(mood[view.mood] || '未共享状态')}</strong></div>
 <label class="switch"><input id="presence" type="checkbox" ${local.share ? 'checked' : ''}>共享我的粗略状态</label>
 <p>只共享白天、夜间或暂离（离开 5 分钟）。不分享软件、屏幕、已读或专注状态。</p>
 <div class="row"><small id="latency" class="grow"></small>${btn('reset-ping', '重新计时', 'time-chip')}</div>
 <div class="actions"><small class="grow">档案 · ${esc(s.profile)}</small>${btn('leave', confirmLeave ? '确认解除并清除本机共享记录' : '解除配对', 'warn') + quit}</div>`
  let card = ''
  if (request || notice) {
    const same = request ? guest === local.name : notice === '等 ' + local.name + ' 确认配对'
    card = `<div class="ticket"><strong>${request ? esc(guest) + ' 申请加入你的小窝' : esc(notice)}</strong>
   ${checkWords ? `<div class="check-words">${esc(checkWords)}</div><small>${same ? '昵称相同，请特别留意。' : ''}通过其他渠道核对双方校验词，完全一致再确认。</small>` : '<p>旧版服务无校验词，请先通过其他渠道确认对方身份。</p>'}
   ${same && request ? `<label class="verify"><input type="checkbox" id="verified">已与同名伙伴核对${checkWords ? '校验词' : '身份'}</label>` : ''}
   <div class="actions">${request ? btn('approve', '确认配对', 'primary') : ''}${btn('cancel', request ? '拒绝' : '取消申请')}</div></div>`
  } else if (code) {
    card = `<div class="ticket"><small>一次性邀请码 · <span id="expires">5 分钟有效</span></small>
   <div class="code" aria-label="${esc(code)}">${Array.from(code, (d) => '<span>' + esc(d) + '</span>').join('')}</div>
   <div class="actions">${btn('copy', icon('copy') + '复制邀请码', 'primary') + btn('cancel', '取消')}</div></div>`
  } else {
    card = `<div class="connect-start"><div><strong>邀请伙伴</strong><small>只发给信任的人 · 5 分钟有效</small></div>${btn('invite', '生成邀请码', 'primary')}</div>
    <div class="join-line"><input id="join" inputmode="numeric" maxlength="24" autocomplete="off" aria-label="8 位配对码" placeholder="粘贴或输入 8 位码">${btn('join', '申请加入 ' + icon('arrow'))}</div>`
  }
  return `<div class="diary-head"><h2>连接另一个桌角</h2><small>档案 · ${esc(s.profile)}</small></div>
 <div class="name-line"><label for="name">我的昵称</label><input id="name" maxlength="14" value="${esc(local.name)}" ${code || notice || request ? 'readonly' : ''}>${code || notice || request ? '' : btn('name', '保存昵称', 'text-button')}</div>
 ${card}
 <div class="line-footer"><small>核对昵称与校验词后再配对。</small>${quit}</div>`
}
