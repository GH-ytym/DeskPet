// Isolated visual fixture, not a public server. Uses locally installed Edge.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { mkdirSync, cpSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const dir = resolve('.data/moment-' + Date.now())
mkdirSync(dir, { recursive: true })
for (const name of ['style.css', 'panels.css', 'stage.css', 'moment-scene.css'])
  cpSync('apps/desktop/src/renderer/' + name, dir + '/' + name)
cpSync('apps/desktop/assets/atlas', dir + '/atlas', { recursive: true })
writeFileSync(
  dir + '/index.html',
  `<!doctype html><meta charset="UTF-8">
<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="stage.css">
<link rel="stylesheet" href="moment-scene.css">
<button id="under">桌面</button><div id="stage">
<div id="nest"></div><div id="pet"></div><div id="ball"></div>
<div id="toolbar"><button>小窝</button><button id="share">大的给小雨</button><button>专注</button></div>
</div><script src="fixture.js"></script>`,
)
await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import { playMoment, clearMoment } from './apps/desktop/src/renderer/moment-scene'
    import { companion } from './apps/desktop/src/renderer/companion'
    const actor = document.getElementById('pet')
    companion(actor).then(pose => {
      document.querySelector('#under').focus()
      window.preview = (side,elapsed) => {
        actor.style.left = document.getElementById('nest').style.left = side ? '39%' : '61%'
        document.getElementById('ball').style.left = side ? '18%' : '82%'
        pose(side?-1:1,0,0,false,0,{glance:0,balance:0,bow:0,luck:false,sweep:0})
        playMoment(side,elapsed)
      }
      window.clearMoment = clearMoment
    })
  `,
  },
  outfile: dir + '/fixture.js',
  bundle: true,
  loader: { '.glb': 'binary' },
})
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 560, height: 230 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(pathToFileURL(dir + '/index.html').href)
  await page.waitForFunction(() => !!window.preview)
  await page.evaluate(() => window.preview(0, 0))
  const scene = page.locator('.moment-scene')
  for (const t of [700, 1500, 2240, 3200]) {
    await scene.evaluate(
      (node, t) =>
        node.getAnimations({ subtree: true }).forEach((a) => {
          a.pause()
          a.currentTime = t
        }),
      t,
    )
    await page.screenshot({ path: dir + '/frame-' + t + '.png' })
  }
  for (const width of [560, 420, 320]) {
    await page.setViewportSize({ width, height: 230 })
    await page.evaluate(() => {
      document.body.style.background = '#2a3144'
      window.preview(1, 3050)
    })
    assert.equal(await scene.count(), 1)
    assert.equal(await page.evaluate(() => document.activeElement.id), 'under')
    assert.equal(
      await scene.evaluate((node) =>
        [...node.querySelectorAll('*')].every((n) => getComputedStyle(n).pointerEvents === 'none'),
      ),
      true,
    )
    const r = await scene.boundingBox()
    assert.ok(r.x >= 0 && r.x + r.width <= width && r.y + r.height <= 175)
    await page.screenshot({ path: dir + '/right-' + width + '.png' })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => window.preview(0))
  assert.equal(await scene.evaluate((node) => node.getAnimations({ subtree: true }).length), 0)
  await page.screenshot({ path: dir + '/reduced.png' })
  await page.evaluate(() => window.clearMoment())
  assert.equal(await scene.count(), 0)
  await page.evaluate(() => window.preview(1, 5500))
  assert.equal(await scene.count(), 0)
  await page.evaluate(() => window.preview(1, 5150))
  assert.equal(await scene.count(), 1)
  await scene.waitFor({ state: 'detached', timeout: 1200 })
  assert.deepEqual(errors, [])
  console.log(dir)
} finally {
  await browser.close()
}
