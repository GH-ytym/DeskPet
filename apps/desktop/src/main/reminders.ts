import type { Memory } from '../../../../packages/protocol/messages'
export function localDate(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export const quickTimes = ['10 分钟后', '1 小时后', '明早 9 点']

function parseNumber(word: string) {
  const digit = (c: string) => '零一二三四五六七八九'.indexOf(c === '两' ? '二' : c)
  if (!word.includes('十')) return String(digit(word))
  const [a, b] = word.split('十')
  return String((a ? digit(a) : 1) * 10 + (b ? digit(b) : 0))
}

export function inferDue(s: string, now = new Date()) {
  s = s
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(
      /([一二三四五六七八九两]?十[一二三四五六七八九]?|[一二三四五六七八九两])(?=点|时|个?半?小时|分钟)/g,
      parseNumber,
    )
  if (
    /(改到|改为|改成|推迟|改期|不再|取消|或者|还是|大后天|下下周|下星期)/.test(s) ||
    (s.match(
      /明天|明晚|明早|今天|今晚|今早|后天|(?:周|星期)[一二三四五六日天]|\d{1,2}[月/-]\d{1,2}(?![\d/-])/g,
    )?.length ?? 0) > 1 ||
    (s.match(/\d+(?:点|时(?!后)|:)/g)?.length ?? 0) > 1
  )
    return ''
  const interval = s.match(
    /(?<![\d.负\-个])(?:(\d{1,3})分钟|(\d{1,2})个?(半)?小时(?:(\d{1,2})分钟)?|(半小时))后/,
  )
  if (interval) {
    const [, mins, hours, half, extra, halfHour] = interval
    if ((half && extra) || Number(extra) >= 60) return ''
    const minutes =
      Number(mins || extra || 0) + Number(hours || 0) * 60 + (half || halfHour ? 30 : 0)
    const rest = s.replace(interval[0], '')
    if (!minutes || /(?:小时|分钟|[明今后][天晚早]|周|星期|\d[点时月:])/.test(rest)) return ''
    // The form has minute precision; do not suggest a time earlier than requested.
    return localDate(new Date((Math.ceil(+now / 60000) + minutes) * 60000))
  }
  const day = new Date(now)
  const explicit = s.match(/(?:(\d{4})[年/-])?(\d{1,2})[月/-](\d{1,2})日?/)
  const weekday = s.match(/(下周|本周|这周|周|星期)([一二三四五六日天])/)
  if (explicit) {
    const month = Number(explicit[2]) - 1,
      date = Number(explicit[3])
    const passed = month < now.getMonth() || (month === now.getMonth() && date < now.getDate())
    day.setFullYear(
      explicit[1] ? Number(explicit[1]) : now.getFullYear() + Number(passed),
      month,
      date,
    )
    if (day.getDate() !== date || day.getMonth() !== month) return ''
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
  if (hour === 12 && /凌晨|午夜/.test(s)) hour = 0
  if (hour > 23 || minute > 59) return ''
  day.setHours(hour, minute, 0, 0)
  return localDate(day)
}
export function sensitive(text: string) {
  return /医|诊|复查|药|病|健康|手术|怀孕|怀胎|流产|体检|癌|抑郁|焦虑|心理|治疗|经期|月经|过敏|疼|血压|血糖|病历|处方|医院|hospital|medical|health|surgery|therapy|doctor/i.test(
    text.normalize('NFKC').replace(/\s+/g, ''),
  )
}

export function eventDay(text: string, now = new Date()) {
  // Only infer an event day when the sentence explicitly separates it from a prior reminder.
  if (!/前一[天晚]|提前一天/.test(text)) return ''
  const datePart = text.split(/前一[天晚]|提前一天/)[0]
  if (/改到|改为|改期|推迟|取消/.test(text)) return ''
  return inferDue(datePart + ' 08:00', now).slice(0, 10)
}

export const dayKey = (time: number, zone?: string) => {
  const d = new Date(time)
  if (!zone) return localDate(d).slice(0, 10)
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(d)
}

export function actionable(m: Memory, t: number) {
  return (
    !m.done &&
    m.due <= t &&
    t - m.due < 6 * 3600000 &&
    dayKey(m.due, m.zone) === dayKey(t, m.zone) &&
    (!m.partnerCare || !m.eventDate || dayKey(t, m.zone) < m.eventDate)
  )
}

export function canSuggest(m: Memory, room: string, t: number) {
  return !!room && m.room === room && !!m.partnerCare && !sensitive(m.text) && actionable(m, t)
}

export function eligible(
  list: Memory[],
  room: string,
  focus: boolean,
  t: number,
  lastSuggestion?: string,
) {
  if (focus) return
  const h = new Date(t).getHours()
  return list.find((m) => {
    if (m.room !== room || m.offered || !actionable(m, t)) return false
    if (!m.partnerCare) return true
    return (
      canSuggest(m, room, t) && (m.snoozed || (h >= 8 && h < 22 && lastSuggestion !== dayKey(t)))
    )
  })
}
