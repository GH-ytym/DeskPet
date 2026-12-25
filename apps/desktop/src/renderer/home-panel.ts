import type { LocalState, View } from '../../../../packages/protocol/messages'
import { side } from '../../../../packages/world/simulation'
import { icon, pet, potato } from './art'
import { meadow } from './meadow'
import { landscapePhase } from './diary-summary'
import { esc, btn, date, mood } from './panel-elements'

function hero(title: string, subtitle: string) {
  const phase = landscapePhase()
  const chapter = { day: '晴日山谷', dusk: '晚霞溪畔', night: '月光小径' }[phase]
  return `<div class="hero" data-phase="${phase}">${meadow(phase)}
 <div class="animal">${pet}</div>
 <div class="overline">${icon(phase === 'night' ? 'moon' : 'sun')}线团的日常 · ${chapter}</div>
 <h1 title="${title}">${title}</h1><small>${subtitle}</small></div>`
}

function tile(id: string, art: string, title: string, hint: string, color: string) {
  return btn(
    id,
    `<span class="sticker" aria-hidden="true">${art}</span><span>${title}<small>${hint}</small></span>`,
    'tile ' + color,
  )
}

export function homePanel(local: LocalState, view: View | null) {
  const focus = local.focus
    ? btn(
        'end-focus',
        icon('sun') +
          (local.focusUntil ? '专注到 ' + date(local.focusUntil).slice(-5) : '结束专注'),
        'time-chip',
      )
    : btn('timed', icon('moon') + '专注 25 分钟', 'time-chip')
  const offline = !view && local.room
  const banner = view
    ? hero('和 ' + esc(view.partner) + ' 的小窝', esc(mood[view.mood] || '未共享状态'))
    : offline
      ? hero('线团正在找路。', '连接恢复后自动同步。')
      : hero('今天，分你一半。', '一只小兽，住在两个人的桌角。')
  const split = tile(
    view ? 'send' : 'preview',
    potato(),
    view ? '分你一半' : '试分红薯',
    view ? '送出大的那半' : '本机试吃',
    'apricot',
  )
  const wish = tile(
    view ? 'wish' : 'preview-moment',
    icon('heart'),
    view ? '刚好想你' : '预览碰爪',
    view ? '双向点亮星轨' : '本机看星轨',
    'rose',
  )
  const busy = view && (view.world.ball.at || view.world.trip)
  const here = view && side(view.world.pet) === view.side
  const play = busy
    ? tile('fold', icon('down'), '看看线团', '正在路上', 'mint')
    : here
      ? tile(
          'pass',
          '<i class="yarn"></i>',
          '跨屏传球',
          view?.side ? '向左传球 ←' : '向右传球 →',
          'mint',
        )
      : tile('fold', icon('down'), '回到桌角', '在另一边玩', 'mint')
  const options = view
    ? split + (view.wishEnabled ? wish : '') + play
    : offline
      ? tile('care', icon('edit'), '记一件事', '本机提醒', 'mint') +
        tile('log', icon('book'), '生活手记', '查看片段', 'apricot')
      : split + wish
  const pair = btn('pair', icon('link') + '邀请或加入' + icon('arrow'), 'primary')
  const context = view
    ? `<span class="home-note">${view.wishEnabled ? '10 分钟内两人都点了心形，星星才会碰爪。' : '轻点毛线球，线团就会追过去。'}</span>`
    : offline
      ? '<span class="home-note">离线期间不会发出心意。</span>'
      : pair
  const extra =
    view && here && !busy && view.world.returnAt
      ? btn('home', icon('home') + '送线团回窝', 'text-button')
      : ''
  return (
    banner +
    `<div class="home-caption">${view ? '想和对方做点什么？' : offline ? '先记在这里' : '先和线团打个招呼'}${extra || focus}</div>
 <div class="tiles">${options}</div>
 <div class="home-footer">${context}${view ? (extra ? focus : btn('fold', '回到桌角' + icon('down'), 'text-button')) : offline ? btn('quit', '退出桌宠', 'text-button') : '<small>摸摸脑袋，按住就能挪窝。</small>'}</div>`
  )
}
