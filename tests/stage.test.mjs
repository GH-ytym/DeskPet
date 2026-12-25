import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const { outputFiles } = await build({
  stdin: {
    contents: `export * from './apps/desktop/src/renderer/stage-motion'
      export * from './apps/desktop/src/renderer/stage-input'
      export * from './packages/world/simulation'`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const {
  fresh,
  perform,
  sample,
  advance,
  still,
  splitPose,
  platePose,
  plateAnchor,
  tapPass,
  placeX,
  toWorld,
  toScreen,
  releaseVelocity,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('stage projection round-trips within one DIP on fractional and narrow windows', () => {
  for (const width of [320, 413.5, 480, 540, 560, 576]) {
    for (const bank of [0, 1]) {
      for (const x of [0, 13.25, width * 0.6, width]) {
        for (const y of [0, 41.12, width / 3]) {
          const world = toWorld(width, bank, x, y)
          const screen = toScreen(width, bank, world.x, world.y)
          assert.ok(Math.hypot(screen.x - x, screen.y - y) < 1)
        }
      }
    }
  }
})

test('BALL-01: a bidirectional crossing at H=192 and H=160 retains the same tangent', () => {
  for (const bank of [0, 1]) {
    const sign = bank === 0 ? 1 : -1
    // Wire X is in bank widths, i.e. -1.2H / 3H, and vx = 2.4H/s / 3H.
    const ball = { x: -0.4 * sign, y: 0.35, vx: 0.8 * sign, vy: 1.2, at: 1000 }
    const sampleAt = (width, side, t) => {
      const p = sample(ball, t)
      return toScreen(width, side, p.x, p.y)
    }
    const a = sampleAt(576, bank, 1500)
    const b = sampleAt(480, 1 - bank, 1500)
    assert.ok(Math.abs(a.y - 86.4) < 1e-9 && Math.abs(b.y - 72) < 1e-9)
    assert.equal(a.x, bank ? 0 : 576)
    assert.equal(b.x, bank ? 480 : 0)
    const angle = (before, after) => Math.atan2(after.y - before.y, after.x - before.x)
    const expected = Math.atan2(-0.8, sign * 2.4)
    const incoming = angle(sampleAt(576, bank, 1499.99), a)
    const outgoing = angle(b, sampleAt(480, 1 - bank, 1500.01))
    assert.ok(Math.abs(incoming - expected) < 1e-5)
    assert.ok(Math.abs(outgoing - expected) < 1e-5)
  }
})

test('release velocity uses recent event time and scales with H, not frame or DPI', () => {
  for (const width of [320, 480, 560, 576]) {
    for (const sign of [1, -1]) {
      const p = (t) => ({
        at: 1e9 + t,
        x: 270 + (sign * width * 0.8 * t) / 1000,
        y: 150 - ((width / 3) * 1.2 * t) / 1000,
      })
      const moves = [{ at: 0, x: 0, y: 0 }, ...[1, 12, 37, 51, 69, 79].map(p)]
      const v = releaseVelocity(width, moves, { ...p(80), x: 0 })
      assert.ok(Math.abs(v.vx - sign * 0.8) < 1e-8)
      assert.ok(Math.abs(v.vy - 1.2) < 1e-8)
      const weak = releaseVelocity(width, [{ at: 0, x: 0, y: 0 }], { at: 55, x: sign * 9, y: 0 })
      const w = fresh()
      w.pet = -0.4 * sign
      perform(w, sign === 1 ? 0 : 1, { kind: 'throw', x: -0.4 * sign, y: 0, ...weak }, 100, 'weak')
      assert.equal(w.trip, null)
    }
  }
})

test('stale release, duplicate or reversed times, invalid positions and tiny deltas never throw', () => {
  const p = (at) => ({ x: at, y: 20, at })
  const moves = [p(0), p(18)]
  for (const up of [p(17), p(79), p(1000), p(NaN), { ...p(20), x: Infinity }]) {
    assert.equal(releaseVelocity(480, moves, up), null)
  }
  assert.equal(releaseVelocity(0, moves, p(24)), null)
  for (const bad of [[], [p(0), p(0)], [p(12), p(8)], [p(0), { ...p(8), y: NaN }], [p(19.9)]]) {
    assert.equal(releaseVelocity(480, bad, p(20)), null)
  }
})

test('one tap hands the ball to the other bank from both extremes; dragging stays on screen', () => {
  for (const side of [0, 1]) {
    const sign = side ? 1 : -1
    for (const x of [0.001, 0.25, 0.96]) {
      const w = fresh()
      w.pet = sign * 0.39
      w.ball = still(sign * x)
      perform(w, side, tapPass(side, w.ball.x), 100, 'pass')
      assert.equal(w.trip.kind, 'chase')
      assert.ok(sample(w.ball, 3500).x * sign < -0.39)
      advance(w, 3500)
      assert.ok(w.pet * sign < 0)
      for (const release of [-200, 0, 180, 560, 980]) {
        const pos = placeX(560, side, release) * sign
        assert.ok(pos >= 0.13 && pos <= 0.86)
      }
    }
  }
})

test('both halves share a pivot, exchange hands, and depart with the authoritative trip', () => {
  for (const side of [0, 1]) {
    const w = fresh()
    w.pet = side ? 0.38 : -0.38
    const g = perform(w, side, { kind: 'send', template: 'sweet' }, 10000, 'gift')
    const start = splitPose(g, g.at, false)
    assert.ok(start.bigX === start.smallX)
    assert.equal(start.bigY, start.smallY)
    const before = splitPose(g, g.at + 490, false)
    const crossing = splitPose(g, g.at + 760, false)
    const after = splitPose(g, w.trip.start, false)
    assert.ok((before.bigX - before.smallX) * (after.bigX - after.smallX) < 0)
    assert.ok(crossing.bigY > crossing.smallY + 16)
    assert.equal(splitPose(g, w.trip.start - 1, false).departing, false)
    assert.equal(after.departing, true)
    assert.equal(splitPose(g, g.arrives, false).flight, 1)
  }
})

test('private plate opens after focus; reduced or restored delivery skips all transitions', () => {
  const closed = platePose(0, true, false)
  assert.equal(closed.boxOpacity, 1)
  assert.equal(closed.plate, 0)
  assert.equal(closed.lid, 0)
  assert.ok(platePose(300, true, false).lid > 0.4)
  assert.equal(platePose(300, false, false).boxOpacity, 0)
  const restored = platePose(Infinity, true, false)
  assert.deepEqual(platePose(0, true, true), restored)
  assert.equal(restored.boxOpacity, 0)
  assert.equal(restored.plate, 1)
  assert.equal(restored.rest, 1)
})

test('a resting plate does not block a ball at the normal anchor or the edge', () => {
  for (const width of [280, 360, 560]) {
    for (const side of [0, 1]) {
      for (const ball of [0.04, 0.43, 0.57, 0.96]) {
        const x = plateAnchor(width, side, width * 0.55, width * ball)
        assert.ok(x >= 45 && x <= width - 45)
        assert.ok(Math.abs(x - width * ball) >= 70)
      }
    }
  }
})
