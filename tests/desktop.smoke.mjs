import { _electron as electron } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync } from 'node:fs'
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
delete env.CARE_MODEL
delete env.CARE_API_KEY
function service() {
  const server = spawn(
    process.execPath,
    [process.env.PACKAGED === '1' ? 'release/DeskPet/server.cjs' : 'dist/server.cjs'],
    { env, windowsHide: true },
  )
  server.stderr.pipe(process.stderr)
  return server
}
let proc = service()
const apps = []
const renderErrors = []
const pause = (t) => new Promise((r) => setTimeout(r, t))
async function waitLocal(page, predicate) {
  const until = Date.now() + 8000
  while (Date.now() < until) {
    const local = await page.evaluate(async () => (await window.desk.init()).local)
    if (predicate(local)) return local
    await pause(100)
  }
  throw new Error('Timed out waiting for ' + predicate)
}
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
// CDP supplies renderer events but doesn't move the Windows mouse. For a drag,
// put the native hit-test probe over the intended starting point as well.
// Real IPC, timers, capture and world updates are left intact.
async function hoverForDrag(app, x, y) {
  return app.evaluateHandle(
    async ({ screen, BrowserWindow }, point) => {
      const original = screen.getCursorScreenPoint
      const win = BrowserWindow.getAllWindows()[0]
      let sampled = false
      screen.getCursorScreenPoint = () => {
        sampled = true
        return { x: win.getBounds().x + point.x, y: win.getBounds().y + point.y }
      }
      const deadline = Date.now() + 1500
      while (!sampled && Date.now() < deadline) await new Promise((done) => setTimeout(done, 10))
      if (!sampled) throw Error('native hit test did not run')
      return () => {
        screen.getCursorScreenPoint = original
      }
    },
    { x, y },
  )
}
const click = (p, k) => p.locator('[data-do="' + k + '"]').click()
try {
  await Promise.race([once(proc.stdout, 'data'), pause(3000)])
  const a = await launch('a')
  await a.locator('#pet[data-render="rig"] canvas').waitFor()
  await pause(400)
  await a.screenshot({ path: '.data/home.png', omitBackground: true })
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].webContents.send('panel', 'keyboard'),
  )
  await a.locator('#tab-0:focus').waitFor()
  await a.keyboard.press('End')
  await a.locator('#tab-3[aria-selected="true"]:focus').waitFor()
  await a.keyboard.press('ArrowLeft')
  await a.locator('#tab-2[aria-selected="true"]:focus').waitFor()
  await a.keyboard.press('Home')
  await a.keyboard.press('Escape')
  await a.locator('#panel').waitFor({ state: 'hidden' })
  await a.click('#house')
  await click(a, 'preview-moment')
  await a.getByText('本机预览 · 双星碰爪').waitFor()
  assert.equal(await a.locator('#wish').isVisible(), false)
  assert.equal(
    (await a.evaluate(async () => (await window.desk.init()).local.moments))?.length ?? 0,
    0,
  )
  await a.click('#house')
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
  for (const [page, action, label] of [
    [a, 'invite', 'A 窗'],
    [b, 'join', 'B 窗'],
  ]) {
    assert.equal(await page.textContent('#network'), '待配对')
    assert.ok((await page.textContent('#body')).includes(label))
    assert.equal(await page.locator('#body .primary').getAttribute('data-do'), action)
  }
  await a.screenshot({ path: '.data/trial-invite.png', omitBackground: true })
  await b.screenshot({ path: '.data/trial-join.png', omitBackground: true })
  await click(a, 'invite')
  const code = await a.locator('.code').textContent()
  assert.match(code, /^\d{8}$/)
  await b.fill('#join', code.slice(0, 4) + ' - ' + code.slice(4))
  // Saving a nickname requires a real reconnect. It must not send the pasted
  // code, erase it, or allow the other seat to see an obsolete nickname.
  for (const name of ['春禾', '阿禾']) {
    await b.fill('#name', name)
    if (name === '春禾') await b.press('#name', 'Enter')
    else await click(b, 'name')
    await b.waitForFunction(
      (name) =>
        document.querySelector('#name:enabled')?.value === name &&
        document.querySelector('#network')?.textContent === '待配对',
      name,
    )
    assert.equal(await b.inputValue('#join'), code)
    assert.equal(await a.locator('.check-words').count(), 0)
    assert.equal(await b.evaluate(async () => (await window.desk.init()).local.name), name)
  }
  await click(b, 'tab:1')
  await click(b, 'tab:3')
  assert.equal(await b.inputValue('#join'), code)
  await b.press('#join', 'Enter')
  const words = await a.locator('.check-words').textContent()
  assert.ok((await a.textContent('.ticket strong')).includes('阿禾'))
  assert.match(words, /^\p{Script=Han}{2} · \p{Script=Han}{2}$/u)
  assert.equal(await b.locator('.check-words').textContent(), words)
  await click(a, 'approve')
  await b.getByText('和小雨的小窝').waitFor()
  await a.getByText('和阿禾的小窝').waitFor()
  assert.equal(await a.locator('.sill [data-lit=true]').count(), 0)
  await a.screenshot({ path: '.data/paired.png', omitBackground: true })
  // Chasing a paper butterfly uses the local rig, not a network place or gift.
  await click(a, 'flutter')
  const flutter = a.locator('#butterfly')
  await flutter.waitFor()
  assert.equal(await b.locator('#butterfly').isVisible(), false)
  assert.equal(await b.locator('[data-do=flutter]').count(), 0)
  await flutter.click()
  await a.locator('.buds b').waitFor()
  await a.getByRole('button', { name: '扑第2只蝴蝶' }).waitFor()
  await a.click('#meadow-game')
  await a.click('#house')
  assert.equal(await a.locator('.sill [data-lit=true]').count(), 0)
  await click(a, 'wish')
  await pause(350)
  assert.equal(await b.locator('.moment-scene').count(), 0)
  assert.equal(
    (await a.evaluate(async () => (await window.desk.init()).local.moments))?.length ?? 0,
    0,
  )
  await b.click('#wish')
  await Promise.all([a.locator('.moment-scene').waitFor(), b.locator('.moment-scene').waitFor()])
  const stamp = async (page) => page.evaluate(async () => (await window.desk.init()).local.moments)
  const firstMatch = await stamp(a)
  assert.equal(firstMatch.length, 1)
  assert.deepEqual(await stamp(b), firstMatch)
  await pause(2750)
  await a.screenshot({ path: '.data/moment.png', omitBackground: true })
  await a.click('#focus')
  assert.equal(await a.locator('.moment-scene').count(), 0)
  await a.click('#focus')
  await a.click('#remember')
  await a.getByText('两颗星星碰了爪', { exact: false }).waitFor()
  await a.screenshot({ path: '.data/moment-book.png', omitBackground: true })
  await a.locator('[data-do^="replay:"]').click()
  await a.locator('.moment-scene').waitFor()
  await b.click('#remember')
  await b.getByText('关于这个片段').click()
  await click(b, 'clear-moments')
  await waitLocal(b, (s) => s.moments?.length === 0)
  await b.click('#collapse')
  assert.equal(await b.locator('.moment-scene').count(), 0)
  assert.deepEqual(await stamp(a), firstMatch)
  // The renderer measures the last 80 ms of pointer samples. CDP round trips
  // under load must not accidentally turn this test's flick into a stationary drag.
  await a.locator('#ball').waitFor()
  const ball = await a.locator('#ball').boundingBox()
  const input = await a.context().newCDPSession(a)
  const origin = await hoverForDrag(apps[0], ball.x + 16, ball.y + 16)
  const start = Date.now() / 1000 - 0.055
  const mouse = (type, x, y, ms) =>
    input.send('Input.dispatchMouseEvent', {
      type,
      x: ball.x + x,
      y: ball.y + y,
      timestamp: start + ms / 1000,
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: type === 'mouseMoved' ? 0 : 1,
    })
  try {
    await mouse('mousePressed', 16, 16, 0)
    await mouse('mouseMoved', 40, 1, 16)
    await mouse('mouseMoved', 63, -14, 32)
    await mouse('mouseMoved', 87, -28, 48)
    await mouse('mouseReleased', 87, -28, 51)
  } finally {
    await origin.evaluate((restore) => restore())
    await origin.dispose()
    await input.detach()
  }
  await b.locator('#pet').waitFor({ timeout: 4500 })
  await pause(1800)
  assert.equal(await a.locator('#pet').isVisible(), false)
  // Return by tapping, then stop a moving ball with an actual pointer before it comes to rest.
  await b.click('#ball')
  await a.locator('#ball').waitFor()
  await pause(650)
  const moving = await a.locator('#ball').boundingBox()
  await a.mouse.click(moving.x + 18, moving.y + 18)
  await pause(140)
  const stopped = await a.locator('#ball').boundingBox()
  await pause(350)
  assert.ok(
    Math.abs((await a.locator('#ball').boundingBox()).x - stopped.x) < 1,
    'point-stop did not stick',
  )
  await a.locator('#pet').waitFor()
  await pause(1150)
  // Keep the real input sequence observable: cancellation and a rejected
  // placement must not be mistaken for delayed drawing of an accepted drag.
  await a.evaluate(() => {
    window.grabEvents = []
    for (const type of [
      'pointerdown',
      'pointermove',
      'gotpointercapture',
      'pointerup',
      'pointercancel',
      'lostpointercapture',
      'blur',
    ])
      window.addEventListener(
        type,
        (e) => {
          if (type === 'pointermove' && !e.buttons) return
          window.grabEvents.push([
            type,
            e.target.id,
            e.timeStamp,
            e.clientX,
            e.clientY,
            document.querySelector('#pet').className,
          ])
        },
        true,
      )
  })
  const actor = await a.locator('#pet').boundingBox()
  const anchor = await hoverForDrag(apps[0], actor.x + 56, actor.y + 45)
  await a.mouse.move(actor.x + 56, actor.y + 45)
  await a.mouse.down()
  await a.mouse.move(actor.x + 112, actor.y + 4, { steps: 4 })
  await a.mouse.up()
  await anchor.evaluate((restore) => restore())
  await anchor.dispose()
  await pause(400)
  const placed = await a.locator('#pet').boundingBox()
  if (!placed || placed.x <= actor.x + 30) {
    console.error({ actor, placed, trace: await a.evaluate(() => window.grabEvents) })
    throw Error('drag placement failed')
  }
  await a.click('#ball')
  await b.locator('#pet').waitFor()
  await pause(1800)
  await a.click('#focus')
  const firstGift = Date.now()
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
  await click(a, 'tab:0')
  assert.equal(await a.locator('.sill [data-lit=true]').count(), 1)
  await a.locator('.lamp-row button[data-hint*="收发 1 份"]').click()
  await a.locator('.day-replay').filter({ hasText: '收到 · 大的那半红薯' }).waitFor()
  await click(a, 'period')
  await click(a, 'care')
  await a.fill('#memory', '明天去看展')
  await a.locator('#date-options button').filter({ hasText: '20:00' }).click()
  assert.match(await a.inputValue('#due'), /T20:00/)
  await a.fill('#memory', '明天晚上8点面试')
  assert.equal(await a.inputValue('#due'), '')
  await click(a, 'parse')
  assert.match(await a.inputValue('#due'), /T20:00/)
  await click(a, 'save')
  await a.getByText('明天晚上8点面试').waitFor()
  await a.screenshot({ path: '.data/diary.png', omitBackground: true })
  // Change the source, verify it gets a fresh identity, then delete it without ever sending.
  await click(a, 'care')
  await a.fill('#memory', '明早九点体检')
  assert.equal(await a.isDisabled('#partner-care'), true)
  await click(a, 'parse')
  await click(a, 'save')
  const row = a.locator('.row').filter({ hasText: '明早九点体检' })
  const oldId = await row.locator('[data-do^="edit:"]').getAttribute('data-do')
  await click(a, oldId)
  await a.fill('#memory', '明早九点改期')
  await click(a, 'quick:0')
  await click(a, 'save')
  const changed = a.locator('.row').filter({ hasText: '明早九点改期' })
  assert.notEqual(await changed.locator('[data-do^="edit:"]').getAttribute('data-do'), oldId)
  await changed.locator('[data-do^="delete:"]').click()
  await waitLocal(a, (l) => l.memories.length === 1 && !l.pending && l.events.length === 1)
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
  assert.deepEqual(await stamp(a2), firstMatch)
  assert.equal(await a2.locator('.moment-scene').count(), 0)
  assert.deepEqual(await stamp(b), [])
  await a2.getByText('结束专注', { exact: true }).waitFor()
  assert.equal(await a2.locator('#reveal').isVisible(), false)
  await a2.click('#focus')
  await a2.click('#remember')
  await a2.getByText('明天晚上8点面试').waitFor()
  // Queue a real gift during focus. A disconnected inbox must not block a local reminder.
  await a2.click('#focus')
  await pause(Math.max(0, firstGift + 10600 - Date.now()))
  await b.click('#share')
  await waitLocal(a2, (l) => l.received?.length === 1 && !!l.plate && l.focus)
  await a2.click('#remember')
  await click(a2, 'care')
  await a2.fill('#memory', '起身活动一下')
  await click(a2, 'quick:0')
  const due = await a2.inputValue('#due')
  assert.ok(due)
  proc.kill()
  await a2.locator('#network.off').waitFor()
  await click(a2, 'log')
  await click(a2, 'care')
  assert.equal(await a2.inputValue('#memory'), '起身活动一下')
  assert.equal(await a2.inputValue('#due'), due)
  await a2.screenshot({ path: '.data/offline-care.png', omitBackground: true })
  await click(a2, 'save')
  await a2.getByText('起身活动一下').waitFor()
  const ring = await a2.evaluate((t) => new Date(t).getTime() + 1000, due)
  await a2.clock.setFixedTime(new Date(ring))
  await pause(1250)
  assert.equal(await a2.locator('#toast.due').isVisible(), false)
  await a2.click('#focus')
  await a2.locator('#toast.due').click()
  await a2.getByText('提醒：起身活动一下').waitFor()
  assert.equal(await a2.locator('[data-do^="gift:"]').count(), 0)
  await a2.getByText('稍后', { exact: true }).click()
  await a2.getByText('30 分钟后再提醒').waitFor()
  // Restore the very same service, not a mocked renderer. Existing plate is not overwritten.
  proc = service()
  await a2.locator('#network:not(.off)').waitFor({ state: 'attached' })
  await b.locator('#network:not(.off)').waitFor({ state: 'attached' })
  await a2.click('#remember')
  await click(a2, 'period')
  await a2.getByText('近七天的生活小结').waitFor()
  assert.equal(await a2.locator('.week-strip [role=listitem]').count(), 7)
  await click(a2, 'postcard')
  await a2.locator('#postcard img[src]').waitFor()
  await a2.screenshot({ path: '.data/postcard-preview.png', omitBackground: true })
  const postcard = resolve(dir, 'postcard.png')
  await apps.at(-1).evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, postcard)
  await click(a2, 'card-save')
  await a2.locator('#postcard small').filter({ hasText: '已保存到本机' }).waitFor()
  const png = readFileSync(postcard)
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), 1200)
  assert.equal(png.readUInt32BE(20), 800)
  assert.equal(
    await a2.evaluate(() => window.desk.exportPostcard(new Uint8Array(50), 'wrong-room')),
    false,
  )
  await click(a2, 'card-close')
  await click(a2, 'next')
  await a2.locator('#reveal').waitFor()
  await waitLocal(a2, (l) => l.events.filter((e) => e.text.startsWith('收到')).length === 2)
  await a2.click('#reveal')
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 2)
  tomorrow.setHours(10, 0, 0, 0)
  await a2.clock.setFixedTime(tomorrow)
  await a2.click('#remember')
  await click(a2, 'care')
  await a2.fill('#memory', '阿禾面试')
  await a2.check('#partner-care')
  await click(a2, 'quick:0')
  await click(a2, 'save')
  await a2.getByText('阿禾面试').waitFor()
  await a2.click('#focus')
  await a2.clock.setFixedTime(new Date(+tomorrow + 11 * 60000))
  await pause(1300)
  assert.equal(await a2.locator('#toast.due').isVisible(), false)
  await a2.click('#focus')
  await a2.click('#toast.due', { timeout: 12000 })
  await a2.getByText('为什么提醒我？').waitFor()
  await a2.screenshot({ path: '.data/suggestion.png', omitBackground: true })
  assert.equal(
    (await b.evaluate(async () => (await window.desk.init()).local.received))?.length || 0,
    0,
  )
  await a2.locator('[data-do^="gift:"]').dblclick()
  await b.locator('#reveal').waitFor()
  await waitLocal(a2, (l) => l.memories.some((m) => m.text === '阿禾面试' && m.done))
  const peer = await b.evaluate(async () => (await window.desk.init()).local)
  assert.equal(peer.plate.template, 'luck')
  assert.equal(peer.events.filter((x) => x.text.startsWith('收到')).length, 1)
  assert.ok(!JSON.stringify(peer).includes('阿禾面试'))
  await a2.click('#remember')
  const exportFile = resolve(dir, 'diary.txt')
  await apps.at(-1).evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, exportFile)
  await click(a2, 'export')
  await a2.getByText('已导出收发片段，不含备忘').waitFor()
  const diary = readFileSync(exportFile, 'utf8')
  assert.ok(diary.includes('送出 · 星结好运'))
  assert.doesNotMatch(diary, /阿禾面试|起身活动|明天晚上/)
  await click(a2, 'tab:3')
  await click(a2, 'leave')
  await click(a2, 'leave')
  await a2.locator('[data-do="invite"]').waitFor()
  await waitLocal(b, (l) => !l.room)
  const after = await a2.evaluate(async () => (await window.desk.init()).local)
  assert.ok(!after.lastMomentId && !after.moments.length)
  assert.ok(!after.plate && !after.events.length && !after.pending && !after.share)
  assert.ok(after.memories.every((x) => x.done && !x.partnerCare))
  assert.deepEqual(renderErrors, [])
  console.log(
    'PASS: 2 Electron windows / rename reconnect + draft / pairing / mutual wish + local replay / throw + tap + stop / drag / focus / delivery / offline + reconnect / consent / unlink',
  )
} finally {
  for (const app of apps) await app.close().catch(() => app.process().kill())
  proc.kill()
}
