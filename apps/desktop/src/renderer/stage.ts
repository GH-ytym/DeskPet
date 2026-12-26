import {
  fresh,
  sample,
  clamp,
  petAt,
  side,
  advance,
  perform,
} from '../../../../packages/world/simulation'
import type { Action, View } from '../../../../packages/protocol/messages'
import { companion } from './companion'
import { PetPlay, neutral } from './play-motion'
import { butterflyGame } from './butterfly'
import { pet } from './art'
import { placeX, tapPass } from './stage-motion'
import {
  pointerSample,
  validSample,
  releaseVelocity,
  stageHeight,
  toScreen,
  toWorld,
  type PointerSample,
} from './stage-input'
import { pos, present } from './delivery-scene'
export { practice, receive, clearGift } from './delivery-scene'

const el = (id: string) => document.getElementById(id)!
const stage = el('stage'),
  actor = el('pet'),
  ball = el('ball'),
  bed = el('nest'),
  reveal = el('reveal')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// A failed CSS background has no error callback. Probe the same cached sheet
// without waiting for it to start the world, and keep the exact 3x3 layout so
// that both pieces, the moving lid and all existing hit regions still match.
const props = new Image()
props.src = 'atlas/props.png'
props.decode().catch(() => {
  const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"
      stroke="#8b422b" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
    <ellipse fill="#cb6f36" cx="40" cy="43" rx="36" ry="20"/>
    <ellipse fill="#ffda96" cx="40" cy="37" rx="36" ry="16"/>
    <ellipse fill="#f3a960" cx="40" cy="38" rx="28" ry="10"/>
    <path d="M15 48l-3 5m14-2-4 6m16-4-4 7m16-8-4 7m16-10-4 7" stroke="#f6a65d"/>
    <g transform="translate(80)">
      <circle cx="40" cy="40" r="29" fill="#f16839"/>
      <path d="M15 26q38 25 42-9M12 41q29 21 56-3M17 55q24 15 46 1M22 18q26 16 12 49" fill="none" stroke="#bf422a" stroke-width="4"/>
      <path d="M13 34Q51 62 61 21" fill="none" stroke="#ffdb91" stroke-width="6"/>
    </g>
    <g transform="translate(160)">
      <path fill="#e8923b" d="M8 35v22q31 16 64-2V30Z"/>
      <path fill="#ffd078" d="M7 43q25 14 66-4V25Q46 11 7 27Z"/>
      <path fill="#e85839" d="M35 22v41h9V22C59-1 78 23 41 27C11-7 7 31 35 22Z"/>
      <path d="M7 27q29 12 66-2" fill="none"/>
    </g>
    <defs><g id="food">
      <path fill="#ab4837" d="M16 58Q13 37 44 19Q67 7 66 35C64 54 38 65 22 66Q17 66 16 58Z"/>
      <path fill="#ffbc34" d="M18 52Q13 45 24 35Q23 29 34 28Q35 20 43 20Q53 10 61 17Q71 24 59 31Q61 39 50 40Q46 48 36 46Q28 58 18 52Z"/>
      <path d="M22 44l5-5m5-6 5-2m8-5 5-4m-8 16 4-2" stroke="#fff2aa" stroke-width="3"/>
    </g></defs>
    <use href="#food" x="160" y="80"/><use href="#food" x="80" y="80"/><use href="#food" y="80"/>
  </svg>`
  const root = document.documentElement
  root.style.setProperty(
    '--vector-props',
    'url("data:image/svg+xml,' + encodeURIComponent(sheet) + '")',
  )
  root.dataset.props = 'fallback'
})
actor.innerHTML = pet
actor.dataset.render = 'atlas'
let pose: Awaited<ReturnType<typeof companion>> | undefined
companion(actor)
  .then((render) => (pose = render))
  .catch((error) => console.warn('Using illustrated fallback', error))
actor.title = '摸头 · 戳肚子 · 连点三下转圈 · 右键扑蝶 · 拖动挪窝'
const play = new PetPlay()
const game = butterflyGame(stage)
const standalone = fresh()
let lastTouch = performance.now(),
  lastHit = ''
let drag:
  | {
      node: HTMLElement
      pointer: number
      room?: string
      x: number
      y: number
      origin: number
      start: number
      startY: number
      touchY: number
      width: number
      moved: boolean
      moves: PointerSample[]
    }
  | undefined
const width = () => stage.offsetWidth

export function stopButterflies() {
  game.stop()
}

export function stageControls(
  current: () => {
    view: View | null
    now: number
    focus: boolean
    paired: boolean
    connected: boolean
    visible: boolean
    waiting: boolean
    occupied?: boolean
  },
  act: (a: Action) => void,
  notify: (s: string) => void,
  fold?: () => void,
) {
  function startButterflies() {
    const { view, visible, focus, paired, connected, waiting, occupied, now } = current()
    const w = view?.world ?? standalone
    if (
      !visible ||
      focus ||
      drag ||
      occupied ||
      waiting ||
      !reveal.hidden ||
      !el('cargo').hidden ||
      (paired && (!connected || !view)) ||
      w.trip ||
      w.ball.at ||
      actor.hidden
    )
      return false
    const s = view?.side ?? 0
    const px = petAt(w, now)
    if (side(px) !== s) return false
    lastTouch = performance.now()
    play.reset(lastTouch)
    game.start(view?.room, width(), toScreen(width(), s, px, 0).x)
    return true
  }
  actor.oncontextmenu = (e) => {
    e.preventDefault()
    if (game.active) {
      game.stop()
      return
    }
    if (current().focus) return
    if (startButterflies()) fold?.()
    else notify('等线团忙完再扑蝶吧')
  }
  actor.onpointermove = (e) => {
    if (drag || game.active || e.buttons || e.pointerType === 'touch' || actor.hidden) return
    const { focus, visible, occupied, view } = current()
    if (focus || !visible || occupied || view?.world.trip || view?.world.ball.at) return
    const box = actor.getBoundingClientRect()
    lastTouch = performance.now()
    play.hover((e.clientX - box.x) / box.width, (e.clientY - box.y) / box.height, lastTouch)
  }
  function pick(e: PointerEvent, node: HTMLElement) {
    if (e.button !== 0 || drag) return
    if (game.dragging || (node === actor && game.jumping)) return
    game.stop()
    const samplePoint = pointerSample(e)
    if (!validSample(samplePoint) || width() <= 0) return
    const { view, visible, paired, now } = current()
    if (!visible || (paired && !view)) return
    lastTouch = performance.now()
    const world = view?.world ?? standalone
    if (node === ball && world.ball.at) {
      if (view) act({ kind: 'stop' })
      else if (sample(world.ball, now).rolling) perform(standalone, 0, { kind: 'stop' }, now, '')
      return
    }
    if (world.trip || world.ball.at) return
    const c = node.getBoundingClientRect()
    const x = c.x + c.width / 2
    drag = {
      node,
      pointer: e.pointerId,
      room: view?.room,
      x,
      y: node === ball ? 0 : 5,
      origin: x,
      start: e.clientX,
      startY: e.clientY,
      touchY: (e.clientY - c.top) / c.height,
      width: width(),
      moved: false,
      moves: [samplePoint],
    }
    node.setPointerCapture(e.pointerId)
  }
  actor.onpointerdown = (e) => pick(e, actor)
  ball.onpointerdown = (e) => pick(e, ball)
  function track(d: NonNullable<typeof drag>, point: PointerSample) {
    const x = d.origin + point.x - d.start
    const bank = current().view?.side ?? 0
    const pad = Math.max(12, d.width * 0.04)
    d.x =
      d.node === actor
        ? toScreen(d.width, bank, placeX(d.width, bank, x), 0).x
        : clamp(x, pad, d.width - pad)
    const maxY = d.node === actor ? 89 : Math.min(89, 0.55 * stageHeight(d.width))
    d.y = clamp(d.startY - point.y + (d.node === actor ? 5 : 0), 0, maxY)
    d.moved ||= Math.hypot(point.x - d.start, point.y - d.startY) >= 7
  }
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return
    const point = pointerSample(e)
    if (!validSample(point) || width() !== drag.width) return cancel()
    track(drag, point)
    const last = drag.moves.at(-1)!
    if (point.at < last.at) return cancel()
    if (point.at === last.at) drag.moves.pop()
    drag.moves.push(point)
    if (drag.moves.length > 96) drag.moves.shift()
  })
  function cancel() {
    const d = drag
    drag = undefined
    if (d?.node.hasPointerCapture(d.pointer)) d.node.releasePointerCapture(d.pointer)
  }
  window.addEventListener('pointerup', (e) => {
    const d = drag
    if (!d || e.pointerId !== d.pointer) return
    cancel()
    const up = pointerSample(e)
    if (!validSample(up) || up.at < d.moves.at(-1)!.at || width() !== d.width) return
    const { view, visible, now, paired } = current()
    if (
      !visible ||
      (paired && !view) ||
      d.room !== view?.room ||
      view?.world.trip ||
      view?.world.ball.at
    )
      return
    const bank = view?.side ?? 0
    track(d, up)
    const tap = !d.moved
    const { x, y } = toWorld(d.width, bank, tap ? d.origin : d.x, d.y)
    if (d.node === actor) {
      if (tap) {
        if (!current().focus) {
          play.tap(d.touchY, performance.now())
        }
        return
      }
      play.release(d.y, performance.now())
      if (view) act({ kind: 'place', x })
      else standalone.pet = x
    } else {
      const velocity = tap ? { vx: 0, vy: 0 } : releaseVelocity(d.width, d.moves, up)
      if (!velocity) return
      const { vx, vy } = velocity
      if (!view) {
        // Keep a practice toss on this desk: no second animal or hidden handoff.
        const target = tap ? (x > -0.5 ? -0.76 : -0.18) : clamp(x + vx * 0.7, -0.91, -0.09)
        perform(
          standalone,
          0,
          { kind: 'throw', x, y: 0, vx: (target - x) / 0.74, vy: 1.2 },
          now,
          '',
        )
        return
      }
      act(tap ? tapPass(bank, x) : { kind: 'throw', x, y, vx, vy })
    }
  })
  window.addEventListener('blur', cancel)
  for (const type of ['pointercancel', 'lostpointercapture'] as const)
    window.addEventListener(type, (e) => {
      if (drag?.pointer === e.pointerId) cancel()
    })
  const trickLockedOnBall = { ...neutral }
  let prevX = 0,
    last = performance.now()
  function frame() {
    const now = performance.now()
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const { view, now: t, focus, paired, connected, visible, waiting, occupied } = current(),
      w = view?.world ?? standalone,
      s = view?.side ?? 0,
      sign = s === 0 ? -1 : 1
    const disabled = paired && !connected
    const low = reduced.matches
    const span = width()
    if (!view) advance(standalone, t)
    if (
      drag &&
      (!visible ||
        disabled ||
        view?.room !== drag.room ||
        w.trip ||
        w.ball.at ||
        span !== drag.width)
    )
      cancel()
    const px = petAt(w, t),
      x = drag?.node === actor ? drag.x : toScreen(span, s, px, 0).x
    const moving = w.trip && t >= w.trip.start
    actor.hidden = disabled || !!(w.trip && focus) || side(px) !== s
    bed.style.left = s === 0 ? '61%' : '39%'
    const p = sample(w.ball, t)
    const screenBall = toScreen(span, s, p.x, p.y)
    const ballX = drag?.node === ball ? drag.x : screenBall.x
    ball.classList.toggle('drag', drag?.node === ball)
    ball.title = paired ? '轻点传球 · 快速甩出 · 滚动时点停' : '轻点试球 · 配对后可以跨屏传球'
    ball.style.setProperty('--roll', low ? '0rad' : (ballX - (1 - s) * span) / 19 + 'rad')
    ball.hidden = disabled || w.trip?.kind === 'carry' || side(p.x) !== s || !!(focus && w.trip)
    pos(ball, ballX, drag?.node === ball ? drag.y : screenBall.y)
    const idle = now - lastTouch
    const cue = present({
      world: w,
      time: t,
      clock: now,
      side: s,
      width: span,
      petX: x,
      ballX: ball.hidden ? -200 : ballX,
      petHere: !actor.hidden,
      paired,
      visible: visible && !disabled,
      quiet: focus,
      waiting,
      blocking: !!(drag || w.trip || w.ball.at),
      reduced: low,
      idle,
    })
    const blocked =
      !visible ||
      actor.hidden ||
      focus ||
      !!w.trip ||
      !!w.ball.at ||
      !!drag?.moved ||
      !!cue.bow ||
      !!cue.sweep ||
      !!cue.glance ||
      !el('cargo').hidden
    if (blocked || game.active) play.reset(now)
    if (game.active && (blocked || occupied || waiting || !el('panel').hidden || !reveal.hidden))
      game.stop()
    const chase = game.frame(now, view?.room, span, x, low)
    const trick = chase?.pose ?? (blocked ? neutral : play.frame(now, Math.sign(ballX - x), low))
    if (!focus && drag?.node === ball && !actor.hidden && !low) {
      trickLockedOnBall.gaze = clamp((ballX - x) / 115, -1, 1)
      trickLockedOnBall.pitch = clamp((drag.y - 55) / 70, -1, 1)
    }
    if (actor.dataset.play !== trick.kind) actor.dataset.play = trick.kind
    const sleeping = focus || trick.kind === 'nap'
    actor.className =
      drag?.node === actor && drag.moved
        ? 'drag'
        : moving
          ? 'run'
          : w.trip?.kind === 'carry'
            ? 'weigh'
            : trick.kind === 'wave' || trick.kind === 'bloom'
              ? 'happy'
              : cue.bow > 0 || cue.sweep || cue.glance
                ? 'present'
                : sleeping
                  ? 'sleep'
                  : ''
    const j = w.trip
    const dir = j ? (w.pet > j.from ? 1 : -1) : -sign
    const speed = j ? clamp(Math.min(t - j.start, j.end - t) / ((j.end - j.start) * 0.16), 0, 1) : 0
    const held = drag?.node === actor && drag.moved ? drag : null
    pos(actor, chase?.x ?? x, held ? held.y : trick.lift)
    actor.style.setProperty('--face', String(dir))
    if (visible && !actor.hidden)
      pose?.(
        dir,
        j ? Math.abs(px - j.from) * span : 0,
        speed,
        j?.kind === 'carry',
        held ? clamp((x - prevX) / Math.max(1, dt * 600), -1, 1) : 0,
        cue,
        drag?.node === ball && !focus && !low ? trickLockedOnBall : trick,
      )
    prevX = x
    publishHits()
    requestAnimationFrame(frame)
  }
  function publishHits() {
    const rects = [
      el('panel'),
      el('toolbar'),
      el('toast'),
      actor,
      ball,
      reveal,
      game.target,
      game.bar,
    ]
      .filter(
        (n) =>
          !n.hidden &&
          !(n === actor && game.jumping) &&
          !(n === game.target && game.target.disabled),
      )
      .map((n) => {
        const r = n.getBoundingClientRect(),
          pad = n === actor ? -10 : 2
        return [r.left - pad, r.top - pad, r.right + pad, r.bottom + pad].map(Math.round)
      })
    const locked = !!drag || game.dragging
    const key = JSON.stringify(rects) + locked
    if (key !== lastHit) {
      window.desk.hit(rects, locked)
      lastHit = key
    }
  }
  // Chromium pointer capture alone doesn't stop the native 24 ms pass-through
  // poll. Publish after each target's pointerdown, before waiting for any draw.
  stage.addEventListener('pointerdown', () => {
    if (drag || game.dragging) publishHits()
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'])
    window.addEventListener(event, publishHits)
  frame()
  return startButterflies
}
