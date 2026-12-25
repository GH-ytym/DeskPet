import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const { outputFiles } = await build({
  stdin: {
    contents: `export * from './apps/desktop/src/renderer/stage-motion'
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
} = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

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
