// Opt-in only. All inputs are synthetic, all time is real. Read the two test
// profiles for assertions, never inject a reminder, a result or a delivery.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const state = (page) => page.evaluate(async () => (await window.desk.init()).local)
const localTime = (d) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

export async function prepareCare(a, b, dir) {
  const snap = async (name) => {
    await a.mouse.move(1, 1)
    await sleep(240)
    await a.screenshot({ path: join(dir, name + '.png'), omitBackground: true })
  }
  await a.locator('.moment-scene').waitFor({ state: 'hidden' })
  await a.click('#house')
  await a.click('#tab-1')
  const phrase = '阿禾下周三面试，前一天晚上八点提醒我'
  const prefix = '给自己的便签：'
  await a.fill('#memory', prefix + phrase)
  await a.locator('#memory').evaluate(
    (field, { prefix, phrase }) => {
      field.focus()
      field.setSelectionRange(prefix.length, field.value.length)
      // Electron's native confirmation isn't in the captured webContents.
      // Automate a single, exact match, not an unconditional "approve".
      const original = window.confirm
      window.confirm = (text) => {
        window.confirm = original
        return text === '只向已配置的模型服务发送以下选中文字，是否继续？\n\n' + phrase
      }
    },
    { prefix, phrase },
  )
  await snap('selection')
  const begin = Date.now()
  await a.click('[data-do="model"]')
  await a
    .locator('#candidate')
    .filter({ hasText: /候选：|不可用/ })
    .waitFor()
  const elapsed = Date.now() - begin
  assert.match(await a.textContent('#candidate'), /候选：阿禾.*面试.*下周三.*八点.*请核对时间/)
  const inferred = new Date(await a.inputValue('#due'))
  assert.equal(inferred.getDay(), 2)
  assert.equal(inferred.getHours(), 20)
  assert.equal(inferred.getMinutes(), 0)
  inferred.setDate(inferred.getDate() + 1)
  const event = localTime(inferred).slice(0, 10)
  assert.equal(await a.inputValue('#event'), event)
  assert.equal((await state(a)).memories.length, 0)
  await snap('candidate')
  // Pick a near future minute through the same editable field as a user.
  // Do not change the computer clock, the app's wall clock, or the database.
  const due = new Date(Math.ceil((Date.now() + 12000) / 60000) * 60000)
  if (due.getHours() < 8 || due.getHours() >= 22)
    throw Error('请在 08:00–21:58 间录制，不绕过关怀静默时段。')
  await a.fill('#due', localTime(due))
  await a.check('#partner-care')
  await a.locator('[data-do="save"]').scrollIntoViewIfNeeded()
  await snap('review')
  await a.click('[data-do="save"]')
  await a.locator('.memo').waitFor()
  const before = await state(a)
  assert.equal(before.memories.length, 1)
  const item = before.memories[0]
  assert.ok(item.partnerCare && !item.done && item.eventDate === event && item.due === +due)
  await a.click('#collapse')
  console.log('Local model:', elapsed + 'ms; real reminder due:', localTime(due))
  await a.locator('#toast.due').waitFor({ timeout: 85000 })
  const offered = Date.now()
  assert.ok(offered >= +due)
  await a.click('#toast.due')
  await a.locator('.status summary').click()
  const submit = a.locator('[data-do^="gift:"]')
  assert.equal(await submit.textContent(), '送星结好运给 阿禾')
  await snap('suggestion')
  const sender = await state(a),
    recipient = await state(b)
  assert.ok(!sender.pending && sender.memories[0].offered && !sender.memories[0].done)
  assert.ok(!recipient.plate && !recipient.received?.length && !recipient.memories.length)
  assert.equal(sender.events.filter((x) => x.text.startsWith('送出')).length, 0)
  return { elapsed, due: +due, offered }
}

export async function filmReturn(a, b, prepared) {
  await a.locator('[data-do^="gift:"]').click()
  const confirm = Date.now()
  await a.locator('#panel').waitFor({ state: 'hidden' })
  // The frame subscription is already active. Cut after the panel folds,
  // not on a frame with the bottom of the form above the stage.
  await sleep(110)
  const start = Date.now()
  const record = { ...prepared, start, confirm }
  const at = (ms) => sleep(Math.max(0, start + ms - Date.now()))
  const mark = (key) => (record[key] = Date.now() - start)
  await b.locator('#reveal[title="收下星结好运"]').waitFor()
  mark('luck')
  const received = await state(b)
  assert.equal(received.plate.route, 'pet')
  assert.equal(received.plate.template, 'luck')
  assert.doesNotMatch(JSON.stringify(received), /面试|便签|下周三|提醒我/)
  assert.equal(received.events.filter((x) => x.text.startsWith('收到')).length, 1)
  const sent = await state(a)
  assert.ok(sent.memories[0].done && !sent.pending)
  await at(5400)
  await b.click('#reveal')
  await at(6200)
  await b.click('#ball', { force: true })
  mark('pass')
  await b.mouse.move(1, 1)
  await a.locator('#pet').waitFor()
  await b.locator('#pet').waitFor({ state: 'hidden' })
  mark('home')
  await at(10000)
  await b.click('#share')
  mark('box')
  await b.mouse.move(1, 1)
  await b.locator('#cargo .box').waitFor()
  await a.locator('#reveal').waitFor()
  mark('received')
  assert.equal((await state(a)).plate.route, 'box')
  assert.ok((await a.isVisible('#pet')) && !(await b.isVisible('#pet')))
  await at(16300)
  return record
}
