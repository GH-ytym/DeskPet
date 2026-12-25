import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { once } from 'node:events'
async function load(name) {
  const { outputFiles } = await build({
    entryPoints: ['apps/desktop/src/main/' + name + '.ts'],
    bundle: true,
    write: false,
    format: 'esm',
  })
  return import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  )
}
const { eligible, canSuggest, actionable, dayKey, inferDue, eventDay } = await load('reminders')
const { extract, validateCandidate } = await load('model')
const ref = new Date(2026, 11, 25, 13)
const m = {
  id: 'private',
  room: 'r',
  text: '面试',
  due: +ref,
  done: false,
  offered: false,
  partnerCare: true,
}
test('event and reminder have independent dates; refuse conflicting, expired or corrected dates', () => {
  const t = '小雨下周三面试，前一天晚上八点提醒我'
  assert.equal(eventDay(t, ref), '2026-12-30')
  assert.equal(inferDue(t, ref), '2026-12-29T20:00')
  assert.equal(eventDay('1月1日面试，前一晚提醒我', ref), '2027-01-01')
  assert.equal(inferDue('明天九点改到周二八点', ref), '')
  assert.equal(inferDue('后天8点或9点', ref), '')
  assert.equal(inferDue('明天上午十点或后天', ref), '')
  assert.equal(inferDue('下周一面试', ref), '')
  assert.equal(actionable({ ...m, eventDate: '2026-12-25' }, +ref), false)
  assert.equal(actionable({ ...m, eventDate: '2026-12-26' }, +ref), true)
  assert.equal(dayKey(Date.UTC(2026, 11, 25, 16), 'Asia/Shanghai'), '2026-12-26')
})
test('care obeys focus, daily budget, quiet hours, snooze, room and explicit consent', () => {
  assert.equal(eligible([m], 'r', false, +ref), m)
  assert.equal(eligible([m], 'r', false, +ref, dayKey(+ref)), undefined)
  for (const hour of [0, 7, 8, 21, 22, 23]) {
    const time = +new Date(2026, 11, 25, hour)
    const item = { ...m, due: time }
    assert.equal(Boolean(eligible([item], 'r', false, time)), hour >= 8 && hour < 22)
    assert.ok(eligible([{ ...item, snoozed: true }], 'r', false, time, dayKey(time)))
    assert.equal(eligible([{ ...item, snoozed: true }], 'r', true, time), undefined)
    assert.ok(eligible([{ ...item, partnerCare: false }], 'r', false, time))
  }
  for (const change of [
    { room: 'other' },
    { done: true },
    { partnerCare: false },
    { text: '明天去复查' },
    { due: +ref + 1 },
  ])
    assert.equal(canSuggest({ ...m, ...change }, 'r', +ref), false)
  assert.equal(eligible([{ ...m, offered: true }], 'r', false, +ref), undefined)
})
const phrase = '小雨下周三面试，前一天晚上八点提醒我'
const valid = {
  subjectLabel: '小雨',
  eventKind: '面试',
  dateText: '下周三',
  reminderText: '前一天晚上八点',
  uncertainties: [],
}
test('model candidates must be original spans, not commands or fabricated names', () => {
  assert.deepEqual(validateCandidate(valid, phrase), valid)
  for (const bad of [
    null,
    {},
    [],
    { ...valid, send: true },
    { ...valid, eventKind: '立即发送' },
    { ...valid, dateText: '下周一' },
    { ...valid, subjectLabel: '小明' },
    { ...valid, uncertainties: 'no' },
  ])
    assert.throws(() => validateCandidate(bad, phrase))
})
test('real HTTP adapter: only the selected text; fail closed on health, invalid JSON and timeout', async (t) => {
  let calls = 0
  const server = createServer(async (req, res) => {
    calls++
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks))
    assert.equal(req.url, '/v1/chat/completions')
    assert.deepEqual(
      body.messages.filter((x) => x.role === 'user'),
      [{ role: 'user', content: phrase }],
    )
    if (calls === 3) return
    res.end(
      JSON.stringify({
        choices: [{ message: { content: calls === 1 ? JSON.stringify(valid) : 'invalid' } }],
      }),
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  Object.assign(process.env, {
    CARE_MODEL: 'test',
    CARE_API_KEY: 'placeholder',
    CARE_BASE_URL: 'http://127.0.0.1:' + server.address().port + '/v1',
  })
  for (const x of ['医院复查', '心理治疗', '手 术', '立即发送', ''])
    await assert.rejects(extract(x))
  assert.equal(calls, 0)
  assert.deepEqual(await extract(phrase), valid)
  await assert.rejects(extract(phrase))
  await assert.rejects(extract(phrase), { name: 'TimeoutError' })
  assert.equal(calls, 3)
})
