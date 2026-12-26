// Real stage renderer and pointer events; no desktop profile, model or network.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, mkdirSync } from 'node:fs'

mkdirSync('.data', { recursive: true })
const dir = mkdtempSync(resolve('.data/play-'))
console.log(dir)
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 560, height: 680 } })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route(/^https?:/, (r) => r.abort())
  await page.addInitScript(() => {
    let events
    window.test = { sent: [], zones: [], saves: 0 }
    // At window bubble phase the stage must already have notified the main
    // process, even if requestAnimationFrame hasn't run yet.
    window.addEventListener('pointerdown', (event) => {
      if (['pet', 'ball', 'butterfly'].includes(event.target.closest('#pet,#ball,#butterfly')?.id))
        window.test.pressed = window.test.lock
    })
    window.desk = {
      async init() {
        return {
          local: { name: '晴晴', memories: [], events: [], seen: [], focus: false, share: false },
          profile: 'a',
          endpoint: '',
          ai: false,
        }
      },
      start() {
        events({ type: 'sync', now: Date.now(), view: null })
      },
      events(fn) {
        events = fn
      },
      onPanel() {},
      visible(fn) {
        window.test.show = fn
      },
      edit() {},
      async save() {
        window.test.saves++
      },
      submit(a) {
        window.test.sent.push(a.kind)
      },
      hit(rects, lock) {
        window.test.zones = rects
        window.test.lock = lock
      },
    }
  })
  await page.clock.install()
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  const pet = page.locator('#pet'),
    wing = page.locator('#butterfly'),
    bar = page.locator('#meadow-game')
  await page.locator('#pet[data-render="rig"] canvas').waitFor()
  const shot = (name) => page.screenshot({ path: join(dir, name + '.png'), omitBackground: true })
  const state = (k) => page.locator('#pet[data-play="' + k + '"]').waitFor()
  const centre = async (node) => {
    const { x, y, width, height } = await node.boundingBox()
    return [x + width / 2, y + height / 2]
  }
  const snapshot = () => page.evaluate(() => [window.test.sent, window.test.saves])
  const initial = await snapshot()
  await shot('home')
  await page.click('[data-do=flutter]')
  await wing.waitFor()
  const [x, y] = await centre(pet)
  for (let i = 1; i <= 3; i++) {
    await page.getByRole('button', { name: '扑第' + i + '只蝴蝶' }).waitFor()
    const [u, v] = await centre(wing)
    assert.ok(Math.abs(u - x) >= 100)
    await page.waitForFunction(
      ([x, y]) => window.test.zones.some(([l, t, r, b]) => l < x && r > x && t < y && b > y),
      [u, v],
    )
    await shot('ready-' + i)
    if (i === 2) {
      await page.mouse.move(u, v)
      await page.mouse.down()
      assert.equal(await page.evaluate(() => window.test.pressed), true)
      await page.waitForFunction(() => window.test.lock)
      await page.mouse.move(80, v - 32, { steps: 5 })
      const [a, b] = await centre(wing)
      assert.ok(Math.abs(a - 80) < 1 && b < v)
      await page.mouse.up()
      await page.waitForFunction(() => !window.test.lock)
    } else await wing.click()
    await state('pounce')
    await page.waitForTimeout(320)
    await shot('jump-' + i)
    await page.waitForFunction((i) => document.querySelectorAll('.buds b').length === i, i)
    await shot('petals-' + i)
  }
  await state('bloom')
  await shot('bloom')
  assert.deepEqual(await centre(pet), [x, y])
  await bar.click()
  await pet.click({ position: { x: 68, y: 45 } })
  await state('wave')
  await page.waitForTimeout(600)
  await pet.click({ position: { x: 65, y: 92 } })
  await state('hop')
  await page.waitForTimeout(315)
  await shot('hop')
  await page.waitForTimeout(750)
  for (const dx of [-31, 32, -31]) await page.mouse.move(x + dx, y - 18)
  await state('nuzzle')
  await page.waitForTimeout(460)
  await shot('nuzzle')
  for (const dx of [32, -31]) await page.mouse.move(x + dx, y - 18)
  await state('snuggle')
  await page.waitForTimeout(650)
  await shot('snuggle')
  await page.mouse.click(x, y, { clickCount: 3, delay: 50 })
  await state('spin')
  await page.waitForTimeout(450)
  await shot('spin')
  await page.waitForTimeout(1000)
  await page.mouse.move(x, y - 22)
  await page.mouse.down()
  assert.equal(await page.evaluate(() => window.test.pressed), true)
  await page.mouse.move(x - 3, y - 24)
  assert.equal(await pet.evaluate((e) => e.classList.contains('drag')), false)
  await page.mouse.move(x - 45, y - 95, { steps: 5 })
  await page.locator('#pet.drag').waitFor()
  await page.waitForTimeout(370)
  await shot('lifted')
  const lifted = await centre(pet)
  assert.ok(lifted[1] < y - 65)
  await page.mouse.up()
  await state('land')
  await page.waitForTimeout(920)
  assert.deepEqual(await centre(pet), [lifted[0], y])
  assert.deepEqual(await snapshot(), initial)
  const start = async () => {
    await pet.click({ button: 'right' })
    await wing.waitFor()
  }
  await start()
  const [u, v] = await centre(wing)
  await page.mouse.move(u, v)
  await page.mouse.down()
  await page.waitForFunction(() => window.test.lock)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !window.test.lock)
  await page.mouse.up()
  await bar.waitFor({ state: 'hidden' })
  await start()
  await page.clock.fastForward(21000)
  await wing.waitFor({ state: 'hidden' })
  await start()
  await page.evaluate(() => window.test.show(false))
  await page.evaluate(() => window.test.show(true))
  assert.equal(await wing.isVisible(), false)
  await start()
  await page.click('#focus')
  await bar.waitFor({ state: 'hidden' })
  await pet.click({ button: 'right' })
  assert.equal(await wing.isVisible(), false)
  await page.click('#focus')
  await page.setViewportSize({ width: 320, height: 540 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await start()
  const before = await centre(pet)
  await wing.click()
  await state('pounce')
  await page.waitForTimeout(300)
  assert.deepEqual(await centre(pet), before)
  await shot('still')
  await page.click('#ball')
  await bar.waitFor({ state: 'hidden' })
  assert.deepEqual(await page.evaluate(() => window.test.sent), [])
  assert.deepEqual(errors, [])
  console.log(
    'PASS: three catches / local gestures / exit / timer / focus / hide / reduced motion / ball interrupts',
  )
} finally {
  await browser.close()
}
