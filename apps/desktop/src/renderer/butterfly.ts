import { clamp } from '../../../../packages/world/simulation'
import { chaseFrame, perch, neutral, type Expression } from './play-motion'

// Only the butterfly and the exit chip can receive input; the flight path
// remains part of the transparent desktop, not a full-screen game overlay.
const wing = `<path d="M25 27C18 6 1 5 3 18Q4 27 14 29C4 38 19 47 25 30Z" fill="currentColor" stroke="#fff7db" stroke-width="2"/>
<path d="M21 25Q9 10 8 17Q8 24 21 25M21 30Q11 34 17 36Z" fill="#fff4a1"/>
<circle cx="6" cy="13" r="1.7" fill="white"/><circle cx="13" cy="26" r="1.1" fill="white"/>`
export const butterfly = `<svg viewBox="0 0 50 50" aria-hidden="true">
<g class="wings">${wing}<g transform="translate(50 0) scale(-1 1)">${wing}</g></g>
<path d="M20 15q5 3 5 8 1-5 5-8" fill="none" stroke="#723c37" stroke-width="1.7" stroke-linecap="round"/>
<path d="M25 22v11" stroke="#783b37" stroke-width="4.5" stroke-linecap="round"/>
<circle cx="25" cy="22" r="3.3" fill="#904432"/></svg>`

export function butterflyGame(stage: HTMLElement) {
  const bar = document.createElement('button')
  bar.id = 'meadow-game'
  bar.title = '结束扑蝶'
  bar.setAttribute('aria-label', '结束扑蝶')
  const target = document.createElement('button')
  target.id = 'butterfly'
  target.innerHTML = butterfly
  const burst = document.createElement('div')
  burst.id = 'pollen'
  burst.setAttribute('aria-hidden', 'true')
  burst.innerHTML = '<i></i>'.repeat(6)
  stage.append(target, burst, bar)
  let started = 0,
    step = 0,
    spot = 0,
    altitude = 0,
    jump: number | null = null,
    finish: number | null = null
  let env: { room?: string; width: number; origin: number } | undefined
  let hand: { pointer: number; x: number; y: number; spot: number; altitude: number } | undefined
  function release() {
    const id = hand?.pointer
    hand = undefined
    target.classList.remove('teasing')
    if (id !== undefined && target.hasPointerCapture(id)) target.releasePointerCapture(id)
  }
  function stop() {
    release()
    env = undefined
    jump = finish = null
    bar.hidden = target.hidden = burst.hidden = true
  }
  stop()
  bar.onclick = stop
  function label() {
    const text = finish !== null ? '三朵花都开啦' : '点一下，或拖动蝴蝶逗它'
    bar.innerHTML = `<span>${text}</span><span class="buds" aria-hidden="true">${[0, 1, 2].map((i) => (i < step ? '<b>✿</b>' : '<i></i>')).join('')}</span><span aria-hidden="true">×</span>`
    bar.setAttribute('aria-label', text + '，已扑到 ' + step + ' 只，点击结束')
  }
  function move(x: number, h: number) {
    if (!env) return
    spot = clamp(x, 32, env.width - 32)
    altitude = clamp(h, 108, 164)
    target.style.left = burst.style.left = spot + 'px'
    target.style.bottom = altitude + 'px'
    burst.style.bottom = altitude + 26 + 'px'
  }
  function land(now: number, previous: number | null) {
    if (!env) return
    started = now
    jump = null
    move(perch(env.width, env.origin, previous), 120 + [16, 0, 26][step])
    target.dataset.color = String(step)
    target.setAttribute('aria-label', '扑第' + (step + 1) + '只蝴蝶')
    target.hidden = false
    burst.hidden = true
    target.disabled = false
    bar.hidden = false
    label()
  }
  function jumpNow() {
    if (!env || jump !== null || finish !== null) return
    target.disabled = true
    jump = performance.now()
  }
  target.onpointerdown = (e) => {
    if (!env || e.button !== 0 || hand || jump !== null || finish !== null) return
    target.setPointerCapture(e.pointerId)
    hand = { pointer: e.pointerId, x: e.clientX, y: e.clientY, spot, altitude }
    started = performance.now()
    target.classList.add('teasing')
  }
  function follow(e: PointerEvent) {
    if (!hand || hand.pointer !== e.pointerId) return
    started = performance.now()
    move(hand.spot + e.clientX - hand.x, hand.altitude + hand.y - e.clientY)
  }
  target.onpointermove = follow
  target.onpointerup = (e) => {
    if (hand?.pointer !== e.pointerId) return
    follow(e)
    release()
    jumpNow()
  }
  target.onclick = (e) => {
    if (!e.detail && !hand) jumpNow()
  }
  target.onlostpointercapture = target.onpointercancel = (e) => {
    if (hand?.pointer === e.pointerId) release()
  }
  window.addEventListener('blur', release)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') stop()
  })
  return {
    bar,
    target,
    stop,
    get active() {
      return !!env
    },
    get dragging() {
      return !!hand
    },
    get jumping() {
      return jump !== null
    },
    start(room: string | undefined, width: number, origin: number) {
      stop()
      env = { room, width, origin }
      step = 0
      land(performance.now(), null)
    },
    frame(
      now: number,
      room: string | undefined,
      width: number,
      origin: number,
      low: boolean,
    ): { pose: Expression; x: number } | undefined {
      if (!env) return
      if (
        room !== env.room ||
        width !== env.width ||
        Math.abs(origin - env.origin) > 1 ||
        now - started > 20000
      ) {
        stop()
        return
      }
      if (finish !== null) {
        if (now - finish >= 2100) {
          stop()
          return
        }
        return { x: origin, pose: { ...neutral, kind: 'bloom', wag: 1 } }
      }
      const f = chaseFrame(jump === null ? -1 : now - jump, origin, spot, low, altitude)
      if (f.caught && !target.hidden) {
        target.hidden = true
        burst.hidden = false
        step++
        label()
      }
      if (f.done) {
        if (step === 3) {
          finish = now
          jump = null
          burst.hidden = true
          label()
        } else land(now, spot)
      }
      return f
    },
  }
}
