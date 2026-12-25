import type { Side } from '../../../../packages/world/simulation'

// Pointer and DOM positions are already in DIP. The wire uses bank widths for
// X and heights for Y; each bank is exactly 3H wide, even on a narrow display.
// Y below is a distance above the floor, not a page coordinate.
export const stageHeight = (width: number) => width / 3
export function toScreen(width: number, bank: Side, x: number, y: number) {
  return { x: (x + 1 - bank) * width, y: y * stageHeight(width) }
}
export function toWorld(width: number, bank: Side, x: number, y: number) {
  return { x: x / width - (1 - bank), y: y / stageHeight(width) }
}

export type PointerSample = { x: number; y: number; at: number }
export const pointerSample = (e: PointerEvent): PointerSample => ({
  x: e.clientX,
  y: e.clientY,
  at: e.timeStamp,
})
export const validSample = (p: PointerSample) =>
  Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.at) && p.at >= 0

// Estimate at release using event time, not callback time: a blocked frame can
// dispatch several moves together. Do not extrapolate across a pause or let a
// duplicate pointerup or one wobbly last point dominate the throw.
export function releaseVelocity(width: number, moves: readonly PointerSample[], up: PointerSample) {
  if (!Number.isFinite(width) || width <= 0 || !validSample(up)) return null
  const points: PointerSample[] = []
  let previous = -1
  for (const p of moves) {
    if (!validSample(p) || p.at <= previous || p.at > up.at) return null
    previous = p.at
    if (up.at - p.at <= 80) points.push(p)
  }
  const last = points.at(-1)
  if (!last || up.at - last.at > 60) return null
  if (up.at > last.at && (points.length < 2 || up.at - last.at >= 8)) points.push(up)
  const first = points[0]
  if (points.at(-1)!.at - first.at < 2) return null

  // Least-squares slope on the short trail. Subtract the origin before
  // accumulation so large monotonic timestamps don't lose precision.
  let t = 0,
    tt = 0,
    x = 0,
    y = 0,
    tx = 0,
    ty = 0
  for (const p of points) {
    const dt = p.at - first.at,
      dx = p.x - first.x,
      dy = first.y - p.y
    t += dt
    tt += dt * dt
    x += dx
    y += dy
    tx += dt * dx
    ty += dt * dy
  }
  const n = points.length
  const factor = 1000 / (tt - (t * t) / n)
  const vx = ((tx - (t * x) / n) * factor) / width
  const vy = ((ty - (t * y) / n) * factor) / stageHeight(width)
  return Number.isFinite(vx) && Number.isFinite(vy) ? { vx, vy } : null
}
