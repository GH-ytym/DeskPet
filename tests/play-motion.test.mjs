import { build } from 'esbuild'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { outputFiles } = await build({
  entryPoints: ['apps/desktop/src/renderer/play-motion.ts'],
  format: 'esm',
  write: false,
  bundle: true,
})
const { PetPlay, chaseFrame, perch } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('stroke needs two crossings within reach; centre jitter, belly and pauses do not count', () => {
  const pet = new PetPlay()
  for (const x of [0.14, 0.45, 0.55, 0.53, 0.47, 0.76]) pet.hover(x, 0.3, 100)
  assert.equal(pet.frame(120, 1, false).kind, 'watch')
  pet.hover(0.25, 0.4, 900)
  pet.hover(0.85, 0.4, 960)
  pet.hover(0.25, 0.83, 1030)
  assert.equal(pet.frame(1100, 1, false).kind, 'watch')
  for (const [i, x] of [0.15, 0.8, 0.2].entries()) pet.hover(x, 0.25, 1120 + 100 * i)
  assert.equal(pet.frame(1650, 1, false).close, 1)
  assert.equal(pet.frame(3300, 1, false).kind, '')
})

test('tap location, spin cooldown, reset and low motion', () => {
  const pet = new PetPlay()
  pet.tap(0.42, 10)
  assert.equal(pet.frame(80, 1, false).kind, 'wave')
  pet.tap(0.77, 200)
  assert.ok(pet.frame(510, 1, false).lift > 20)
  pet.tap(0.42, 550)
  assert.ok(pet.frame(1050, 1, false).turn > 1)
  assert.equal(pet.frame(1050, 1, true).turn, 0)
  pet.reset(1100)
  assert.equal(pet.frame(1140, 1, false).kind, '')
  pet.tap(0.9, 1210)
  pet.tap(0.4, 1800)
  pet.tap(0.4, 1900)
  assert.equal(pet.frame(1930, 1, false).kind, 'wave')
})

test('idle glance, nap, wake stretch and user interruption', () => {
  const pet = new PetPlay(() => 0)
  assert.equal(pet.frame(8000, -1, false).kind, 'peek')
  assert.ok(pet.frame(9020, -1, false).gaze < 0)
  assert.equal(pet.frame(17000, 1, false).kind, 'stretch')
  assert.equal(pet.frame(26000, 1, false).kind, 'nap')
  assert.equal(pet.frame(35000, 1, false).kind, 'stretch')
  pet.hover(0.8, 0.45, 35100)
  assert.equal(pet.frame(35120, 1, false).kind, 'watch')
})

test('perches avoid the actor and stay on screen; contact and return never overshoot', () => {
  for (const width of [320, 400, 560]) {
    for (const x of [0.13, 0.39, 0.61, 0.86].map((f) => f * width)) {
      const first = perch(width, x, null, () => 0.5)
      const second = perch(width, x, first, () => 0.5)
      assert.notEqual(second, first)
      for (const y of [first, second]) {
        assert.ok(Math.abs(x - y) >= Math.min(104, width * 0.29))
        assert.ok(y >= 27 && y <= width - 27)
      }
      for (const y of [32, x - 5, x, x + 8, first, second, width - 32]) {
        for (const ms of [-1, 0, 120, 375, 440, 730, 930, 1180, 1350]) {
          const f = chaseFrame(ms, x, y, false)
          assert.ok(f.x >= Math.min(x, y) && f.x <= Math.max(x, y))
          assert.equal(f.caught, ms >= 440)
          if (f.done) assert.equal(f.x, x)
          const still = chaseFrame(ms, x, y, true)
          assert.equal(still.x, x)
          assert.equal(still.pose.lift, 0)
        }
      }
    }
  }
})

test('strokes sustain eye closure, build a cuddle, and stop on a new gesture', () => {
  const pet = new PetPlay()
  for (const [i, x] of [0.2, 0.8, 0.2, 0.8, 0.2].entries()) pet.hover(x, 0.3, i * 100)
  assert.equal(pet.frame(400, 1, false).close, 1)
  pet.hover(0.8, 0.3, 600)
  pet.hover(0.2, 0.3, 850)
  const cuddle = pet.frame(1560, 1, false)
  assert.equal(cuddle.kind, 'snuggle')
  assert.ok(cuddle.reach > 0.7 && cuddle.close === 1)
  assert.equal(pet.frame(1560, 1, true).reach, 0)
  pet.tap(0.1, 1650)
  assert.equal(pet.frame(1700, 1, false).kind, 'wave')
})

test('landing absorbs the drop, rebounds once and respects reduced motion and cancellation', () => {
  const pet = new PetPlay()
  for (const height of [0, 2, 18, 58, 89]) {
    pet.release(height, 100)
    assert.equal(pet.frame(100, 1, false).lift, height)
    assert.equal(pet.frame(100, 1, true).lift, 0)
    const at = 100 + 1000 * Math.sqrt(height / 1100)
    if (height) {
      assert.ok(pet.frame(at, 1, false).lift < 0.001)
      assert.ok(pet.frame(at + 50, 1, false).crouch > 0)
      assert.ok(pet.frame(at + 185, 1, false).lift > 0)
    }
    assert.equal(pet.frame(910, 1, false).kind, '')
  }
  pet.release(89, 1000)
  pet.reset(1020)
  assert.equal(pet.frame(1020, 1, false).lift, 0)
})
