// Only a caller-supplied trusted Windows bundle, and only isolated test profiles.
// Use the same identities as Trial.cmd, not endpoint-scoped development profiles.
import { _electron as electron } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

export async function verifyProfiles(bundle, base, expectedRoom) {
  const reserve = createServer().listen(0, '127.0.0.1')
  await once(reserve, 'listening')
  const port = reserve.address().port
  reserve.close()
  await once(reserve, 'close')
  const env = {
    ...base,
    DATA_DIR: join(base.LOCALAPPDATA, 'WithinReach/trial-server'),
    PORT: String(port),
    HOST: '127.0.0.1',
    DESKPET_SERVER: 'ws://127.0.0.1:' + port + '/world',
    DESKPET_MANAGED_PROFILE: '1',
  }
  const exe = resolve(bundle, 'DeskPet.exe')
  const service = spawn(exe, ['server.cjs'], {
    cwd: resolve(bundle),
    windowsHide: true,
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  })
  const exit = once(service, 'exit')
  const apps = []
  async function seat(id) {
    const app = await electron.launch({
      executablePath: exe,
      args: ['--profile=' + id, '--position=' + id],
      env,
      timeout: 18000,
    })
    apps.push(app)
    const page = await app.firstWindow({ timeout: 12000 })
    page.setDefaultTimeout(8000)
    await page.locator('#network:not(.off):not(:empty)').waitFor({ state: 'attached' })
    return page
  }
  const press = (p, action) => p.locator('[data-do="' + action + '"]').click()
  const note = '明天晚上八点一起去散步'
  try {
    const [ready] = await Promise.race([
      once(service, 'message'),
      exit,
      wait(12000, [null], { ref: false }),
    ])
    assert.equal(ready, 'ready')
    const a = await seat('a'),
      b = await seat('b')
    if (!expectedRoom) {
      await press(a, 'pair')
      await press(b, 'pair')
      await press(a, 'invite')
      await b.fill('#join', await a.textContent('.code'))
      await press(b, 'join')
      assert.ok((await a.textContent('.check-words')) === (await b.textContent('.check-words')))
      await press(a, 'approve')
      await a.getByText('和阿禾的小窝').waitFor()
      await press(a, 'tab:1')
      await a.fill('#memory', note)
      await press(a, 'parse')
      await press(a, 'save')
    } else {
      await a.click('#remember')
    }
    await a.getByText(note).waitFor()
    for (const p of [a, b]) await p.locator('#wish').waitFor()
    const current = async (page) =>
      page.evaluate(async () => {
        const { local } = await window.desk.init()
        return { room: local.room, notes: local.memories.map((m) => m.text) }
      })
    const left = await current(a),
      right = await current(b)
    assert.ok(left.room && left.room === right.room)
    if (expectedRoom) assert.ok(left.room === expectedRoom, 'pairing changed across upgrade')
    assert.deepEqual(left.notes, [note])
    assert.deepEqual(right.notes, [])
    return left.room
  } finally {
    for (const app of apps) await app.close()
    if (service.connected) service.disconnect()
    if (
      service.exitCode === null &&
      (await Promise.race([exit, wait(5000, false, { ref: false })])) === false
    )
      service.kill()
  }
}
