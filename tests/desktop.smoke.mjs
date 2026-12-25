import { _electron as electron } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
const dir = resolve('.data/smoke-' + Date.now())
mkdirSync(dir, { recursive: true })
const port = Number(process.env.TEST_PORT || 42186)
const env = {
  ...process.env,
  DESKPET_DATA: dir,
  DATA_DIR: dir,
  PORT: String(port),
  DESKPET_SERVER: 'ws://127.0.0.1:' + port + '/world',
}
delete env.ELECTRON_RUN_AS_NODE
const proc = spawn(process.execPath, ['dist/server.cjs'], { env, windowsHide: true })
proc.stderr.pipe(process.stderr)
const apps = []
const renderErrors = []
const pause = (t) => new Promise((r) => setTimeout(r, t))
async function launch(id) {
  const binary = process.env.PACKAGED === '1' ? resolve('release/DeskPet/DeskPet.exe') : undefined
  const app = await electron.launch({
    executablePath: binary,
    args: [...(binary ? [] : ['.']), '--profile=' + id, '--position=' + id],
    env,
    timeout: 18000,
  })
  apps.push(app)
  app.process().stderr.on('data', (b) => console.log(id, b.toString().slice(0, 350)))
  const p = await app.firstWindow({ timeout: 12000 })
  p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => renderErrors.push(e.message))
  p.on('console', (msg) => {
    if (/THREE.WebGLProgram: Shader Error|VALIDATE_STATUS false|INVALID_OPERATION/.test(msg.text()))
      renderErrors.push(msg.text())
  })
  await p.locator('#network:not(.off):not(:empty)').waitFor({ state: 'attached' })
  return p
}
const click = (p, k) => p.locator('[data-do="' + k + '"]').click()
try {
  await Promise.race([once(proc.stdout, 'data'), pause(3000)])
  const a = await launch('a')
  await a.locator('#pet[data-render="rig"] canvas').waitFor()
  await pause(400)
  await a.screenshot({ path: '.data/home.png', omitBackground: true })
  await a.locator('#pet').click()
  await a.locator('#pet.happy').waitFor()
  await pause(460)
  await a.screenshot({ path: '.data/hello.png', omitBackground: true })
  await a.click('#focus')
  await a.locator('#pet.sleep').waitFor()
  await pause(980)
  await a.screenshot({ path: '.data/nap.png', omitBackground: true })
  await a.click('#focus')
  await a.click('#house')
  const b = await launch('b')
  await click(a, 'pair')
  await click(b, 'pair')
  await click(a, 'invite')
  const code = await a.locator('.code').textContent()
  await b.fill('#join', code)
  await click(b, 'join')
  await click(a, 'approve')
  await b.getByText('和 小雨 的小窝').waitFor()
  await a.getByText('和 阿禾 的小窝').waitFor()
  await a.screenshot({ path: '.data/paired.png', omitBackground: true })
  await a.locator('#collapse').click()
  await b.locator('#collapse').click()
  const ball = await a.locator('#ball').boundingBox()
  await a.mouse.move(ball.x + 16, ball.y + 16)
  await a.mouse.down()
  await a.mouse.move(ball.x + 87, ball.y - 28, { steps: 3 })
  await a.mouse.up()
  await b.locator('#pet').waitFor({ timeout: 4500 })
  await pause(1800)
  assert.equal(await a.locator('#pet').isVisible(), false)
  await a.click('#focus')
  await b.click('#share')
  await pause(2800)
  assert.equal(await a.locator('#reveal').isVisible(), false)
  assert.equal(await a.locator('#pet').isVisible(), true)
  await a.click('#focus')
  await a.locator('#reveal').waitFor()
  await pause(700)
  await a.screenshot({ path: '.data/delivery.png', omitBackground: true })
  await a.click('#remember')
  await a.getByText('收到 · 大的那半红薯').waitFor()
  await click(a, 'care')
  await a.fill('#memory', '明天晚上8点面试')
  await click(a, 'parse')
  assert.match(await a.inputValue('#due'), /T20:00/)
  await click(a, 'save')
  await a.getByText('明天晚上8点面试').waitFor()
  await a.screenshot({ path: '.data/diary.png', omitBackground: true })
  await click(a, 'tab:3')
  await a.check('#presence')
  await b.click('#house')
  await b
    .locator('.hero small')
    .filter({ hasText: /伏案时光|小憩时光|暂离/ })
    .waitFor()
  await a.uncheck('#presence')
  await b.locator('.hero small').filter({ hasText: '未共享状态' }).waitFor()
  await a.click('#collapse')
  await a.click('#focus')
  await apps[0].close()
  apps.shift()
  await pause(400)
  const a2 = await launch('a')
  await a2.getByText('结束专注', { exact: true }).waitFor()
  assert.equal(await a2.locator('#reveal').isVisible(), false)
  await a2.click('#focus')
  await a2.click('#remember')
  await a2.getByText('明天晚上8点面试').waitFor()
  assert.deepEqual(renderErrors, [])
  console.log('PASS: 2 Electron windows / pairing / throw / pet / focus / delivery / diary')
} finally {
  for (const app of apps) await app.close().catch(() => app.process().kill())
  proc.kill()
}
