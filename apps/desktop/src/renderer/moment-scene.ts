// A matching event owns one short, local overlay. It never claims an input zone.
const duration = 5500
let scene: HTMLElement | undefined
let expiry: number | undefined

const pigments = `<defs>
  <linearGradient id="wr-honey" x2="25%" y2="100%">
    <stop stop-color="#fff9a6"/><stop offset=".52" stop-color="#ffdc60"/><stop offset="1" stop-color="#ff9d35"/>
  </linearGradient>
  <linearGradient id="wr-apricot" x2="25%" y2="100%">
    <stop stop-color="#ffe9a2"/><stop offset=".56" stop-color="#ffa878"/><stop offset="1" stop-color="#ff796a"/>
  </linearGradient>
  <linearGradient id="wr-mitten" x2="30%" y2="100%">
    <stop stop-color="#fffff6"/><stop offset=".7" stop-color="#fff2d8"/><stop offset="1" stop-color="#f4b981"/>
  </linearGradient>
  <path id="wr-spark" d="M0-8Q1-1 6 0Q1 1 0 8Q-1 1-6 0Q-1-1 0-8Z"/>
  <path id="wr-arc" pathLength="1" d="M0 100C-15 91-53 75-61 52C-72 18-31-4 0 26"/>
</defs>`

function half(right: boolean, local: boolean) {
  const paint = right ? 'wr-apricot' : 'wr-honey'
  const accent = right ? '#fa7963' : '#ffae32'
  return `<g transform="translate(112 0) scale(${right ? -1 : 1} 1)" stroke-linejoin="round" stroke-linecap="round">
    <g class="wr-ink" stroke="${accent}" fill="none">
      <use href="#wr-arc" stroke-width="7" opacity=".4"/>
      <use href="#wr-arc" stroke-width="3.8"/>
      <use href="#wr-arc" stroke-width="1.5" stroke="#fffbdc"/>
    </g>
    <g class="wr-trail" fill="none" stroke="${accent}">
      <path d="M-110 64Q-79 17-34 43" stroke-width="2.1" stroke-dasharray="2 5"/>
      <path d="M-104 70Q-88 47-69 45" stroke="#fff0b1" stroke-width="2.2"/>
    </g>
    <g transform="translate(-30 43)">
      <g class="wr-star">
        <path d="M-4-19Q0-26 4-19L9-11L19-9Q27-8 21-1L14 6L16 16Q17 24 9 20L0 15L-9 20Q-17 24-15 16L-14 6L-22-2Q-27-9-18-10L-9-11Z"
          fill="url(#${paint})" stroke="#a95c2c" stroke-width="1.6"/>
        <path d="M-19-6L-7-8L-2-17" stroke="#fffbd0" stroke-width="2.6" fill="none"/>
        <path d="M-12 16L-11 9M17-5L18-5" stroke="#fff2b4" stroke-width="2.4"/>
        <g fill="#63381f">
          <ellipse cx="-6.3" cy="0" rx="1.9" ry="2.6"/><ellipse cx="6.3" cy=".5" rx="2" ry="2.6"/>
          <path d="M-2 3Q0 6 2 3" fill="none" stroke="#754021" stroke-width="1.6"/>
        </g>
        <g fill="#fff"><circle cx="-6.8" cy="-.9" r=".75"/><circle cx="5.8" cy="-.5" r=".75"/></g>
        <g fill="#f27157" opacity=".76">
          <ellipse cx="-10" cy="4" rx="3" ry="1.8"/><ellipse cx="10" cy="4.6" rx="3" ry="1.7"/>
        </g>
        ${
          local
            ? `<g transform="translate(-12 -11) rotate(-22)" stroke="#b44232" stroke-width="1.1">
          <path d="M0 0Q-10-9-8-1Q-9 6 0 1Q9 6 8-1Q10-9 0 0Z" fill="#fb6451"/>
          <circle r="2.5" fill="#ffe18b"/>
        </g>`
            : ''
        }
      </g>
    </g>
    <g transform="translate(-15 70) rotate(27)">
      <g class="wr-paw">
        <path d="M-13 8Q-17 4-14-3C-21-12-12-17-9-12C-9-20-1-21 0-14C3-21 11-17 9-10C16-15 19-6 14-2Q18 8 9 13Q0 19-9 13Z"
          fill="url(#wr-mitten)" stroke="#b57449" stroke-width="1.4"/>
        <g fill="#fc9588" stroke="#df7167" stroke-width=".85">
          <ellipse cx="-11.4" cy="-7.5" rx="2.6" ry="3.1"/>
          <ellipse cx="-4.2" cy="-11.6" rx="2.6" ry="3.3"/>
          <ellipse cx="4.1" cy="-10.1" rx="2.7" ry="3.2"/>
          <ellipse cx="11" cy="-5.4" rx="2.4" ry="3.1"/>
          <path d="M0 7C-10 10-10 2-6 0C-3-2-3-5 1-4Q4-4 6 0C11 4 9 11 0 7Z"/>
        </g>
        <path d="M-4 3L-2 1" stroke="#ffd2c0" stroke-width="1.7"/>
      </g>
    </g>
    <g class="wr-dust" fill="${accent}" stroke="#fff8c0" stroke-width="1">
      <use href="#wr-spark" x="-76" y="30"/><use href="#wr-spark" transform="translate(-67 77) scale(.78)"/>
      <circle cx="-88" cy="54" r="2.6"/><circle cx="-48" cy="89" r="2.2"/>
    </g>
  </g>`
}

export function clearMoment() {
  window.clearTimeout(expiry)
  expiry = undefined
  scene?.remove()
  scene = undefined
}

export function playMoment(
  side: 0 | 1,
  elapsedMs = 0,
  mode: 'live' | 'preview' | 'replay' = 'live',
) {
  const stage = document.getElementById('stage')
  if (!stage || !Number.isFinite(elapsedMs) || elapsedMs >= duration) return
  clearMoment()
  const elapsed = Math.max(0, elapsedMs)
  const width = stage.clientWidth
  const pet = stage.querySelector<HTMLElement>('#pet')
  const bounds = pet?.getBoundingClientRect()
  // Pick the larger free pocket; the animal can still walk in front later.
  let start = 0,
    end = width
  if (bounds?.width) {
    const x = bounds.left + bounds.width / 2 - stage.getBoundingClientRect().left
    if (x >= width / 2) end = Math.max(0, x - 69)
    else start = Math.min(width, x + 69)
  }
  const size = Math.min(width, 224, Math.max(144, end - start - 6))
  const center = Math.max(size / 2, Math.min(width - size / 2, (start + end) / 2))
  scene = document.createElement('div')
  scene.className = 'moment-scene'
  scene.dataset.mode = mode
  scene.dataset.bank = side === 0 ? 'honey' : 'apricot'
  scene.style.left = center + 'px'
  scene.style.width = size + 'px'
  scene.style.setProperty('--wr-duration', duration + 'ms')
  scene.style.setProperty('--wr-delay', -elapsed + 'ms')
  scene.innerHTML = `<svg viewBox="0 0 224 110" aria-hidden="true">
    ${pigments}${half(false, side === 0)}${half(true, side === 1)}
    <path class="wr-pulse" d="M112 47C96 38 108 31 112 37C117 30 128 38 112 47Z" fill="#fc6653" stroke="#fff2d4" stroke-width="1.4"/>
  </svg><span class="wr-caption">${mode === 'preview' ? '本机预览 · 双星碰爪' : mode === 'replay' ? '星轨回放 · 刚好想你' : '好巧，<wbr>我们都想到了对方'}</span>`
  stage.insertBefore(scene, pet)
  expiry = window.setTimeout(clearMoment, duration - elapsed)
}
