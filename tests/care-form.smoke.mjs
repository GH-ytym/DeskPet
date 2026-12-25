// Real Electron renderer -> preload -> main -> loopback HTTP. No external provider is used.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright-core'

const directory = mkdtempSync(join(tmpdir(), 'deskpet-care-'))
const requests = []
let release
const model = createServer(async (req, res) => {
  const chunks = []
  for await (const part of req) chunks.push(part)
  const body = JSON.parse(Buffer.concat(chunks))
  requests.push(body.messages)
  if (requests.length === 2) await new Promise((done) => (release = done))
  const result = {
    subjectLabel: '小雨',
    eventKind: '面试',
    dateText: '下周三',
    reminderText: '前一天晚上八点',
    uncertainties: [],
  }
  res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(result) } }] }))
})
// Never let a test profile connect to an unrelated local service.
model.on('upgrade', (_, socket) => socket.destroy())
let app
try {
  model.listen(0, '127.0.0.1')
  await once(model, 'listening')
  const port = model.address().port
  const env = {
    ...process.env,
    DESKPET_DATA: directory,
    DESKPET_SERVER: 'ws://127.0.0.1:' + port + '/world',
    CARE_MODEL: 'fixture',
    CARE_API_KEY: 'test-only',
    CARE_BASE_URL: 'http://127.0.0.1:' + port + '/v1',
  }
  delete env.ELECTRON_RUN_AS_NODE
  const packaged = process.env.PACKAGED === '1'
  app = await electron.launch({
    executablePath: packaged ? resolve('release/DeskPet/DeskPet.exe') : undefined,
    args: packaged ? [] : ['.'],
    env,
    timeout: 15000,
  })
  const page = await app.firstWindow()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(5500)
  await page.click('[data-do="tab:1"]')
  const action = page.locator('[data-do="model"]')
  const text = page.locator('#memory')
  const note = '个人日记，不要上传。'
  const fragment = '小雨下周三面试，前一天晚上八点提醒我'
  // The suggestion is local. Editing the source must invalidate machine-filled
  // times even across tab switches; a manually chosen time belongs to the user.
  await text.fill('明天晚上八点二十分散步')
  assert.match(await page.textContent('#time-hint'), /填入 .*20:20/)
  assert.equal(await page.inputValue('#due'), '')
  await page.click('[data-do="parse"]')
  assert.match(await page.inputValue('#due'), /T20:20$/)
  await page.click('[data-do="tab:2"]')
  await page.click('[data-do="tab:1"]')
  assert.match(await page.inputValue('#due'), /T20:20$/)
  await text.fill('改为明晚八点半')
  assert.equal(await page.inputValue('#due'), '')
  assert.equal(await page.textContent('#time-hint'), '本机提取时间')
  await text.fill('下周三答辩，前一天晚上八点提醒我')
  await page.click('[data-do="parse"]')
  assert.match(await page.inputValue('#event'), /^\d{4}-\d\d-\d\d$/)
  await page.click('[data-do="quick:1"]')
  const manual = await page.inputValue('#due')
  await text.fill('下周再定')
  assert.equal(await page.inputValue('#event'), '')
  assert.equal(await page.inputValue('#due'), manual)
  await page.fill('#due', '')
  assert.equal(requests.length, 0)
  await text.fill(note + fragment)
  await action.click()
  await page.getByText(/请先在备忘里选中/).waitFor()
  assert.equal(requests.length, 0)
  // Provide a deterministic cancel / allow decision only for this document.
  await page.evaluate(() => {
    window.previews = []
    window.confirm = (prompt) => {
      window.previews.push(prompt)
      return window.previews.length > 1
    }
  })
  async function choose() {
    await text.evaluate((element, start) => {
      element.focus()
      element.setSelectionRange(start, element.value.length)
    }, note.length)
    await action.click()
  }
  await choose()
  assert.equal(requests.length, 0)
  await choose()
  await page.getByText(/候选：小雨/).waitFor()
  for (const preview of await page.evaluate(() => window.previews)) {
    assert.ok(preview.endsWith(fragment))
    assert.ok(!preview.includes(note))
  }
  assert.equal(requests.length, 1)
  assert.deepEqual(
    requests[0].filter((x) => x.role === 'user'),
    [{ role: 'user', content: fragment }],
  )
  assert.ok(!JSON.stringify(requests[0]).includes(note))
  assert.match(await page.inputValue('#due'), /T20:00$/)
  assert.equal(
    (await page.evaluate(async () => (await window.desk.init()).local)).memories.length,
    0,
  )
  await choose()
  const until = Date.now() + 2000
  while (!release && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 30))
  assert.ok(release)
  await text.fill('改为明天，先私下确认')
  await page.click('[data-do="quick:0"]')
  const corrected = await page.inputValue('#due')
  release()
  await page.waitForTimeout(500)
  assert.equal(await page.inputValue('#due'), corrected)
  assert.equal(await page.textContent('#candidate'), '')
  await text.fill('复查提醒')
  assert.ok(await action.isDisabled())
  assert.equal(requests.length, 2)
  assert.deepEqual(errors, [])
  console.log(
    'PASS ' +
      (packaged ? 'packaged' : 'dist') +
      ': select + reject + approve, submitted fragment only, no autosave, stale return ignored, health local only',
  )
} finally {
  release?.()
  if (app) await app.close().catch(() => app.process().kill())
  model.closeAllConnections()
  model.close()
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 })
}
