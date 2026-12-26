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
    import { icon } from './apps/desktop/src/renderer/art'
    import { fresh, perform, advance } from './packages/world/simulation'
    const world = fresh()
    const state = { now:10000, view:{ room:'r', side:0, world }, focus:false, connected:true, paired:true, visible:true, waiting:false }
    let gift
    window.desk = { hit(){} }
    document.getElementById('share').innerHTML = icon('yam') + '<span>大的给对方</span>'
    window.scene = {
      state, clearGift, practice,
      resetBall() {
        Object.assign(world, fresh())
        state.paired = true
        state.view = {room:'r',side:0,world}
      },
      send(template='luck',cut=0) {
        world.rev = cut
        gift = perform(world, 0, {kind:'send', template}, 10000, 'out')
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
  assert.equal(await page.locator('html[data-props="fallback"]').count(), 0)
  const shot = async (name) => page.screenshot({ path: dir + '/' + name + '.png' })
  // Recompose the two live CSS masks in the original 80 DIP sprite frame.
  // Half a pixel of shared boundary is fine, but there must be no pinholes.
  const checkCuts = async () => {
    const coverage = await page.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d')
      const shapes = ['#cargo .portion', '#crumb .portion'].map((selector) => {
        const node = document.querySelector(selector)
        const path = new Path2D()
        const polygon = getComputedStyle(node).clipPath
        const points = [...polygon.matchAll(/([\d.]+)% ([\d.]+)%/g)]
        for (const [, x, y] of points) path.lineTo(Number(x) * 0.8, Number(y) * 0.8)
        path.closePath()
        return path
      })
      let gaps = 0,
        shared = 0
      for (let x = 0.5; x < 80; x++)
        for (let y = 0.5; y < 80; y++) {
          const count = shapes.filter((p) => ctx.isPointInPath(p, x, y)).length
          if (count === 0) gaps++
          if (count === 2) shared++
        }
      return { gaps, shared }
    })
    assert.equal(coverage.gaps, 0)
    assert.ok(coverage.shared <= 80)
  }
  await page.evaluate(() => window.scene.send())
  await page.locator('#cargo .portion').waitFor()
  await checkCuts()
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
  // Block the real atlas request, not the error handler. Keep all the actual
  // renderer resources and event handlers, including the original CSP.
  let blocked = 0
  await page.setViewportSize({ width: 560, height: 240 })
  await page.route('**/atlas/props.png', (route) => {
    blocked++
    return route.abort('failed')
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(pathToFileURL(dir + '/index.html').href)
  assert.ok(blocked > 0)
  await page.locator('html[data-props="fallback"]').waitFor({ state: 'attached', timeout: 3000 })
  await page.locator('#pet[data-render="rig"] canvas').waitFor({ timeout: 7000 })
  const vectorVisible = async (selector, pseudo = null) => {
    const n = page.locator(selector)
    await n.waitFor({ timeout: 3000 })
    const url = await n.evaluate(
      (el, pseudo) => getComputedStyle(el, pseudo).backgroundImage,
      pseudo,
    )
    assert.match(url, /^url\("data:image\/svg\+xml,/)
  }
  await vectorVisible('#ball', '::before')
  await vectorVisible('#nest')
  // The toolbar now uses an inline line icon, independent of atlas availability.
  const share = page.locator('#share svg')
  await share.waitFor({ timeout: 3000 })
  assert.ok(await share.locator('path').evaluate((node) => node.getTotalLength() > 20))
  await shot('fallback-ready')
  await page.locator('#ball').click()
  assert.equal(await page.evaluate(() => window.scene.state.view.world.trip?.kind), 'chase')
  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    const name = reduced ? 'fallback-reduced-' : 'fallback-'
    await page.evaluate((low) => {
      window.scene.resetBall()
      window.scene.send(low ? 'sweet' : 'luck', 1)
      window.scene.state.now = 10430
    }, reduced)
    await vectorVisible('#cargo .portion')
    await vectorVisible('#crumb .portion.small')
    await checkCuts()
    await shot(name + 'split')
    await page.evaluate(() => {
      window.scene.arrive(false)
      window.scene.state.focus = true
    })
    await vectorVisible('#parcel .lid')
    assert.equal(await page.locator('#reveal').isVisible(), false)
    await shot(name + 'focus')
    await page.evaluate(() => (window.scene.state.focus = false))
    await vectorVisible('#reveal .portion')
    if (!reduced) await page.waitForTimeout(1250)
    await shot(name + 'plate')
    await page.getByRole('button', { name: reduced ? '收下大的那半红薯' : '收下星结好运' }).click()
    await page.locator('#reveal').waitFor({ state: 'hidden' })
  }
  assert.deepEqual(errors, [])
  console.log(dir)
} finally {
  await browser.close()
}
