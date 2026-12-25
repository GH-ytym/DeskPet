import { build } from 'esbuild'
import test from 'node:test'
import assert from 'node:assert/strict'
const { outputFiles } = await build({
  entryPoints: ['apps/desktop/src/renderer/diary-summary.ts'],
  write: false,
  bundle: true,
  format: 'esm',
})
const { diarySummary, landscapePhase } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('weekly postcard has only current-room counts, includes the first midnight, excludes future events', () => {
  const now = +new Date(2027, 0, 3, 12)
  const entry = (at, text = '收到 · 大的那半红薯', room = 'now') => ({ at, text, room })
  const start = +new Date(2026, 11, 28)
  const local = {
    room: 'now',
    name: '不要显示',
    memories: [{ text: '隐私' }],
    moments: [{ at: now }],
    events: [
      entry(start),
      entry(start - 1),
      entry(now + 1),
      entry(now, '收到', 'old'),
      entry(now, '送出 · 星结好运'),
      entry(now),
    ],
  }
  const week = diarySummary(local, true, now)
  assert.deepEqual(week.stats, { sent: 1, received: 2, days: 2 })
  assert.deepEqual(
    week.days.map((d) => d.sent + d.received),
    [1, 0, 0, 0, 0, 0, 2],
  )
  assert.equal(week.days[0].key, '2026-12-28')
  assert.deepEqual(diarySummary(local, false, now).stats, { sent: 1, received: 1, days: 1 })
  assert.deepEqual(diarySummary({ ...local, room: '' }, true, now).stats, {
    sent: 0,
    received: 0,
    days: 0,
  })
})
test('valley lighting follows local boundaries', () => {
  assert.deepEqual(
    [0, 5, 6, 16, 17, 19, 20, 23].map((h) => landscapePhase(new Date(2026, 1, 1, h))),
    ['night', 'night', 'day', 'day', 'dusk', 'dusk', 'night', 'night'],
  )
})
