import type { Action, Template } from '../protocol/messages'
export type Side = 0 | 1
export interface Gift {
  id: string
  from: Side
  template: Template
  route: 'box' | 'pet'
  cut: number
  at: number
  arrives: number
}
export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  at: number
}
export interface Journey {
  kind: 'chase' | 'carry'
  from: number
  start: number
  end: number
  priorReturn: number
}
export interface World {
  rev: number
  pet: number
  ball: Ball
  trip: Journey | null
  returnAt: number
  shares: Gift[]
}
export const side = (x: number): Side => (x < 0 ? 0 : 1)
export const clamp = (n: number, l: number, h: number) => Math.min(h, Math.max(l, n))
export const still = (x: number): Ball => ({ x, y: 0, vx: 0, vy: 0, at: 0 })
export function fresh(): World {
  return { rev: 0, pet: -0.39, ball: still(-0.18), trip: null, returnAt: 0, shares: [] }
}
// Only deterministic business failures may be persisted as command receipts.
export class CommandRejected extends Error {}
function check(ok: unknown, reason = '状态变化了，请再试一次'): asserts ok {
  if (!ok) throw new CommandRejected(reason)
}
const airborneSeconds = (b: Ball) => (b.vy + Math.sqrt(b.vy * b.vy + 8 * b.y)) / 4
export const restAt = (b: Ball) => (b.at ? b.at + Math.ceil(airborneSeconds(b) * 1000) + 1000 : 0)
// x is in stage widths from the seam; y is in stage heights above the floor.
// Horizontal speed is constant in flight and decreases linearly on the ground.
export function sample(b: Ball, now: number) {
  if (!b.at) return { x: b.x, y: 0, rolling: false, ended: true }
  const t = Math.max(0, (now - b.at) / 1000),
    flight = airborneSeconds(b)
  const roll = clamp(t - flight, 0, 1)
  const landing = b.x + b.vx * flight
  // Rolling can approach the seam but must not start a second hand-off.
  const distance =
    landing * b.vx < 0
      ? Math.sign(b.vx) * Math.min(Math.abs(landing) * 0.7, Math.abs(b.vx) * 0.14)
      : b.vx * 0.14
  const x = clamp(b.x + b.vx * Math.min(t, flight) + distance * roll * (2 - roll), -0.96, 0.96)
  const y =
    t < flight
      ? Math.max(0, b.y + b.vy * t - 2 * t * t)
      : 0.085 * Math.max(0, Math.sin(roll * 10)) * (1 - roll) ** 4
  const ended = now >= restAt(b)
  return { x, y, rolling: t >= flight && !ended, ended }
}
export function petAt(w: World, t: number) {
  const j = w.trip
  if (!j) return w.pet
  const k = clamp((t - j.start) / (j.end - j.start), 0, 1)
  // Short acceleration and braking ramps; cruise through the seam.
  const ramp = 0.16,
    edge = Math.min(k, 1 - k)
  const d = (edge < ramp ? (edge * edge) / (2 * ramp) : edge - ramp / 2) / (1 - ramp)
  return j.from + (w.pet - j.from) * (k < 0.5 ? d : 1 - d)
}
const near = (x: number) => clamp(Math.abs(x) + 0.12, 0.19, 0.87) * (x < 0 ? -1 : 1)
function travel(w: World, kind: Journey['kind'], target: number, start: number, end: number) {
  const original = w.pet
  w.trip = { kind, from: original, start, end, priorReturn: w.returnAt }
  w.pet = target
  if (side(original) !== side(target)) w.returnAt = w.returnAt ? 0 : end + 180000
}
function back(w: World, t: number) {
  travel(w, 'carry', w.pet < 0 ? 0.38 : -0.38, t, t + 1150)
}
export function advance(w: World, t: number) {
  let dirty = false
  // A local throw just before the deadline must settle before the pet carries
  // the ball home. Use the original deadline even after a long suspension.
  const canReturnAt = Math.max(w.returnAt, restAt(w.ball), w.trip?.end ?? 0)
  if (w.ball.at && t >= restAt(w.ball)) {
    w.ball = still(sample(w.ball, t).x)
    dirty = true
  }
  if (w.trip && w.trip.end <= t) {
    if (w.trip.kind === 'carry') w.ball = still(w.pet < 0 ? -0.18 : 0.18)
    w.trip = null
    dirty = true
  }
  if (!w.trip && w.returnAt && canReturnAt <= t) {
    back(w, canReturnAt)
    advance(w, t)
    dirty = true
  }
  if (dirty) w.rev++
  return dirty
}
export function perform(w: World, actor: Side, a: Action, t: number, id: string): Gift | undefined {
  const own = side(w.pet) === actor
  if (a.kind === 'send') {
    check(a.template === 'sweet' || a.template === 'luck', '未知的礼物')
    check(!w.shares.some((g) => g.from === actor && t - g.at < 10000), '刚送过，稍等几秒吧')
    const carry = own && !w.trip && !w.ball.at
    const gift: Gift = {
      id,
      from: actor,
      template: a.template,
      at: t,
      arrives: t + 2100,
      route: carry ? 'pet' : 'box',
      cut: w.rev % 2,
    }
    if (carry) back(w, t + 950)
    w.shares = [...w.shares.filter((g) => g.from !== actor), gift]
    w.rev++
    return gift
  }
  if (a.kind === 'stop') {
    const p = sample(w.ball, t)
    check(side(p.x) === actor && p.rolling, '在球落地滚动时点住它')
    w.ball = still(p.x)
    if (w.trip?.kind === 'chase') {
      const current = petAt(w, t)
      const original = side(w.trip.from),
        priorReturn = w.trip.priorReturn
      w.pet = near(p.x)
      w.trip = { kind: 'chase', from: current, start: t, end: t + 670, priorReturn }
      w.returnAt = original === side(w.pet) ? priorReturn : priorReturn ? 0 : w.trip.end + 180000
    } else if (!w.trip && w.returnAt && w.returnAt <= t) {
      // A manual stop can release a deferred return earlier than natural rest.
      back(w, t)
    }
  } else {
    check(own && !w.trip && !w.ball.at, '等线团停下再试试')
    if (a.kind === 'throw') {
      check([a.x, a.y, a.vx, a.vy].every(Number.isFinite) && side(a.x) === actor, '无效的投掷参数')
      w.ball = {
        x: clamp(a.x, -0.96, 0.96),
        y: clamp(a.y, 0, 0.55),
        vx: clamp(a.vx, -1.87, 1.87),
        vy: clamp(a.vy, 0.7, 1.75),
        at: t + 90,
      }
      const goal = sample(w.ball, t + 3000).x
      if (side(goal) !== actor) travel(w, 'chase', near(goal), t + 420, t + 2310)
    } else if (a.kind === 'place') {
      check(Number.isFinite(a.x) && side(a.x) === actor)
      w.pet = clamp(Math.abs(a.x), 0.13, 0.86) * (actor ? 1 : -1)
    } else if (a.kind === 'home') {
      check(w.returnAt, '已经在家啦')
      back(w, t)
    } else throw new CommandRejected('未知操作')
  }
  w.rev++
  return
}
