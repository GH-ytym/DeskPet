// Local WIN-01 regression, not a physical DPI / OS click-through / two-PC acceptance result.
// Run on Windows: node tests/window.smoke.mjs  (set PACKAGED=1 for release/DeskPet).
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright-core'
import { WebSocketServer } from 'ws'

const packaged = process.env.PACKAGED === '1'
const binary = packaged ? resolve('release/DeskPet/DeskPet.exe') : undefined

// Observe only this test process. The production timer still makes the native ignore/forward
// decisions. Its cursor getter reads a test point; the OS cursor is never moved.
function instrument({ BrowserWindow, ipcMain, screen }) {
  const [win] = BrowserWindow.getAllWindows()
  const state = { zones: [], locked: false, focuses: 0, ignore: null, forward: false }
  let point = { x: 4, y: 4 }
  screen.getCursorScreenPoint = () => {
    const { x, y } = win.getBounds()
    state.polled = true
    return { x: x + point.x, y: y + point.y }
  }
  const original = win.setIgnoreMouseEvents.bind(win)
  win.setIgnoreMouseEvents = (ignore, options) => {
    original(ignore, options)
    state.ignore = ignore
    state.forward = !!options?.forward
  }
  win.on('focus', () => state.focuses++)
  ipcMain.on('hit', (e, zones, locked) => {
    if (e.sender !== win.webContents) return
    state.zones = zones
    state.locked = locked
  })
  return {
    win,
    state,
    pointAt(p) {
      point = p
      state.polled = false
    },
    async wait(expected) {
      const deadline = Date.now() + 5000
      while (
        !Object.entries(expected).every(([k, v]) =>
          k === 'visible' ? win.isVisible() === v : state[k] === v,
        )
      ) {
        if (Date.now() > deadline)
          throw Error('Window state timeout: ' + JSON.stringify({ expected, state }))
        await new Promise((r) => setTimeout(r, 20))
      }
      if (state.focuses || win.isFocused() || win.isFocusable())
        throw Error('Native window took focus or became focusable')
    },
  }
}

async function checkWindow(page, probe, scale) {
  await probe.evaluate((p) => p.wait({ visible: true }))
  const prefs = await probe.evaluate((p) => p.win.webContents.getLastWebPreferences())
  assert.equal(prefs.nodeIntegration, false)
  assert.equal(prefs.contextIsolation, true)
  assert.equal(prefs.sandbox, true)
  assert.equal(prefs.webSecurity, true)
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined')
  assert.equal(await page.evaluate(() => devicePixelRatio), scale)
  await page.click('#collapse')
  await page.locator('#panel').waitFor({ state: 'hidden' })
  const alpha = await probe.evaluate(async (p) => {
    const rgba = (await p.win.capturePage()).toBitmap()
    return { corner: rgba[3], opaque: rgba.some((b, i) => i % 4 === 3 && b === 255) }
  })
  assert.deepEqual(
    alpha,
    { corner: 0, opaque: true },
    'expected transparent corner and visible content',
  )

  const house = await page.locator('#house').boundingBox()
  await probe.evaluate(
    (p, box) =>
      p.pointAt({ x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }),
    house,
  )
  await probe.evaluate((p) => p.wait({ polled: true, ignore: false, locked: false }))
  const { width, height } = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  // Exercise twenty transparent points outside the folded stage. The CDP click is
  // independent from native hit testing; we check both the IPC zones and native decision.
  for (let i = 0; i < 20; i++) {
    const pt = {
      x: Math.round((((i % 5) + 1) * width) / 6),
      y: Math.round(((Math.floor(i / 5) + 1) * (height - 220)) / 5),
    }
    await probe.evaluate(async (p, pt) => {
      const { x, y } = pt
      p.pointAt(pt)
      await p.wait({ polled: true, ignore: true, forward: true, locked: false })
      if (
        !p.state.zones.length ||
        p.state.zones.some(([l, t, r, b]) => x >= l && x < r && y >= t && y < b)
      )
        throw Error('Unexpected blank hit zone')
    }, pt)
    await page.mouse.click(pt.x, pt.y)
  }
  assert.equal(await page.isVisible('#panel'), false)
}

async function checkPointerCapture(page, probe) {
  await page.evaluate(() => {
    const pet = document.querySelector('#pet')
    window.lastPointer = {}
    window.dragEvents = []
    for (const type of [
      'pointerdown',
      'pointerup',
      'pointermove',
      'gotpointercapture',
      'lostpointercapture',
      'pointercancel',
      'blur',
    ])
      window.addEventListener(type, (e) => {
        if (type === 'pointerdown') window.dragEvents = []
        if (window.dragEvents.length < 32)
          window.dragEvents.push([
            e.type,
            e.target.id,
            e.timeStamp,
            e.buttons,
            e.pointerId,
            Math.round(e.clientX),
            Math.round(e.clientY),
            pet.hasPointerCapture(window.lastPointer.id),
          ])
      })
    pet.addEventListener('pointerdown', (e) => {
      window.lastPointer = { id: e.pointerId }
    })
    pet.addEventListener('pointerup', (e) => {
      window.lastPointer.outside = e.clientX < 0 || e.clientX >= innerWidth
    })
    pet.addEventListener('lostpointercapture', () => {
      window.lastPointer.lost = true
    })
  })
  const width = await page.evaluate(() => innerWidth)
  const press = async () => {
    const pet = await page.locator('#pet').boundingBox()
    const x = pet.x + pet.width / 2,
      y = pet.y + pet.height / 2
    // CDP does not move the real cursor. Simulate entering a live region
    // before pressing; after pickup, move the native probe onto blank space.
    await probe.evaluate(
      async (p, point) => {
        p.pointAt(point)
        await p.wait({ polled: true, ignore: false, locked: false })
      },
      { x, y },
    )
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 8, y - 8)
    await probe.evaluate(async (p) => {
      await p.wait({ locked: true, ignore: false })
      p.pointAt({ x: 4, y: 4 })
      await p.wait({ polled: true, locked: true, ignore: false })
    })
    assert.equal(
      await page.evaluate(() =>
        document.querySelector('#pet').hasPointerCapture(window.lastPointer.id),
      ),
      true,
    )
    return y
  }
  const released = async () => {
    await probe.evaluate((p) => p.wait({ locked: false, ignore: true, forward: true }))
    assert.equal(await page.isVisible('#pet.drag'), false)
    assert.equal(await page.evaluate(() => window.lastPointer.lost), true)
  }
  for (let i = 0; i < 10; i++) {
    const y = await press()
    await page.mouse.move(i % 2 ? width + 30 : -30, y, { steps: 3 })
    await page.mouse.up()
    await released()
    assert.equal(await page.evaluate(() => window.lastPointer.outside), true)
  }
  // Force Chromium to signal lostpointercapture while the button is still down.
  const y = await press()
  await page.evaluate(() =>
    document.querySelector('#pet').releasePointerCapture(window.lastPointer.id),
  )
  await page.mouse.move(width / 2, y)
  await released()
  await page.mouse.up()
}

async function run(scale) {
  const dir = mkdtempSync(join(tmpdir(), 'deskpet-window-'))
  const fixture = new WebSocketServer({ host: '127.0.0.1', port: 0, path: '/world' })
  let app, peer, child
  try {
    await once(fixture, 'listening')
    fixture.on('connection', (ws) => {
      peer = ws
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString())
        if (msg.kind === 'hello')
          ws.send(JSON.stringify({ type: 'sync', now: Date.now(), view: null }))
        if (msg.kind === 'ping')
          ws.send(JSON.stringify({ type: 'pong', now: Date.now(), sent: msg.sent }))
      })
    })
    const env = {
      ...process.env,
      DESKPET_DATA: dir,
      DESKPET_SERVER: 'ws://127.0.0.1:' + fixture.address().port + '/world',
    }
    for (const key of ['ELECTRON_RUN_AS_NODE', 'CARE_API_KEY', 'CARE_MODEL', 'CARE_BASE_URL'])
      delete env[key]
    app = await electron.launch({
      executablePath: binary,
      env,
      timeout: 18000,
      args: [
        ...(packaged ? [] : ['.']),
        '--profile=window-test',
        '--force-device-scale-factor=' + scale,
      ],
    })
    child = app.process()
    const page = await app.firstWindow({ timeout: 12000 })
    page.setDefaultTimeout(7000)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const probe = await app.evaluateHandle(instrument)
    await page.locator('#network:not(.off):not(:empty)').waitFor({ state: 'attached' })
    await checkWindow(page, probe, scale)
    try {
      await checkPointerCapture(page, probe)
    } catch (e) {
      console.log('Last drag events', await page.evaluate(() => window.dragEvents))
      throw e
    }

    // Feed a synthetic incoming gift through the real socket, not an injected DOM event.
    const now = Date.now()
    peer.send(
      JSON.stringify({
        type: 'sync',
        now,
        view: {
          room: 'test-room',
          side: 0,
          partner: '测试',
          mood: '',
          world: {
            rev: 0,
            pet: -0.39,
            ball: { x: -0.18, y: 0, vx: 0, vy: 0, at: 0 },
            trip: null,
            returnAt: 0,
            shares: [],
          },
          inbox: [
            {
              id: 'sample',
              from: 1,
              template: 'sweet',
              route: 'box',
              cut: 0,
              at: now - 3000,
              arrives: now - 50,
            },
          ],
        },
      }),
    )
    await page.locator('#reveal').waitFor()
    await probe.evaluate((p) => p.wait({ visible: true, locked: false }))
    await probe.evaluate((p) => p.win.hide())
    await probe.evaluate((p) => p.wait({ visible: false }))
    await page.locator('#reveal').waitFor({ state: 'hidden' })
    await probe.evaluate((p) => p.win.showInactive())
    await probe.evaluate((p) => p.wait({ visible: true }))
    await page.locator('#reveal').waitFor()
    assert.deepEqual(errors, [])
    const [[code]] = await Promise.all([
      once(child, 'exit', { signal: AbortSignal.timeout(10000) }),
      page.evaluate(() => {
        setTimeout(() => window.desk.quit(), 50)
      }),
    ])
    assert.equal(code, 0)
    console.log(
      'PASS local ' +
        (packaged ? 'packaged' : 'dist') +
        ' ' +
        scale * 100 +
        '%: transparent, sandboxed, 20 blank probes, 10 drag-outs, lost capture, fixture gift, no native focus, hide/show, quit',
    )
  } finally {
    if (child && child.exitCode === null && child.signalCode === null)
      await app.close().catch(() => child.kill())
    for (const ws of fixture.clients) ws.terminate()
    fixture.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
  }
}
if (process.platform !== 'win32') throw Error('This smoke test targets Windows.')
for (const scale of [1, 1.5]) await run(scale)
