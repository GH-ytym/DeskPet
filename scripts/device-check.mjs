import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const base = [
  'WIN-01',
  'AUTH-01',
  'BALL-01',
  'BALL-02',
  'PET-01',
  'FOOD-01',
  'FOOD-02',
  'QUIET-01',
  'REC-01',
  'PRIV-01',
  'DEMO-01',
]
const filled = (s) => Boolean(s && !/^(?:待填|未确认|未测|无|[-—?]+)$/.test(s))
const decimal = (s) => /^\d+(?:\.\d+)?$/.test(s) && Number.isFinite(Number(s))
const count = (s) => /^\d+$/.test(s) && Number.isSafeInteger(Number(s))

// Only inspect the supplied text. Do not open evidence paths or discover devices.
export function checkRecord(markdown) {
  const issues = []
  const lines = markdown.split(/\r?\n/).map((s) => s.trim())
  const rows = lines
    .filter((s) => s.startsWith('|') && s.endsWith('|'))
    .map((s) =>
      s
        .slice(1, -1)
        .split('|')
        .map((v) => v.trim()),
    )
  for (const [key, expected] of [
    ['实机', '两台独立 Windows 电脑'],
    ['录像', '同框 60 fps'],
    ['版本'],
    ['日期'],
    ['环境'],
  ]) {
    const prefix = '- ' + key + '：'
    const values = lines
      .filter((s) => s.startsWith(prefix))
      .map((s) => s.slice(prefix.length).trim())
    if (values.length !== 1 || !filled(values[0]) || (expected && values[0] !== expected))
      issues.push(key + '未填写、重复或未确认')
    if (key === '环境' && /双开|同机|单机|Trial\.cmd|dev:pair/i.test(values[0]))
      issues.push('本机演练不能作为双机记录')
  }
  const rounds = rows.filter(([key]) => /^\d+$/.test(key))
  if (rounds.length !== 10) issues.push('应有且仅有 10 轮')
  let good = 0,
    measured = 0
  for (let n = 1; n <= 10; n++) {
    const id = String(n).padStart(2, '0')
    const row = rounds[n - 1]
    if (row?.length !== 7 || row[0] !== id) {
      issues.push('第 ' + id + ' 轮缺失、顺序或列数错误')
      continue
    }
    const [, rtt, ab, ba, seconds, errors, evidence] = row
    const bad = []
    if (!decimal(rtt) || +rtt > 80) bad.push('RTT')
    if (!decimal(seconds) || +seconds <= 0 || +seconds >= 120) bad.push('时长')
    if (errors !== '0/0/0') bad.push('故障')
    if (!filled(evidence)) bad.push('证据')
    for (const [direction, gap] of [
      ['A→B', ab],
      ['B→A', ba],
    ]) {
      if (!count(gap)) bad.push(direction)
      else {
        measured++
        if (+gap <= 9) good++
      }
    }
    if (bad.length) issues.push(id + ' 未填或超限：' + bad.join('、'))
  }
  if (measured !== 20 || good < 19) issues.push('需有 20 次数据且至少 19 次不超过 9 帧')
  const optional = []
  for (const id of [...base, 'AGENT-01', 'AI-01']) {
    const entries = rows.filter(([key]) => key === id)
    if (entries.length !== 1 || entries[0].length !== 4) {
      issues.push(id + ' 行缺失、重复或列数错误')
      continue
    }
    const [, , status, evidence] = entries[0]
    if (
      !['通过', '失败', '阻塞', '未测'].includes(status) ||
      (status !== '未测' && !filled(evidence))
    )
      issues.push(id + ' 结论或证据缺失')
    if (status !== '通过') {
      if (base.includes(id)) issues.push(id + ' 未达到基础要求')
      else optional.push(id)
    }
  }
  return { issues, good, measured, optional }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw Error()
    const { issues, good, measured, optional } = checkRecord(readFileSync(process.argv[2], 'utf8'))
    console.log('仅核对自报记录，不证明双机验收。空隙 ≤9 帧：' + good + '/' + measured)
    if (optional.length) console.log('增强项未达标：' + optional.join('、'))
    if (issues.length) {
      console.error(issues.join('\n'))
      process.exitCode = 1
    } else console.log('基础记录及数值齐全，请人工复核原始证据并签核。')
  } catch {
    console.error('请提供可读的 UTF-8 记录：node scripts/device-check.mjs "记录副本.md"')
    process.exitCode = 2
  }
}
