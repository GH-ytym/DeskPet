import type { LocalState, View } from '../../../../packages/protocol/messages'
import { side } from '../../../../packages/world/simulation'
import { icon, pet } from './art'
import { windowsill, growthStage } from './windowsill'
import { landscapePhase, diarySummary } from './diary-summary'
import { esc, btn, date, mood } from './panel-elements'

type Week = ReturnType<typeof diarySummary>['days']
function lampButtons(days: Week) {
  return days
    .map((d, i) => {
      const label = d.key.slice(5).replace('-', '/') + ' 周' + d.label
      const info =
        label + ' · ' + (d.sent + d.received ? `收发 ${d.sent + d.received} 份` : '没有收发')
      return `<button tabindex="${i === days.length - 1 ? 0 : -1}" data-do="lamp:${d.key}" aria-label="回看 ${info}" data-hint="${info}"></button>`
    })
    .join('')
}

function hero(
  title: string | { partner: string },
  subtitle: string,
  lights: boolean[],
  days: Week = [],
) {
  const phase = landscapePhase()
  const chapter = { day: '晴日山谷', dusk: '晚霞溪畔', night: '月光小径' }[phase]
  const heading =
    typeof title === 'string' ? esc(title) : `和<bdi>${esc(title.partner)}</bdi>的小窝`
  const full = typeof title === 'string' ? title : `和${title.partner}的小窝`
  return `<div class="hero" data-phase="${phase}">${windowsill(phase, lights)}
 <div class="animal" role="img" aria-label="${chapter} · 线团" title="${chapter}">${pet}</div>
 <h1 title="${esc(full)}">${heading}</h1><small>${subtitle}</small>
 ${days.length ? `<div class="lamp-row" role="toolbar" aria-label="七日灯 · 左右键选择，回车回看">${lampButtons(days)}</div>` : ''}</div>`
}

function tile(id: string, art: string, title: string, hint: string) {
  return btn(
    id,
    `<span class="sticker" aria-hidden="true">${art}</span><span>${title}<small>${hint}</small></span>`,
    'tile',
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
  const days = local.room ? diarySummary(local, true).days : []
  const lights = days.length
    ? days.map((d) => d.sent + d.received > 0)
    : Array<boolean>(7).fill(false)
  const lit = lights.filter(Boolean).length
  const banner = view
    ? hero({ partner: view.partner }, esc(mood[view.mood] || '未共享状态'), lights, days)
    : offline
      ? hero('线团在找路', '恢复后自动同步', lights)
      : hero('分你一半', '一只貂，两个家', lights)
  const split = tile(
    view ? 'send' : 'preview',
    icon('yam'),
    view ? '分你一半' : '试分红薯',
    view ? '送出大的那半' : '本机试吃',
  )
  const wish = tile(
    view ? 'wish' : 'preview-moment',
    icon('heart'),
    view ? '刚好想你' : '预览碰爪',
    view ? '双向点亮星轨' : '本机看星轨',
  )
  const busy = view && (view.world.ball.at || view.world.trip)
  const here = view && side(view.world.pet) === view.side
  const play = busy
    ? tile('fold', icon('down'), '看看线团', '正在路上')
    : here
      ? tile('pass', icon('yarn'), '跨屏传球', view?.side ? '向左传球 ←' : '向右传球 →')
      : tile('fold', icon('down'), '回到桌角', '在另一边玩')
  const options = view
    ? split + (view.wishEnabled ? wish : '') + play
    : offline
      ? tile('care', icon('edit'), '记一件事', '本机提醒') +
        tile('log', icon('book'), '生活手记', '查看片段')
      : split + wish
  const pair = btn('pair', '邀请或加入' + icon('arrow'), 'primary')

  const growth = ['窗台的新芽', '小苗抽叶了', '长出花苞了', '窗台开花了'][growthStage(lit)]
  const recap = btn(
    'week',
    `<b>${growth}</b><span>近七天 · 点亮 ${lit} 盏灯</span><strong>看手记</strong>` + icon('arrow'),
    'recap',
  )
  const context = offline ? '<span class="home-note">离线期间不会发出心意。</span>' : pair
  const extra =
    view && here && !busy && view.world.returnAt
      ? btn('home', icon('home') + '送线团回窝', 'text-button')
      : ''
  const flutter =
    !local.focus && !offline && (!view || here) && !busy && !extra
      ? btn('flutter', icon('flutter') + '一起扑蝶', 'play-button')
      : ''
  const footer = view
    ? recap
    : `<div class="home-footer">${context}${offline ? btn('quit', '退出桌宠', 'text-button') : '<small>在头顶来回摸摸，连点三下转圈。</small>'}</div>`
  return (
    banner +
    `<div class="home-caption">${extra || flutter || (view ? '一起玩一会儿' : offline ? '先记在这里' : '先和线团打个招呼')}${focus}</div>
 <div class="tiles">${options}</div>` +
    footer
  )
}
