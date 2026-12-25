// Opt-in: exercise the real desktop and a preinstalled, local-only Ollama model.
// Use freshly generated data and the app's normal selection, extraction and save paths.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { _electron as electron } from 'playwright-core'

mkdirSync('.data', { recursive: true })
const profile = mkdtempSync(resolve('.data/care-local-'))
const host = '127.0.0.1'
const reserve = createServer().listen(0, host)
await once(reserve, 'listening')
const address = host + ':' + reserve.address().port
reserve.close()
await once(reserve, 'close')
const origin = 'http://' + address
const model = 'qwen2.5:7b'
const env = { ...process.env }
for (const k of Object.keys(env)) {
  if (/^(?:CARE_|DESKPET_|OLLAMA_HOST|ELECTRON_RUN_AS_NODE|NODE_OPTIONS)/i.test(k)) delete env[k]
}
const ollama = spawn('ollama', ['serve'], {
  env: { ...env, OLLAMA_HOST: address, OLLAMA_NO_CLOUD: '1' },
  stdio: 'ignore',
  windowsHide: true,
})
let app,
  loaded = false,
  offline
const alive = () => ollama.exitCode === null && ollama.signalCode === null
async function keep(keep_alive) {
  const r = await fetch(origin + '/api/generate', {
    method: 'POST',
    body: JSON.stringify({ model, keep_alive }),
    signal: AbortSignal.timeout(60000),
  })
  assert.ok(r.ok, 'Could not load the preinstalled local model')
  await r.text()
}
try {
  await once(ollama, 'spawn')
  const until = Date.now() + 16000
  let models
  while (alive() && Date.now() < until) {
    await sleep(300)
    try {
      const r = await fetch(origin + '/api/tags', { signal: AbortSignal.timeout(1200) })
      if (r.ok) {
        models = (await r.json()).models
        break
      }
    } catch {}
  }
  assert.ok(
    alive() && models?.some((m) => m.name === model),
    'Local qwen2.5:7b is required; no downloads performed',
  )
  await keep('3m')
  loaded = true
  offline = createServer((socket) => socket.destroy()).listen(0, host)
  await once(offline, 'listening')
  const packaged = process.env.PACKAGED === '1'
  app = await electron.launch({
    executablePath: packaged ? resolve('release/DeskPet/DeskPet.exe') : undefined,
    args: packaged ? [] : ['.'],
    env: {
      ...env,
      DESKPET_SERVER: 'ws://' + host + ':' + offline.address().port + '/world',
      DESKPET_DATA: profile,
      CARE_MODEL: model,
      CARE_API_KEY: 'local-test-only',
      CARE_BASE_URL: origin + '/v1',
    },
    timeout: 18000,
  })
  const page = await app.firstWindow({ timeout: 12000 })
  page.setDefaultTimeout(6500)
  const click = (key) => page.locator('[data-do="' + key + '"]').click()
  await click('tab:1')
  const phrase = '小雨下周三面试，前一天晚上八点提醒我'
  const prefix = '个人日记，不要上传。'
  await page.fill('#memory', prefix + phrase)
  await page.locator('#memory').evaluate((el, start) => {
    el.focus()
    el.setSelectionRange(start, el.value.length)
    window.confirm = (prompt) => {
      window.confirmed = prompt
      return true
    }
  }, prefix.length)
  const start = performance.now()
  await click('model')
  await page.waitForFunction(
    () =>
      document.querySelector('#candidate').textContent.includes('候选：') ||
      document.querySelector('#candidate').textContent.includes('不可用'),
  )
  const elapsed = Math.round(performance.now() - start)
  const confirmed = await page.evaluate(() => window.confirmed)
  assert.ok(confirmed.endsWith(phrase) && !confirmed.includes(prefix))
  const hint = await page.textContent('#candidate')
  assert.match(hint, /小雨.*面试.*下周三.*八点.*请核对时间/)
  const due = await page.inputValue('#due'),
    eventDate = await page.inputValue('#event')
  const next = new Date(due)
  assert.equal(next.getDay(), 2)
  assert.equal(next.getHours(), 20)
  next.setDate(next.getDate() + 1)
  assert.equal(
    eventDate,
    [
      next.getFullYear(),
      String(next.getMonth() + 1).padStart(2, '0'),
      String(next.getDate()).padStart(2, '0'),
    ].join('-'),
  )
  const read = () => page.evaluate(async () => (await window.desk.init()).local)
  assert.equal((await read()).memories.length, 0)
  await page.screenshot({ path: '.data/local-candidate.png', omitBackground: true })
  await click('save')
  await page.locator('.memo').waitFor()
  const stored = await read()
  assert.equal(stored.memories.length, 1)
  assert.equal(stored.memories[0].text, prefix + phrase)
  assert.equal(stored.memories[0].due, +new Date(due))
  assert.ok(!stored.pending && !stored.events.length && !stored.memories[0].partnerCare)
  console.log(
    'PASS',
    packaged ? 'packaged' : 'dist',
    model,
    elapsed + 'ms: selected text → local model → Tuesday 20:00 → explicit save; no outgoing gift',
  )
} finally {
  if (app) await app.close().catch(() => app.process().kill())
  offline?.close()
  if (loaded && alive()) await keep(0).catch(() => {})
  if (alive()) ollama.kill()
}
