import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['apps/desktop/src/main/reminders.ts'],
  bundle: true,
  write: false,
  format: 'esm',
})
const { dateChoices, inferDue, eventDay, parseSchedule } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const now = new Date(2026, 11, 25, 13, 0, 45)
function expectSchedule(text, due = '', eventDate = '') {
  assert.deepEqual(parseSchedule(text, now), { due, eventDate }, text)
  assert.equal(inferDue(text, now), due, text)
  assert.equal(eventDay(text, now), eventDate, text)
}

test('local calendar: Chinese minutes, quarters, periods, full-width and year rollover', () => {
  for (const [text, due] of [
    ['个人日记，不要上传。小雨下周三面试，晚上八点提醒我', '2026-12-30T20:00'],
    ['明天八点二十分叫我', '2026-12-26T08:20'],
    ['周三下午三点一刻', '2026-12-30T15:15'],
    ['明早九点零五分出门', '2026-12-26T09:05'],
    ['明天晚上八点三刻', '2026-12-26T20:45'],
    ['后天凌晨十二点半', '2026-12-27T00:30'],
    ['明天中午十二点', '2026-12-26T12:00'],
    ['明天中午一点十五分', '2026-12-26T13:15'],
    ['今天下午三点半', '2026-12-25T15:30'],
    ['明天８点一起吃饭', '2026-12-26T08:00'],
    ['明天晚８点提醒', '2026-12-26T20:00'],
    ['１月２日　０９：０５', '2027-01-02T09:05'],
    ['２０２７－０１－０２　１３：４０', '2027-01-02T13:40'],
    ['一天后上午九点', '2026-12-26T09:00'],
    ['两天后 15:45', '2026-12-27T15:45'],
    ['２ 小时 １０ 分钟后提醒我', '2026-12-25T15:11'],
    ['一个半小时后喝水', '2026-12-25T14:31'],
    ['二十五分钟后休息', '2026-12-25T13:26'],
  ])
    expectSchedule(text, due)
})

test('a lead time preserves the original event date and moves only the reminder', () => {
  for (const row of [
    ['小雨下周三面试，提前两天晚上八点二十分提醒我', '2026-12-28T20:20', '2026-12-30'],
    ['１月６日答辩，提前 １ 周中午一点一刻', '2026-12-30T13:15', '2027-01-06'],
    ['１月１日检查清单，提前２天０９：３０', '2026-12-30T09:30', '2027-01-01'],
    ['1月1日演出，前一晚八点', '2026-12-31T20:00', '2027-01-01'],
    ['下周三面试，前一天提醒我', '', '2026-12-30'],
    ['1月1日演出，前一晚提醒我', '', '2027-01-01'],
    ['1月20日演出，提前一周提醒我', '', '2027-01-20'],
  ])
    expectSchedule(...row)
})

test('never truncate malformed clocks and durations or invent a missing time', () => {
  for (const phrase of [
    '一天后提醒我',
    '两天后上午',
    '明天中午',
    '周三下午',
    '明天8点123分',
    '明天8点060分',
    '明天８：５００',
    '明天08:',
    '明天08:0',
    '明天08:40:30',
    '明天008点',
    '明天24点',
    '明天8点六十分',
    '明天八点一百二十分',
    '明天八点二刻',
    '明天八点三刻半',
    '明天八点半二十分',
    '明天八点十五分三十秒',
    '明天8.5点',
    '明天8点2.5分',
    '明天08:20.5',
    '明天8:70',
    '明天一百零八点',
    '1.5小时后',
    '1小时999分钟后',
    '1个半小时10分钟后',
    '明天20分钟后',
    '一天后10分钟后',
    '一天半后九点',
    '2月30日13:00',
    '下周三提前两天8点123分',
  ])
    expectSchedule(phrase)
})

test('corrections, competing dates, periods, ranges and unsupported lead times stay manual', () => {
  for (const phrase of [
    '明天早上和晚上八点',
    '明天上午八点下午再提醒',
    '明天上午或下午两点',
    '明早晚上八点',
    '明天凌晨十一点',
    '明天中午七点',
    '明天晚上十二点',
    '明天8点和9点',
    '明天8到9点',
    '明天八点到十',
    '明天8:30-9:00',
    '周三下午三点改成四点',
    '时间改明天8点',
    '取消明天8点提醒',
    '明天8点不要提醒我',
    '明天8点再调整',
    '明天上午九点推迟半小时',
    '改为下周三面试，提前两天晚上九点',
    '下周三面试，提前一小时八点提醒我',
    '下周三面试，提前一天半八点提醒我',
    '1月5日演出，提前两天或前一天八点提醒我',
    '1月2日演出，提前一周改为8点',
    '周三八点答辩，提前两天晚上九点提醒我',
    '明天后天8点',
    '1/2和1/3 9点',
    '明天或者周五8点',
    '明天8点，10分钟后再提醒',
    '大后天8点',
    '下下周一8点',
    '明天8点改10',
    '今天上午九点后来改了',
    '明年12月31日8点',
    '明天8点还不确定',
    '明天八点多',
    '明天八点十几分',
    '明天八点前',
    '明天半夜12点',
    '明天9点以后',
  ])
    expectSchedule(phrase)
})

test('date-only drafts offer future local slots, never silently invent a due time', () => {
  assert.deepEqual(dateChoices('明天去看展', now), ['2026-12-26T09:00', '2026-12-26T20:00'])
  assert.deepEqual(dateChoices('今天散步', now), ['2026-12-25T20:00'])
  assert.deepEqual(dateChoices('周六见面', now), dateChoices('明天去看展', now))
  assert.deepEqual(dateChoices('下周一吃饭', now), ['2026-12-28T09:00', '2026-12-28T20:00'])
  assert.deepEqual(dateChoices('1月2日滑雪', now), ['2027-01-02T09:00', '2027-01-02T20:00'])
  expectSchedule('明天去看展')
  for (const t of [
    '明晚出发',
    '后天下午',
    '可能明天或后天',
    '下周三提前一天',
    '明天20:00',
    '周六三点',
    '后天取消',
    '今天到明天',
    '2月30日',
    '昨天',
    '本周一',
    '下周三前一晚提醒',
    '明早',
    '明天９．３０',
  ])
    assert.deepEqual(dateChoices(t, now), [], t)
})
