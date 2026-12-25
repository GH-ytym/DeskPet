import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkRecord } from '../scripts/device-check.mjs'

const template = readFileSync(new URL('../docs/device-acceptance.md', import.meta.url), 'utf8')

// Synthetic parser boundary values only. Nothing here launches an app or exports a report.
const synthetic = template
  .replace('实机：未确认', '实机：两台独立 Windows 电脑')
  .replace('录像：未确认', '录像：同框 60 fps')
  .replaceAll('：待填', '：fixture')
  .replace(/^\|\s*(\d\d)\s*\|.*$/gm, '| $1 | 80 | 9 | 9 | 119.9 | 0/0/0 | fixture |')
  .replace(/\|\s*未测\s*\|\s*\|$/gm, '| 通过 | fixture |')

test('device record checker does not treat a blank form, local trial or missing evidence as a run', () => {
  for (const input of [
    template,
    synthetic.replace('环境：fixture', '环境：Trial.cmd'),
    synthetic.replace('实机：两台独立 Windows 电脑', '实机：同机双开'),
    synthetic.replace('录像：同框 60 fps', '录像：两段录像'),
    synthetic.replace('通过 | fixture', '通过 | '),
    synthetic.replace('通过 | fixture', '失败 | fixture'),
    synthetic.replace('| 01 |', '| 02 |'),
    synthetic.replace('| 9 | 9 |', '|  | 9 |'),
  ])
    assert.ok(checkRecord(input).issues.length)
})
test('device record thresholds are strict for 120 s, 80 ms, 19/20 and fault counts', () => {
  const oneLate = synthetic.replace('| 9 | 9 |', '| 10 | 9 |')
  assert.deepEqual(checkRecord(oneLate), { issues: [], good: 19, measured: 20, optional: [] })
  for (const input of [
    oneLate.replace('| 9 | 9 |', '| 10 | 9 |'),
    synthetic.replace('119.9', '120'),
    synthetic.replace('| 80 |', '| 80.1 |'),
    synthetic.replace('| 0/0/0 |', '| 0/0/1 |'),
  ])
    assert.ok(checkRecord(input).issues.length)
  const baseOnly = synthetic.replace(/^(\|\s*AI-01\s*\|.*?)通过 \| fixture/gm, '$1未测 | ')
  assert.deepEqual(checkRecord(baseOnly).optional, ['AI-01'])
})
