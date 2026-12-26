// A real unconfigured DeskPet.exe with disposable profiles. The private-network
// leg uses a synthetic adapter and maps its sockets to loopback only.
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { verifyProfiles } from './upgrade-fixture.mjs'
import { joinTarget } from '../scripts/launch-options.mjs'

const exe = resolve('release/DeskPet/DeskPet.exe')
mkdirSync('.data', { recursive: true })
const root = mkdtempSync(resolve('.data/启动器 测试-'))
console.log(root)
const busy = createServer((socket) => socket.destroy()).listen(0, '127.0.0.1')
await once(busy, 'listening')
const port = busy.address().port
const address = '192.168.44.5:' + port
const apps = []
async function start(label) {
  const dir = join(root, label)
  const env = {
    ...process.env,
    LOCALAPPDATA: join(dir, 'Local'),
    APPDATA: join(dir, 'Roaming'),
    DESKPET_DATA: join(dir, '档案'),
    PORT: String(port),
  }
  for (const key of Object.keys(env))
    if (
      /^(?:CARE_|ELECTRON_|NODE_OPTIONS|DESKPET_SERVER|DESKPET_MANAGED_PROFILE|DATA_DIR)/i.test(key)
    )
      delete env[key]
  for (const folder of [env.LOCALAPPDATA, env.APPDATA, env.DESKPET_DATA])
    mkdirSync(folder, { recursive: true })
  const app = await electron.launch({ executablePath: exe, args: [], env, timeout: 18000 })
  apps.push({ app, p: app.process() })
  const page = await app.firstWindow({ timeout: 10000 })
  page.setDefaultTimeout(8000)
  await page.locator('#pair').waitFor()
  assert.deepEqual(
    await page.evaluate(() => [
      typeof window.desk,
      typeof require,
      Object.keys(window.starter).sort(),
    ]),
    ['undefined', 'undefined', ['copy', 'info', 'launch']],
  )
  const prefs = await app.evaluate(({ BrowserWindow, clipboard }) => {
    const win = BrowserWindow.getAllWindows()[0]
    const prefs = win.webContents.getLastWebPreferences()
    const os = process.getBuiltinModule('os')
    const cp = process.getBuiltinModule('child_process')
    os.networkInterfaces = () => ({ Test: [{ address: '192.168.44.5', internal: false }] })
    clipboard.writeText = (text) => {
      globalThis.copied = text
    }
    globalThis.seats = []
    const raw = cp.spawn
    cp.spawn = (bin, args, options) => {
      // Observe real direct children; do not create a service on a real LAN.
      const env = { ...options.env }
      if (env.HOST === '192.168.44.5') env.HOST = '127.0.0.1'
      if (env.DESKPET_SERVER)
        env.DESKPET_SERVER = env.DESKPET_SERVER.replace('192.168.44.5', '127.0.0.1')
      const child = raw(bin, args, { ...options, env })
      if (args.some((v) => v.startsWith('--profile='))) globalThis.seats.push(child.pid)
      return child
    }
    return [prefs.sandbox, prefs.contextIsolation, prefs.nodeIntegration]
  })
  assert.deepEqual(prefs, [true, true, false])
  const closed = once(app.process(), 'exit')
  return { page, app, env, closed }
}
async function seats({ app }, count) {
  const pids = await app.evaluate(() => globalThis.seats)
  assert.equal(pids.length, count)
  return pids
}
// Before sending WM_CLOSE confirm both the binary and the local server
// connection belong to the specific child PID observed in this test.
function closeSeat(pid) {
  assert.ok(Number.isInteger(pid) && pid > 0)
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `
    $ErrorActionPreference='Stop'
    $seat=[Diagnostics.Process]::GetProcessById([int]$env:SEAT_ID)
    $watch=[Diagnostics.Stopwatch]::StartNew()
    do{
      Start-Sleep -Milliseconds 250
      $seat.Refresh()
      if($seat.HasExited -or $watch.Elapsed.TotalSeconds -gt 18){throw 'No connected seat'}
    }until($seat.MainWindowTitle -like '*Within Reach*' -and
      (Get-NetTCPConnection -State Established -RemoteAddress 127.0.0.1 -RemotePort $env:PORT -OwningProcess $seat.Id -ErrorAction SilentlyContinue))
    if($seat.Path -ne $env:SEAT_BIN -or !$seat.CloseMainWindow() -or !$seat.WaitForExit(9000) -or $seat.ExitCode){throw 'Could not close seat'}
  `,
    ],
    {
      windowsHide: true,
      timeout: 32000,
      env: { ...process.env, PORT: String(port), SEAT_ID: String(pid), SEAT_BIN: exe },
    },
  )
}
const healthy = async () =>
  assert.equal(
    await (
      await fetch('http://127.0.0.1:' + port + '/health', { signal: AbortSignal.timeout(2500) })
    ).text(),
    'within-reach/1',
  )
async function exited(session) {
  const [code] = await Promise.race([session.closed, wait(10000, [-1], { ref: false })])
  assert.equal(code, 0)
}
try {
  const pair = await start('trial')
  const previous = process.argv.find((arg) => arg.startsWith('--previous='))?.slice(11)
  const room = previous ? await verifyProfiles(previous, pair.env) : null
  const { page } = pair
  await page.screenshot({ path: join(root, 'starter.png') })
  await page.click('#join')
  await page.fill('#endpoint', 'ws://example.org/world')
  await page.press('#endpoint', 'Enter')
  await page.locator('#error:not(:empty)').waitFor()
  await seats(pair, 0)
  await page.keyboard.press('Escape')
  await page.click('#pair')
  await page.locator('#error').filter({ hasText: '端口' }).waitFor()
  await seats(pair, 0)
  busy.close()
  await once(busy, 'close')
  await Promise.all([page.waitForEvent('close'), page.click('#pair')])
  const [one, two] = await seats(pair, 2)
  closeSeat(one)
  await healthy()
  closeSeat(two)
  await exited(pair)
  for (const profile of ['a', 'b'])
    assert.ok(existsSync(join(pair.env.DESKPET_DATA, profile, 'deskpet.bin')))
  assert.ok(existsSync(join(pair.env.LOCALAPPDATA, 'WithinReach/trial-server/world.sqlite')))
  console.log(
    'PASS: starter sandbox / invalid address / occupied port / retry / two native seats / last exit',
  )
  if (previous) {
    await verifyProfiles('release/DeskPet', pair.env, room)
    console.log('PASS: previous bundle pairing and private reminder survived GUI trial and reopen')
  }
  const host = await start('host')
  await host.page.click('#host')
  await host.page.locator('#network:enabled').waitFor()
  assert.equal(await host.page.isDisabled('#create'), true)
  await host.page.check('#trust')
  await host.page.click('#create')
  await host.page.locator('#ready').waitFor()
  assert.equal(await host.page.inputValue('#address'), address)
  await host.page.click('#copy')
  await host.page.locator('#status:not(:empty)').waitFor()
  assert.equal(await host.app.evaluate(() => globalThis.copied), address)
  await host.page.close()
  await healthy()
  const guest = await start('guest')
  await guest.page.click('#join')
  await guest.page.fill('#endpoint', address)
  // The form launches on keydown and disposes its window before keyup.
  const joined = guest.page.waitForEvent('close')
  await guest.page.keyboard.down('Enter').catch((error) => {
    if (!guest.page.isClosed()) throw error
  })
  await joined
  closeSeat((await seats(guest, 1))[0])
  await exited(guest)
  await healthy()
  closeSeat((await seats(host, 1))[0])
  await exited(host)
  assert.ok(existsSync(join(host.env.LOCALAPPDATA, 'WithinReach/lan-server/world.sqlite')))
  assert.ok(existsSync(join(host.env.DESKPET_DATA, 'lan-host', 'deskpet.bin')))
  assert.ok(existsSync(join(guest.env.DESKPET_DATA, joinTarget(address).profile, 'deskpet.bin')))
  console.log(
    'PASS: host consent / address copy (intercepted) / close card / join / profile continuity / loopback only',
  )
} finally {
  if (busy.listening) busy.close()
  for (const { app, p } of apps.reverse()) {
    if (p.exitCode === null && !p.signalCode) await app.close().catch(() => p.kill())
  }
}
