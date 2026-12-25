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
actor.innerHTML = pet
actor.dataset.render = 'atlas'
let pose: Awaited<ReturnType<typeof companion>> | undefined
companion(actor)
  .then((render) => (pose = render))
  .catch((error) => console.warn('Using illustrated fallback', error))
actor.title = '摸摸我 · 按住拖动'
const standalone = fresh()
let happy = 0,
  lastTouch = performance.now(),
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
      width: number
      moved: boolean
      moves: PointerSample[]
    }
  | undefined
const width = () => stage.offsetWidth

export function stageControls(
  current: () => {
    view: View | null
    now: number
    focus: boolean
    paired: boolean
    connected: boolean
    visible: boolean
    waiting: boolean
  },
  act: (a: Action) => void,
  notify: (s: string) => void,
) {
  function pick(e: PointerEvent, node: HTMLElement) {
    if (e.button !== 0 || drag) return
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
        happy = performance.now() + 1000
        return
      }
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
  let prevX = 0,
    height = 0,
    velocity = 0,
    last = performance.now()
  function frame() {
    const now = performance.now()
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const { view, now: t, focus, paired, connected, visible, waiting } = current(),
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
    const sleeping = focus || (!w.trip && idle > 24000 && (idle - 24000) % 30000 < 11000)
    actor.className =
      drag?.node === actor
        ? 'drag'
        : moving
          ? 'run'
          : w.trip?.kind === 'carry'
            ? 'weigh'
            : !focus && now < happy
              ? 'happy'
              : cue.bow > 0 || cue.sweep || cue.glance
                ? 'present'
                : sleeping
                  ? 'sleep'
                  : ''
    const j = w.trip
    const dir = j ? (w.pet > j.from ? 1 : -1) : -sign
    const speed = j ? clamp(Math.min(t - j.start, j.end - t) / ((j.end - j.start) * 0.16), 0, 1) : 0
    const held = drag?.node === actor
    if (held) {
      height = drag!.y
      velocity = 0
    } else if (low) {
      height = velocity = 0
    } else if (height > 0 || velocity) {
      velocity -= 2200 * dt
      height += velocity * dt
      if (height <= 0) {
        height = 0
        velocity = velocity < -145 ? -velocity * 0.22 : 0
      }
    }
    pos(actor, x, height)
    actor.style.setProperty('--face', String(dir))
    if (visible && !actor.hidden)
      pose?.(
        dir,
        j ? Math.abs(px - j.from) * span : 0,
        speed,
        j?.kind === 'carry',
        held ? clamp((x - prevX) / Math.max(1, dt * 600), -1, 1) : 0,
        cue,
      )
    prevX = x
    const rects = [el('panel'), el('toolbar'), el('toast'), actor, ball, reveal]
      .filter((n) => !n.hidden)
      .map((n) => {
        const r = n.getBoundingClientRect(),
          pad = n === actor ? -10 : 2
        return [r.left - pad, r.top - pad, r.right + pad, r.bottom + pad].map(Math.round)
      })
    const key = JSON.stringify(rects) + !!drag
    if (key !== lastHit) {
      window.desk.hit(rects, !!drag)
      lastHit = key
    }
    requestAnimationFrame(frame)
  }
  frame()
}
