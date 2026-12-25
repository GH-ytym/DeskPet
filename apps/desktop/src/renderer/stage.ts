import {
  fresh,
  sample,
  clamp,
  petAt,
  side,
  type World,
  type Gift,
  type Side,
} from '../../../../packages/world/simulation'
import type { Action, View } from '../../../../packages/protocol/messages'
import { pet, potato } from './art'
const el = (id: string) => document.getElementById(id)!
const stage = el('stage'),
  actor = el('pet'),
  ball = el('ball'),
  bed = el('nest'),
  cargo = el('cargo'),
  crumb = el('crumb'),
  reveal = el('reveal')
actor.innerHTML = pet.replaceAll('fur', 'stageFur').replaceAll('tip', 'stageTip')
actor.title = '摸摸我 · 按住拖动'
ball.title = '快速往交界处甩出，滚动时点住'
let standalone = fresh()
let happy = 0,
  lastTouch = Date.now(),
  lastHit = '',
  active: Gift | undefined
let drag:
  | {
      node: HTMLElement
      x: number
      y: number
      start: number
      startY: number
      at: number
      moves: number[][]
    }
  | undefined
const width = () => stage.offsetWidth
const pos = (e: HTMLElement, x: number, h = 0) => {
  e.style.left = x + 'px'
  e.style.bottom = 57 + h + 'px'
}
const sprite = (e: HTMLElement, key: string, html: string) => {
  if (e.dataset.asset !== key) {
    e.dataset.asset = key
    e.innerHTML = html
  }
}
const piece = (g: Gift, large = true) =>
  potato(large, g.cut) + (g.template === 'luck' && large ? '<span class="star">★</span>' : '')
const box = '<i class="box"></i>'
export function clearGift() {
  active = undefined
  reveal.dataset.asset = ''
}
let restored = false
export function receive(g: Gift, quiet = false) {
  active = g
  restored = quiet
  if (!quiet) happy = Date.now() + 1200
}
export function practice() {
  const t = Date.now()
  standalone.shares = [
    { id: String(t), cut: 0, template: 'sweet', route: 'box', from: 0, at: t, arrives: t + 2100 },
  ]
  setTimeout(() => receive(standalone.shares[0]), 2100)
}
export function stageControls(
  current: () => {
    view: View | null
    now: number
    focus: boolean
    paired: boolean
    connected: boolean
  },
  act: (a: Action) => void,
  notify: (s: string) => void,
) {
  const world = () => current().view?.world || standalone
  const me = () => current().view?.side ?? 0
  const sx = (x: number) => width() * (x + (me() === 0 ? 1 : 0))
  const logical = (v: number) => v / width() - (me() === 0 ? 1 : 0)
  const dispatch = (a: Action) => {
    if (current().view) act(a)
    else notify('先到小窝配对，再和对方一起玩球')
  }
  function pick(e: PointerEvent, node: HTMLElement) {
    if (e.button !== 0 || drag) return
    lastTouch = Date.now()
    if (node === ball && world().ball.at) {
      dispatch({ kind: 'stop' })
      return
    }
    if (world().trip) return
    const c = node.getBoundingClientRect()
    drag = {
      node,
      x: c.x + c.width / 2,
      y: node === ball ? 0 : 5,
      start: e.clientX,
      startY: e.clientY,
      at: performance.now(),
      moves: [[e.clientX, e.clientY, performance.now()]],
    }
    node.setPointerCapture(e.pointerId)
  }
  actor.onpointerdown = (e) => pick(e, actor)
  ball.onpointerdown = (e) => pick(e, ball)
  window.addEventListener('pointermove', (e) => {
    if (!drag) return
    drag.x = clamp(e.clientX, 12, width() - 12)
    drag.y = clamp(innerHeight - e.clientY - 73, 0, 89)
    const t = performance.now()
    drag.moves.push([e.clientX, e.clientY, t])
    if (drag.moves.length > 24) drag.moves.shift()
  })
  window.addEventListener('pointerup', (e) => {
    const d = drag
    drag = undefined
    if (!d) return
    const x = logical(d.x)
    if (d.node === actor) {
      if (Math.hypot(e.clientX - d.start, e.clientY - d.startY) < 7) {
        happy = Date.now() + 1000
        return
      }
      if (current().view) dispatch({ kind: 'place', x })
      else standalone.pet = x
    } else {
      const t = performance.now(),
        m = d.moves.find((p) => t - p[2] < 115) ?? d.moves.at(-1)!
      const seconds = Math.max(0.045, (t - m[2]) / 1000)
      const vx = (e.clientX - m[0]) / width() / seconds,
        vy = (m[1] - e.clientY) / 180 / seconds
      if (!current().view) {
        notify('先配对，就能把球甩到另一台电脑啦')
        return
      }
      dispatch({ kind: 'throw', x, y: d.y / 180, vx, vy })
    }
  })
  for (const type of ['blur', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(type, () => (drag = undefined))
  reveal.onclick = () => clearGift()
  function frame() {
    const { view, now: t, focus, paired, connected } = current(),
      w = world(),
      s = me(),
      sign = s === 0 ? -1 : 1
    const disabled = paired && !connected
    const px = petAt(w, t),
      x = drag?.node === actor ? drag.x : sx(px)
    const moving = w.trip && t >= w.trip.start
    actor.hidden = disabled || (w.trip ? focus || side(px) !== s : side(px) !== s)
    bed.style.left = s === 0 ? '61%' : '39%'
    const sleeping =
      focus || (!w.trip && Date.now() - lastTouch > 24000 && Date.now() % 30000 < 11000)
    actor.className =
      drag?.node === actor
        ? 'drag'
        : moving
          ? 'run'
          : w.trip?.kind === 'carry'
            ? 'weigh'
            : !focus && Date.now() < happy
              ? 'happy'
              : sleeping
                ? 'sleep'
                : ''
    actor.style.transform =
      'translateX(-50%) scaleX(' + (moving && w.trip ? (w.pet > w.trip.from ? 1 : -1) : -sign) + ')'
    pos(actor, x, drag?.node === actor ? drag.y : moving ? Math.abs(Math.sin(t / 95)) * 8 : 0)
    const p = sample(w.ball, t)
    ball.hidden = disabled || w.trip?.kind === 'carry' || side(p.x) !== s || !!(focus && w.trip)
    pos(ball, drag?.node === ball ? drag.x : sx(p.x), drag?.node === ball ? drag.y : p.y * 180)
    cargo.hidden = true
    crumb.hidden = true
    const g = w.shares.find((g) => g.from === s),
      elapsed = g ? t - g.at : 0
    if (g && !focus && elapsed >= 0 && elapsed < 12000 && !disabled) {
      crumb.hidden = elapsed < 320
      const left = g.route === 'pet' && w.trip ? w.trip.from : sign * 0.4
      const anchor = clamp(sx(left), 65, width() - 65)
      pos(
        crumb,
        elapsed < 950 ? anchor + sign * 38 : sx(sign * 0.66),
        elapsed < 950 ? 35 + Math.sin(elapsed / 90) * 7 : 0,
      )
      sprite(crumb, g.id, piece(g, false))
      crumb.className = elapsed >= 950 ? 'plate' : ''
      if (t < g.arrives) {
        cargo.hidden = false
        sprite(
          cargo,
          g.id + (elapsed < 950 ? 'a' : 'b'),
          g.route === 'box' && elapsed >= 950 ? box : piece(g),
        )
        const v = clamp((elapsed - 950) / 1100, 0, 1)
        const dest = s === 0 ? width() + 50 : -50
        pos(
          cargo,
          elapsed < 950
            ? anchor - sign * 32
            : g.route === 'pet'
              ? sx(px) - sign * 23
              : anchor + (dest - anchor) * v,
          elapsed < 950 ? 34 - Math.sin(elapsed / 90) * 9 : 14,
        )
      }
    }
    reveal.hidden = !active || focus || disabled || !!drag || Boolean(w.trip)
    if (active && !focus) {
      sprite(reveal, active.id, piece(active) + (restored ? '' : '<span class="steam">♡</span>'))
      pos(reveal, sx(sign * 0.57), 0)
      reveal.title = '轻点收起'
    }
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
