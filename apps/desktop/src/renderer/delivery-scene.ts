import { clamp, type Gift, type Side, type World } from '../../../../packages/world/simulation'
import { parcel, portion, steam } from './art'
import { splitPose, plateAnchor, platePose } from './stage-motion'

const stage = document.getElementById('stage')!
const cargo = document.getElementById('cargo')!,
  crumb = document.getElementById('crumb')!,
  reveal = document.getElementById('reveal')!
function prop(id: string) {
  const el = document.createElement('div')
  el.id = id
  el.hidden = true
  el.setAttribute('aria-hidden', 'true')
  stage.append(el)
  return el
}
// Sending and receiving can happen simultaneously. Never re-use the sender's
// cargo node for a gift entering from the opposite bank.
const carried = prop('carried')
const box = prop('parcel')
box.innerHTML = parcel
const lid = box.querySelector<HTMLElement>('.lid')!

export const pos = (e: HTMLElement, x: number, h = 0) => {
  e.style.left = x + 'px'
  e.style.bottom = 57 + h + 'px'
}
function sprite(e: HTMLElement, key: string, build: () => string) {
  if (e.dataset.asset === key) return
  e.dataset.asset = key
  e.innerHTML = build()
}
const piece = (g: Gift, large = true) => portion(large, g.cut, g.template === 'luck')

let active: Gift | undefined,
  started: number | undefined,
  boxed = false,
  preview: Gift | undefined
export function clearGift() {
  active = preview = undefined
  reveal.hidden = true
  reveal.dataset.asset = ''
}
reveal.onclick = clearGift
export function receive(g: Gift, quiet = false) {
  if (active?.id === g.id) return
  active = g
  started = quiet ? -Infinity : undefined
}
export function practice() {
  clearGift()
  const t = performance.now()
  preview = {
    id: 'demo-' + t,
    cut: 0,
    template: 'sweet',
    route: 'box',
    from: 0,
    at: t,
    arrives: t + 2100,
  }
}

interface Scene {
  world: World
  time: number
  clock: number
  side: Side
  width: number
  petX: number
  ballX: number
  petHere: boolean
  paired: boolean
  visible: boolean
  quiet: boolean
  waiting: boolean
  blocking: boolean
  reduced: boolean
  idle: number
}

let lastPlay = -Infinity,
  playStart = -Infinity
export function present(scene: Scene) {
  const {
    world,
    time,
    clock,
    side,
    width,
    petX,
    ballX,
    petHere,
    paired,
    visible,
    quiet,
    waiting,
    blocking,
    reduced,
    idle,
  } = scene
  const direction = side ? -1 : 1
  const screen = (x: number) => (x + 1 - side) * width
  const cue = { glance: 0, balance: 0, bow: 0, luck: false, sweep: 0 }
  if (paired && preview) {
    if (preview.id === active?.id) clearGift()
    preview = undefined
  }
  if (preview && clock >= preview.arrives && !active) receive(preview)
  const anchor = active || waiting ? plateAnchor(width, side, petX, ballX) : 0
  const outgoing = preview ?? world.shares.find((g) => g.from === side)
  const age = preview ? clock : time
  let showCargo = false,
    showCrumb = false,
    showCarried = false,
    showBox = false
  if (visible && !quiet && outgoing && age >= outgoing.at && age < outgoing.at + 12000) {
    const split = splitPose(outgoing, age, reduced)
    const petRoute = outgoing.route === 'pet'
    const origin = petRoute && world.trip ? screen(world.trip.from) : screen(-direction * 0.4)
    const center = clamp(origin, 74, width - 74)
    const leaving = split.departing
    if (!leaving && (petRoute || preview) && petHere) {
      cue.glance = split.glance
      cue.balance = split.balance
    }
    showCrumb = true
    sprite(crumb, outgoing.id, () => piece(outgoing, false))
    const restX = width * (side ? 0.8 : 0.2) + 12
    const k = split.settle
    pos(crumb, (center + split.smallX) * (1 - k) + restX * k, split.smallY * (1 - k) + 6 * k)
    crumb.classList.toggle('plate', k > 0.85)
    if (document.documentElement.dataset.props === 'fallback') {
      const cue = preview ? '本机试吃' : side ? '← 大的送出' : '大的送出 →'
      if (crumb.dataset.cue !== cue) crumb.dataset.cue = cue
    }
    if (age < outgoing.arrives) {
      showCargo = true
      if (!leaving) {
        sprite(cargo, outgoing.id, () => piece(outgoing))
        pos(cargo, center + split.bigX, split.bigY)
      } else if (petRoute) {
        showCargo = petHere
        sprite(cargo, outgoing.id, () => piece(outgoing))
        pos(cargo, petX + direction * 23 - 7, 2)
      } else {
        sprite(cargo, 'box', () => '<i class="box"></i>')
        const end = side ? -46 : width + 46
        pos(cargo, reduced ? center : center + (end - center) * split.flight, 7)
      }
    }
  }
  if (visible && !quiet && petHere && world.trip?.kind === 'carry') {
    const incoming = world.shares.find(
      (g) => g.from !== side && g.route === 'pet' && time < g.arrives,
    )
    if (incoming) {
      showCarried = true
      sprite(carried, incoming.id, () => piece(incoming))
      pos(carried, petX - direction * 23 - 7, 2)
    }
  }
  const showPlate = Boolean(active && visible && !quiet && !blocking)
  let visiblePlate = false
  if (active && showPlate) {
    if (started === undefined) {
      started = clock
      boxed = active.route === 'box' || !petHere
    }
    const elapsed = clock - started
    const pose = platePose(elapsed, boxed, reduced)
    visiblePlate = pose.plate > 0
    if (pose.boxOpacity > 0) {
      showBox = true
      pos(box, anchor, 0)
      box.style.opacity = String(pose.boxOpacity)
      lid.style.transform = 'translateY(' + -22 * pose.lid + 'px) rotate(' + 21 * pose.lid + 'deg)'
    }
    const g = active
    sprite(reveal, g.id, () => piece(g) + steam + '<span class="collect">收下</span>')
    reveal.title = '收下' + (g.template === 'luck' ? '星结好运' : '大的那半红薯')
    reveal.setAttribute('aria-label', reveal.title)
    const from = boxed ? anchor + direction * 20 : petX - direction * 23
    pos(reveal, from + (anchor - from) * pose.push, 10 * (1 - pose.push))
    reveal.style.opacity = String(pose.plate)
    reveal.style.transform =
      'translateX(-50%) scale(' + (0.55 + 0.45 * pose.plate - 0.12 * pose.rest) + ')'
    const vapor = reveal.querySelector<SVGElement>('.vapor')!
    vapor.style.strokeDasharray = pose.steam + ' 1'
    vapor.style.opacity = String(1 - pose.rest)
    vapor.style.transform = 'translateY(' + -20 * pose.steam + 'px)'
    if (!boxed && petHere && !showCargo) {
      cue.bow = pose.bow
      cue.luck = g.template === 'luck'
    }
    if (petHere && !reduced && !showCargo && idle > 14000 && elapsed > 5500) {
      if (clock - lastPlay > 600000) playStart = lastPlay = clock
      const p = clamp((clock - playStart) / 1900, 0, 1)
      if (p < 1) cue.sweep = Math.sin(Math.PI * p) * Math.sign(anchor - petX)
    }
  } else {
    // Interruption is not a second delivery. The next reveal is a still plate.
    if (started !== undefined) started = -Infinity
    if (quiet && visible && !blocking && (waiting || active)) {
      showBox = true
      pos(box, anchor, 0)
      lid.style.transform = ''
      box.style.opacity = '1'
    }
  }
  if (!showPlate || !petHere || quiet || blocking) playStart = -Infinity
  cargo.hidden = !showCargo
  carried.hidden = !showCarried
  box.hidden = !showBox
  crumb.hidden = !showCrumb
  reveal.hidden = !visiblePlate
  return cue
}
