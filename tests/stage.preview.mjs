// Local visual review: node tests/stage.preview.mjs (uses installed Edge in headless mode).
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { cpSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const dir = resolve('.data/stage-' + Date.now())
mkdirSync(dir, { recursive: true })
for (const name of ['index.html', 'style.css', 'panels.css', 'stage.css', 'moment-scene.css']) {
  cpSync('apps/desktop/src/renderer/' + name, dir + '/' + name)
}
cpSync('apps/desktop/assets/atlas', dir + '/atlas', { recursive: true })
await build({
  stdin: {
    contents: `
    import { stageControls, practice, receive, clearGift } from './apps/desktop/src/renderer/stage'
    import { fresh, perform, advance } from './packages/world/simulation'
    const world = fresh()
    const state = { now:10000, view:{ room:'r', side:0, world }, focus:false, connected:true, paired:true, visible:true, waiting:false }
    let gift
    window.desk = { hit(){} }
    window.scene = {
      state, clearGift, practice,
      resetBall() {
        Object.assign(world, fresh())
        state.paired = true
        state.view = {room:'r',side:0,world}
      },
      send() {
        gift = perform(world, 0, {kind:'send', template:'luck'}, 10000, 'out')
      },
      arrive(boxed) {
        state.now = 12500
        advance(world,state.now)
        state.view.side = boxed ? 0 : 1
        receive({...gift, id:boxed?'box':'pet', route:boxed?'box':'pet'})
      }
    }
    stageControls(() => state, a => perform(world,state.view.side,a,state.now,'test'), console.log)
  `,
    resolveDir: process.cwd(),
  },
  outfile: dir + '/renderer.js',
  bundle: true,
  loader: { '.glb': 'binary' },
})
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 560, height: 240 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install()
  await page.goto(pathToFileURL(dir + '/index.html').href)
  await page.locator('#pet[data-render="rig"] canvas').waitFor({ timeout: 7000 })
  const shot = async (name) => page.screenshot({ path: dir + '/' + name + '.png' })
  await page.evaluate(() => window.scene.send())
  for (const t of [90, 430, 760, 940, 1240, 1700]) {
    await page.evaluate((t) => (window.scene.state.now = 10000 + t), t)
    await page.waitForTimeout(90)
    await shot('send-' + t)
  }
  await page.evaluate(() => {
    window.scene.arrive(false)
    window.scene.state.focus = true
  })
  await page.locator('#parcel').waitFor()
  for (const id of ['#cargo', '#carried', '#reveal', '#crumb'])
    assert.equal(await page.locator(id).isVisible(), false)
  await shot('focus')
  await page.evaluate(() => (window.scene.state.focus = false))
  await page.locator('#reveal').waitFor()
  await page.waitForTimeout(820)
  await shot('plate')
  await page.waitForTimeout(1410)
  await shot('steam')
  await page.clock.fastForward(15000)
  await page.locator('#pet.present').waitFor({ timeout: 3000 })
  await page.clock.fastForward(2500)
  await page.locator('#pet.present').waitFor({ state: 'hidden', timeout: 3000 })
  await page.evaluate(() => {
    window.scene.state.visible = false
  })
  await page.locator('#reveal').waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    window.scene.state.visible = true
  })
  await page.locator('#reveal').waitFor()
  assert.equal(await page.locator('#reveal .vapor').evaluate((el) => el.style.opacity), '0')
  await page.locator('#reveal').click()
  await page.locator('#reveal').waitFor({ state: 'hidden' })
  await page.evaluate(() => window.scene.arrive(true))
  await page.locator('#parcel').waitFor()
  await page.waitForTimeout(360)
  await shot('unbox')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(500)
  await shot('quiet')
  assert.equal(await page.locator('#parcel').isVisible(), false)
  assert.equal(await page.locator('#reveal').isVisible(), true)
  await page.evaluate(() => {
    const { state, practice } = window.scene
    state.paired = false
    state.view = null
    practice()
  })
  await page.locator('#cargo').waitFor()
  await page.evaluate(() => {
    window.scene.state.paired = true
  })
  await page.clock.fastForward(2400)
  await page.locator('#cargo').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#reveal').isVisible(), false)
  for (const width of [560, 360]) {
    await page.setViewportSize({ width, height: 240 })
    await page.evaluate(() => window.scene.resetBall())
    await page.waitForFunction(() => {
      const r = document.querySelector('#ball').getBoundingClientRect()
      return Math.abs(r.left + r.width / 2 - 0.82 * innerWidth) < 1
    })
    const ball = await page.locator('#ball').boundingBox()
    await page.mouse.move(ball.x + 16, ball.y + 16)
    await page.mouse.down()
    await page.mouse.move(ball.x + 87, ball.y - 28, { steps: 3 })
    await page.mouse.up()
    const world = await page.evaluate(() => window.scene.state.view.world)
    assert.equal(world.trip?.kind, 'chase')
    assert.ok(Math.abs((world.ball.y * width) / 3 - 44) < 1)
  }
  assert.deepEqual(errors, [])
  console.log(dir)
} finally {
  await browser.close()
}
