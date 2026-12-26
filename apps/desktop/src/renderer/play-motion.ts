import { clamp } from '../../../../packages/world/simulation'

// Renderer-local gestures, never serialized. Times are monotonic milliseconds.
type Trick = 'wave' | 'hop' | 'spin' | 'nuzzle' | 'stretch' | 'peek' | 'nap' | 'snuggle' | 'land'
const duration = {
  wave: 1050,
  hop: 930,
  spin: 1320,
  nuzzle: 1580,
  snuggle: 2140,
  land: 800,
  stretch: 1970,
  peek: 1920,
  nap: 8500,
}

export interface Expression {
  kind: Trick | 'watch' | 'pounce' | 'bloom' | ''
  gaze: number
  pitch: number
  tilt: number
  crouch: number
  lift: number
  turn: number
  reach: number
  close: number
  wag: number
}
export const neutral: Expression = {
  kind: '',
  gaze: 0,
  pitch: 0,
  tilt: 0,
  crouch: 0,
  lift: 0,
  turn: 0,
  reach: 0,
  close: 0,
  wag: 0,
}
const ramp = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const pulse = (a: number, b: number, x: number) =>
  Math.sin(Math.PI * clamp((x - a) / (b - a), 0, 1))

export class PetPlay {
  private drop = 0
  private touch = -Infinity
  private count = 0
  private glance = -Infinity
  private edge = 0
  private strokes = 0
  private gaze = 0
  private pitch = 0
  private started = 0
  private kind: Trick | null = null
  private next = 8000
  private act = 0
  constructor(private random = Math.random) {}

  reset(now: number) {
    this.kind = null
    this.touch = this.glance = -Infinity
    this.strokes = this.edge = this.count = 0
    this.next = now + 8000
  }
  private start(kind: Trick, now: number) {
    this.kind = kind
    this.started = now
    this.next = now + duration[kind] + 6500 + this.random() * 5600
  }
  release(height: number, now: number) {
    this.reset(now)
    this.drop = clamp(height, 0, 89)
    if (this.drop > 0) this.start('land', now)
  }
  tap(y: number, now: number) {
    this.count = now - this.touch < 540 ? this.count + 1 : 1
    this.touch = now
    this.strokes = this.edge = 0
    if (this.count >= 3) {
      this.count = 0
      this.start('spin', now)
    } else this.start(y >= 0.64 ? 'hop' : 'wave', now)
  }
  // Cross both sides of the head twice without pressing. Jitter near the centre
  // and a long pause don't count; a continued stroke can prolong the nuzzle.
  hover(x: number, y: number, now: number) {
    if (now - this.glance > 650 || y > 0.64) this.strokes = this.edge = 0
    this.glance = now
    this.gaze = clamp(x * 2 - 1, -1, 1)
    this.pitch = clamp((0.44 - y) * 2, -1, 1)
    if (this.kind === 'nap' || this.kind === 'stretch' || this.kind === 'peek') this.kind = null
    this.next = now + 8500
    const edge = x < 0.38 ? -1 : x > 0.62 ? 1 : 0
    if (y > 0.64 || !edge || edge === this.edge) return
    if (this.edge) this.strokes++
    this.edge = edge
    if (this.strokes >= 2) {
      this.strokes = 0
      // Repeated strokes should not keep restarting the eye-close transition.
      if (this.kind === 'snuggle' && now - this.started < 1700) return
      if (this.kind === 'nuzzle' && now - this.started < duration.nuzzle) {
        if (now - this.started >= 320) this.start('snuggle', now)
      } else this.start('nuzzle', now)
    }
  }
  frame(now: number, ballDirection: number, low: boolean): Expression {
    if (this.kind && now - this.started >= duration[this.kind]) {
      if (this.kind === 'nap') this.start('stretch', now)
      else this.kind = null
    }
    if (!this.kind && now >= this.next) {
      // A glance at the ball, a stretch, then curl up. Vary timing, not position.
      const n = this.act++ % 3
      this.start(n === 2 ? 'nap' : n === 1 ? 'stretch' : 'peek', now)
    }
    const kind = this.kind
    const gaze = low ? 0 : 1 - ramp(250, 900, now - this.glance)
    if (!kind && !gaze) return neutral
    const f: Expression = {
      ...neutral,
      kind: kind || 'watch',
      gaze: this.gaze * gaze,
      pitch: this.pitch * gaze,
    }
    if (!kind) return f
    if (low) {
      if (kind === 'nuzzle' || kind === 'snuggle') f.close = 1
      if (kind === 'hop' || kind === 'spin' || kind === 'stretch') f.reach = 1
      return f
    }
    const t = now - this.started
    const k = pulse(0, duration[kind], t)
    switch (kind) {
      case 'land': {
        // Solve the fall in elapsed time so low frame rates don't swallow the landing.
        const fall = 1000 * Math.sqrt(this.drop / 1100)
        const impact = t - fall
        const force = Math.sqrt(this.drop / 89)
        f.lift = impact < 0 ? this.drop * (1 - (t / fall) ** 2) : 7 * force * pulse(90, 290, impact)
        f.crouch = force * (pulse(-20, 130, impact) + 0.32 * pulse(250, 445, impact))
        f.close = force * pulse(-50, 170, impact)
        f.wag = force * pulse(0, 480, impact)
        break
      }
      case 'snuggle': {
        const cuddle = 1 - ramp(1550, 2140, t)
        f.close = cuddle
        f.tilt = Math.sin(t * 0.005) * cuddle
        f.crouch = (0.38 + 0.16 * Math.sin(t * 0.012)) * cuddle
        f.pitch = 0.55 * cuddle
        f.reach = 0.82 * pulse(0, 1820, t)
        f.wag = 0.6 * cuddle
        break
      }
      case 'nuzzle':
        f.close = ramp(0, 180, t) - ramp(1150, 1580, t)
        f.tilt = Math.sin(t * 0.008) * k
        f.pitch = 0.65 * k
        f.crouch = 0.37 * k
        f.wag = k
        break
      case 'hop':
        f.crouch = pulse(0, 185, t) + 0.72 * pulse(540, 790, t)
        f.lift = 28 * pulse(145, 575, t) + 6 * pulse(665, 880, t)
        f.reach = f.lift / 28
        f.wag = k
        break
      case 'spin':
        f.crouch = pulse(0, 245, t) + 0.85 * pulse(920, 1240, t)
        f.turn = ramp(160, 1000, t) * Math.PI * 2
        f.lift = 21 * pulse(185, 974, t)
        f.tilt = 0.65 * k
        f.reach = k
        break
      case 'stretch':
        f.reach = k
        f.close = k
        f.pitch = k
        f.crouch = -0.55 * k
        break
      case 'peek':
        f.gaze = ballDirection * k
        f.tilt = -0.8 * ballDirection * k
        f.crouch = 0.45 * k
        f.wag = k
        break
      case 'wave':
        f.wag = k
        break
    }
    return f
  }
}

// Pick from reachable perches, favouring a change of side. Near a screen edge
// there may be no room on one side, so change the distance instead.
export function perch(
  width: number,
  origin: number,
  previous: number | null,
  random = Math.random,
) {
  const gap = Math.min(104, width * 0.29)
  const options = [0.11, 0.25, 0.39, 0.61, 0.75, 0.89]
    .map((p) => width * p)
    .filter((x) => Math.abs(x - origin) >= gap)
  const score = (x: number) =>
    previous === null
      ? 0
      : (Math.sign(x - origin) !== Math.sign(previous - origin) ? width : 0) +
        Math.abs(x - previous)
  return options
    .map((x) => ({ x, value: score(x) + random() * width * 0.19 }))
    .sort((a, b) => b.value - a.value)[0].x
}

export function chaseFrame(
  ms: number,
  origin: number,
  target: number,
  low: boolean,
  altitude = 136,
) {
  const dir = clamp((target - origin) / 62, -1, 1)
  const motion = low ? 0 : 1
  const out = ramp(120, 470, ms)
  const back = ramp(740, 1180, ms)
  const phase = out - back
  const f: Expression = { ...neutral, kind: ms < 0 ? 'watch' : 'pounce' }
  f.gaze = dir * (1 - ramp(560, 1050, ms) - (low ? 0 : 0.55 * pulse(690, 1280, ms)))
  f.pitch = ((altitude - 110) / 54) * (1 - ramp(0, 650, ms))
  f.crouch = motion * (pulse(0, 180, ms) + pulse(575, 780, ms) + 0.55 * pulse(1140, 1330, ms))
  f.lift = motion * ((altitude - 95) * pulse(110, 625, ms) + 13 * pulse(745, 1170, ms))
  f.reach = low ? +(ms >= 0 && ms < 650) : pulse(140, 740, ms)
  f.wag = low ? 0 : phase
  return {
    x: origin + (target - origin - dir * 31) * motion * phase,
    pose: f,
    caught: ms >= 440,
    done: ms >= 1350,
  }
}
