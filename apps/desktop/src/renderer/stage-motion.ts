import { clamp, type Gift, type Side } from '../../../../packages/world/simulation'

// The world owns departure/arrival. All offsets below are presentation only.
const departBeforeArrival = 1150
const smooth = (start: number, end: number, time: number) => {
  const p = clamp((time - start) / (end - start), 0, 1)
  return p * p * (3 - 2 * p)
}
const mix = (a: number, b: number, p: number) => a + (b - a) * p

export function splitPose(gift: Gift, time: number, reduced: boolean) {
  const direction = gift.from === 0 ? 1 : -1
  const depart = gift.arrives - departBeforeArrival
  const age = reduced ? 940 : time - gift.at
  const split = smooth(120, 360, age)
  const swap = smooth(580, 940, age)
  const settle = reduced ? 1 : smooth(870, 1320, age)
  const lift = Math.sin(Math.PI * swap)
  const balance = reduced ? 0 : Math.sin(smooth(270, 640, age) * Math.PI * 2)
  const tug = reduced ? 0 : Math.sin(smooth(0, 220, age) * Math.PI * 3) * 3
  // At the start both masks share exactly one pivot. At crossover the larger
  // piece arcs above the smaller; neither half is mirrored on the other bank.
  return {
    bigX: direction * split * mix(-37, 23, swap) - 7 * split,
    bigY: 2 + tug + split * (7 * balance + 12 * lift),
    smallX: direction * split * mix(27, -38, swap) + 11 * split,
    smallY: 2 + tug + split * (12 - 7 * balance - 19 * lift),
    glance: reduced ? 0 : direction * (swap * 2 - 1) * split,
    balance: -direction * balance,
    settle,
    departing: time >= depart,
    flight: smooth(depart, gift.arrives, time),
  }
}

// A private, monotonic clock starts on disclosure, not on server arrival.
export function platePose(elapsed: number, boxed: boolean, reduced: boolean) {
  const t = reduced ? 6000 : elapsed
  return {
    lid: boxed ? smooth(30, 490, t) : 0,
    boxOpacity: boxed ? 1 - smooth(580, 1000, t) : 0,
    plate: boxed ? smooth(270, 640, t) : smooth(0, 230, t),
    push: smooth(boxed ? 320 : 30, 1110, t),
    bow: t >= 1320 ? 0 : Math.sin(Math.PI * smooth(150, 1320, t)),
    steam: smooth(720, 2090, t),
    rest: smooth(4000, 4800, t),
  }
}

export function plateAnchor(width: number, bank: Side, petX: number, ballX: number) {
  if (width < 90) return width / 2
  // Prefer the edge of the nest, but never cover the ball's hit target.
  const target = width * (bank ? 0.57 : 0.43)
  const cost = (x: number) =>
    Math.abs(x - target) +
    Math.max(0, 72 - Math.abs(x - ballX)) * 16 +
    Math.max(0, 90 - Math.abs(x - petX)) * 4
  return [target, petX - 90, petX + 90, ballX - 72, ballX + 72, 45, width - 45]
    .filter((x) => x >= 45 && x <= width - 45)
    .reduce((a, b) => (cost(a) <= cost(b) ? a : b))
}

export function placeX(width: number, bank: Side, pixel: number) {
  return clamp(pixel / width - (bank ? 0 : 1), bank ? 0.13 : -0.86, bank ? 0.86 : -0.13)
}

// One tap is an intentional pass even for users who can't flick across a seam.
export function tapPass(bank: Side, x: number) {
  return { kind: 'throw' as const, x, y: 0, vx: ((bank ? -0.42 : 0.42) - x) / 0.92, vy: 1.56 }
}
