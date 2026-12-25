import type { Memory } from '../../../../packages/protocol/messages'
export function localDate(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
export function inferDue(s: string, now = new Date()) {
  s = s.replace(/\s+/g, '').replace(/([一二三四五六七八九十两]{1,3})(?=点|时)/g, (word) => {
    const num = (c: string) => '零一二三四五六七八九'.indexOf(c === '两' ? '二' : c)
    if (!word.includes('十')) return String(num(word))
    const [a, b] = word.split('十')
    return String((a ? num(a) : 1) * 10 + (b ? num(b) : 0))
  })
  const day = new Date(now)
  const explicit = s.match(/(?:(\d{4})[年/-])?(\d{1,2})[月/-](\d{1,2})日?/)
  const weekday = s.match(/(下周|本周|这周|周|星期)([一二三四五六日天])/)
  if (explicit) {
    day.setDate(1)
    day.setFullYear(
      Number(explicit[1] || now.getFullYear()),
      Number(explicit[2]) - 1,
      Number(explicit[3]),
    )
    if (day.getDate() !== +explicit[3] || day.getMonth() !== +explicit[2] - 1) return ''
  } else if (weekday) {
    const t = '一二三四五六日'.indexOf(weekday[2].replace('天', '日'))
    let offset = t - ((now.getDay() + 6) % 7)
    if (weekday[1] === '下周' || (offset < 0 && ['周', '星期'].includes(weekday[1]))) offset += 7
    day.setDate(day.getDate() + offset)
  } else if (/明天|明晚|明早/.test(s)) day.setDate(day.getDate() + 1)
  else if (s.includes('后天')) day.setDate(day.getDate() + 2)
  else if (!/今天|今晚|今早/.test(s)) return ''
  if (/前一[天晚]|提前一天/.test(s)) day.setDate(day.getDate() - 1)
  const time = s.match(/(\d{1,2})(点|[:：时])(?:(\d{1,2})分?|(半))?/)
  if (!time) return ''
  let hour = Number(time[1]),
    minute = Number(time[3] || (time[4] ? 30 : 0))
  if (hour < 12 && /下午|傍晚|晚上|今晚|明晚|前一晚/.test(s)) hour += 12
  if (hour > 23 || minute > 59) return ''
  day.setHours(hour, minute, 0, 0)
  return localDate(day)
}
export function eligible(list: Memory[], room: string, focus: boolean, t: number) {
  if (focus) return
  return list.find(
    (m) =>
      m.room === room &&
      !m.done &&
      !m.offered &&
      m.due <= t &&
      t - m.due < 6 * 3600000 &&
      localDate(new Date(m.due)).slice(0, 10) === localDate(new Date(t)).slice(0, 10),
  )
}
