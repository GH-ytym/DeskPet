// Opt-in only. Synthetic samples; no access to a user's real profile.
import { build } from 'esbuild'
import assert from 'node:assert/strict'
const { outputFiles } = await build({
  entryPoints: ['apps/desktop/src/main/model.ts'],
  bundle: true,
  write: false,
  format: 'esm',
})
const { extract } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const cases = [
  '小雨下周三面试，前一天晚上八点提醒我',
  '阿禾周五考试，前一天晚上九点提醒我',
  '她最近要出门',
]
let passed = 0
for (const text of cases) {
  const start = performance.now()
  try {
    const result = await extract(text)
    console.log(text, Math.round(performance.now() - start) + 'ms', result)
    if (
      text === cases[0] &&
      result.eventKind === '面试' &&
      result.dateText === '下周三' &&
      result.reminderText.includes('八点')
    )
      passed++
    if (
      text === cases[1] &&
      result.eventKind === '考试' &&
      result.dateText === '周五' &&
      result.reminderText.includes('九点')
    )
      passed++
    if (text === cases[2] && !result.dateText && !result.reminderText && !result.subjectLabel)
      passed++
  } catch (e) {
    console.log('manual fallback:', e.message.slice(0, 60))
  }
}
assert.equal(passed, 3, 'Need two distinct correct candidates and one unresolved subject/date')
