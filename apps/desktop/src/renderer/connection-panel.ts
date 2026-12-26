import type { LocalState, View } from '../../../../packages/protocol/messages'
import { profileGuide } from '../profile-guide'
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

function startPairing({ joinFirst, hint }: ReturnType<typeof profileGuide>) {
  const invite = `<div class="connect-start">
    <div>${joinFirst ? '也可以邀请伙伴' : esc(hint)}<small>5 分钟有效，只发给信任的人。</small></div>
    ${btn('invite', '生成邀请码', joinFirst ? 'secondary' : 'primary')}
  </div>`
  const join = `<div class="join-line">
    <input id="join" inputmode="numeric" maxlength="24" autocomplete="off" aria-label="8 位配对码" placeholder="${joinFirst ? '8 位邀请码' : '粘贴 8 位邀请码'}">
    ${btn('join', '申请加入', joinFirst ? 'primary' : 'secondary')}
  </div>`
  return joinFirst
    ? `<div class="pair-choice"><label for="join">${esc(hint)}</label>${join}</div>${invite}`
    : `<div class="pair-choice">${invite}</div>${join}`
}

export function connectionPanel(s: Pairing) {
  const { view, local, request, notice, guest, checkWords, code, confirmLeave } = s
  const quit = btn('quit', '退出桌宠', 'text-button')
  if (!s.connected)
    return `<h2>正在连接小窝…</h2>
 <div class="status">${esc(s.failure || '请确认两端使用同一个服务地址，稍后会自动重试。')}<p>${esc(s.endpoint)}</p></div>
 <div class="actions">${btn('care', '本机记事', 'primary') + btn('log', '生活手记') + quit}</div>`
  const guide = profileGuide(s.profile, s.endpoint)
  const label = `<small>${esc(guide.label)}</small>`
  if (view)
    return `<div class="diary-head"><h2>${esc(local.name)} 与 ${esc(view.partner)}</h2>${label}</div>
 <p class="link-route">本机在${s.escSide()}，向${view.side === 0 ? '右' : '左'}抛球就能传给伙伴。</p>
 <div class="row"><span class="grow">伙伴的状态</span><strong>${esc(mood[view.mood] || '未共享状态')}</strong></div>
 <label class="switch"><input id="presence" type="checkbox" aria-describedby="presence-hint" ${local.share ? 'checked' : ''}>共享我的粗略状态</label>
 <small id="presence-hint">只共享白天、夜间或暂离（离开 5 分钟）。不分享软件、屏幕、已读或专注状态。</small>
 <div class="row"><small id="latency" class="grow"></small>${btn('reset-ping', '重新计时', 'time-chip')}</div>
 <div class="line-footer link-actions">${btn('leave', confirmLeave ? '确认解除并清除本机共享记录' : '解除配对', 'warn') + quit}</div>`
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
    card = startPairing(guide)
  }
  return `<div class="diary-head"><h2>和伙伴配对</h2>${label}</div>
 <div class="name-line"><label for="name">我的昵称</label><input id="name" maxlength="14" value="${esc(local.name)}" ${code || notice || request ? 'readonly' : ''}>${code || notice || request ? '' : btn('name', '保存昵称', 'text-button')}</div>
 ${card}
 <div class="line-footer"><small>${request || notice ? '' : '先核对昵称和校验词，再确认配对。'}</small>${quit}</div>`
}
