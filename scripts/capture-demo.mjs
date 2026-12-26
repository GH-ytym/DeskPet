// Local demonstration only. Record this run's two Electron webContents, never the user's desktop.
import { _electron as electron } from 'playwright-core'
import { once } from 'node:events'
import { fork } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer } from 'node:net'
import assert from 'node:assert/strict'
import { renderDemo } from './render-demo.mjs'
import { filmPlay, filmJournal, renderTour } from './demo-tour.mjs'

const tour = process.argv.includes('--tour')

mkdirSync('.data', { recursive: true })
const dir = mkdtempSync(resolve('.data/demo-'))
console.log('Isolated demo:', dir)
const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
await once(listener, 'close')
const env = {
  ...process.env,
  DESKPET_SERVER: 'ws://127.0.0.1:' + port + '/world',
  HOST: '127.0.0.1',
  PORT: String(port),
  DATA_DIR: dir,
  DESKPET_DATA: dir,
}
for (const k of ['ELECTRON_RUN_AS_NODE', 'CARE_MODEL', 'CARE_BASE_URL', 'CARE_API_KEY'])
  delete env[k]
const source = process.env.PACKAGED !== '1'
const server = fork(source ? 'dist/server.cjs' : 'release/DeskPet/server.cjs', [], {
  env,
  windowsHide: true,
})
const apps = []
const errors = []
async function seat(id) {
  const app = await electron.launch({
    executablePath: source ? undefined : resolve('release/DeskPet/DeskPet.exe'),
    args: [
      ...(source ? ['.'] : []),
      '--profile=' + id,
      '--position=' + id,
      '--force-device-scale-factor=1',
    ],
    env,
    timeout: 18000,
  })
  apps.push(app)
  const p = await app.firstWindow({ timeout: 12000 })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(7000)
  await p.locator('#network:not(.off):not(:empty)').waitFor({ state: 'attached' })
  await p.locator('#pet[data-render=rig] canvas').waitFor()
  return p
}
function subscribe({ BrowserWindow }, { folder, side, crop = 250 }) {
  const win = BrowserWindow.getAllWindows()[0]
  const fs = process.getBuiltinModule('fs')
  const { width, height } = win.getContentBounds()
  if (width !== 560 || height < 480) throw Error('演示需要主屏可用尺寸至少 1120 × 480')
  let last = 0
  win.webContents.beginFrameSubscription(false, (img) => {
    const at = Date.now()
    if (at - last < 26) return
    last = at
    const { width: w, height: h } = img.getSize()
    const stage = img.crop({ x: 0, y: h - crop, width: w, height: crop })
    fs.writeFileSync(folder + '/' + side + '-' + at + '.png', stage.toPNG())
  })
  win.webContents.invalidate()
}
const press = (p, k) => p.locator('[data-do="' + k + '"]').click()
const record = {}
try {
  const [ok] = await Promise.race([
    once(server, 'message'),
    once(server, 'exit'),
    sleep(8000, [false], { ref: false }),
  ])
  assert.equal(ok, 'ready')
  if (tour && !source) {
    // Capture just the landing screen. Use a separate launcher profile so an
    // existing real session can never be focused or recorded.
    const starterEnv = { ...env }
    delete starterEnv.DESKPET_SERVER
    delete starterEnv.DESKPET_MANAGED_PROFILE
    const launch = await electron.launch({
      executablePath: resolve('release/DeskPet/DeskPet.exe'),
      env: starterEnv,
      args: ['--force-device-scale-factor=1'],
      timeout: 18000,
    })
    try {
      const page = await launch.firstWindow({ timeout: 10000 })
      await page.locator('#pair').waitFor({ timeout: 5000 })
      await page.screenshot({ path: join(dir, 'starter.png') })
    } finally {
      await launch.close()
    }
  }
  const a = await seat('a'),
    b = await seat('b')
  await press(a, 'pair')
  await press(b, 'pair')
  await press(a, 'invite')
  await b.fill('#join', await a.textContent('.code'))
  await press(b, 'join')
  assert.equal(await a.textContent('.check-words'), await b.textContent('.check-words'))
  await press(a, 'approve')
  for (const p of [a, b]) {
    await p.locator('#wish').waitFor()
    await p.click('#collapse')
  }
  if (tour) {
    await apps[0].evaluate(subscribe, { folder: dir, side: 'p', crop: 330 })
    record.play = await filmPlay(a)
    await apps[0].evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.endFrameSubscription(),
    )
  }
  await Promise.all(
    apps.map((app, i) => app.evaluate(subscribe, { folder: dir, side: i ? 'b' : 'a' })),
  )
  await sleep(500)
  const start = (record.start = Date.now())
  const at = async (ms) => sleep(Math.max(0, start + ms - Date.now()))
  const mark = (name) => {
    record[name] = Date.now() - start
    console.log(name, record[name])
  }
  await at(400)
  await a.click('#pet')
  await at(2800)
  await a.click('#ball', { force: true })
  mark('pass')
  await at(record.pass + 1100)
  const ball = await b.locator('#ball').boundingBox()
  if (ball && Date.now() - start - record.pass < 1530) {
    await b.mouse.click(ball.x + ball.width / 2, ball.y + ball.height / 2)
    mark('stop')
  }
  await b.locator('#pet').waitFor()
  await at(6000)
  const pet = await b.locator('#pet').boundingBox()
  assert.ok(pet)
  await b.mouse.click(pet.x + pet.width / 2, pet.y + pet.height / 2)
  await b.locator('#pet.happy').waitFor()
  mark('touch')
  await at(7350)
  await a.click('#focus')
  mark('focus')
  await at(8400)
  await b.hover('#share')
  await at(9550)
  await b.click('#share')
  mark('split')
  await b.locator('#crumb').waitFor()
  await b.mouse.move(1, 1)
  await a.locator('#pet.sleep').waitFor()
  await a.locator('#parcel').waitFor()
  assert.equal(await a.isVisible('#reveal'), false)
  mark('quiet')
  await at(14100)
  await a.click('#focus')
  await a.locator('#reveal').waitFor()
  mark('plate')
  await at(20700)
  await a.click('#reveal')
  await at(22400)
  await a.click('#wish')
  await at(24100)
  assert.equal(await b.locator('.moment-scene').count(), 0)
  await b.click('#wish')
  await Promise.all([a, b].map((p) => p.locator('.moment-scene').waitFor()))
  mark('moment')
  await at(30200)
  await Promise.all(
    apps.map((app) =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.endFrameSubscription(),
      ),
    ),
  )
  if (tour) await filmJournal(a, dir)
  assert.deepEqual(errors, [])
  console.log('Recorded events (ms):', record)
  writeFileSync(join(dir, 'timeline.json'), JSON.stringify(record, null, 2))
} finally {
  for (const app of apps) await app.close().catch(() => app.process().kill())
  if (server.connected) server.disconnect()
}
renderDemo(dir)
if (tour) renderTour(dir)
