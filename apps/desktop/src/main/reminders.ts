import type { Memory } from '../../../../packages/protocol/messages'
export function localDate(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export const quickTimes = ['10 分钟后', '1 小时后', '明早 9 点']

// Consume complete tokens instead of replacing the recognizable suffix of a
// malformed number ("八点一百二十分" must never become "八点二十分").
const digits = '0-9零〇一二两三四五六七八九十百千万'
const num = `[${digits}]+`
function quantity(token: string, width = 2) {
  if (/^\d+$/.test(token)) return token.length <= width ? Number(token) : NaN
  const word = token.replace(/两/g, '二').replace(/〇/g, '零')
  const digit = (s: string) => '零一二三四五六七八九'.indexOf(s)
  if (/^零?[零一二三四五六七八九]$/.test(word)) return digit(word.slice(-1))
  const tens = word.match(/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/)
  return tens ? (tens[1] ? digit(tens[1]) : 1) * 10 + (tens[2] ? digit(tens[2]) : 0) : NaN
}

const intervalPattern = new RegExp(
  `(?<![${digits}.负个+-])(?:(${num})分钟|(${num})个?(半)?小时(?:(${num})分钟)?|半个?小时)后`,
)
const leadPattern = new RegExp(`前一晚上?|(?:提前|前)(${num})(天|周|个?星期)`, 'g')
const daysLater = new RegExp(`(?<![${digits}.负+-])(${num})天后`)
const clockPattern = new RegExp(
  `(?<![${digits}.负+-])(${num})(点|时|:)(半|整|钟|(?!一起|一同|一块)${num}(?:刻钟?|分)?)?`,
)
const periods = new RegExp(
  `清晨|凌晨|午夜|早上|早晨|上午|中午|下午|傍晚|晚上|夜里|深夜|[早晚](?=[${digits}])`,
  'g',
)
const extraTime = new RegExp(
  `[${digits}](?:点|时|分|秒|刻|:|天后|月|年|日|号|[/-][0-9])|小时|分钟|提前|周|星期|[今明][天早晚]|后天`,
)
const range = new RegExp(`[${digits}](?:点[半钟]?|时)?[至到~—][${digits}]`)
const correction = new RegExp(
  `时间改|改(?:[到为成期在至天明今后周了下${digits}]|$)|更改|修改|更正|调整|变更|推迟|推后|延后|延期|挪到|换成|取消|不再|不要(?!上传|分享|外传|发给)|不用|别提醒|不是`,
)
const uncertain =
  /还是|或|不确定|待定|暂定|大后天|下下周|上周|[上下]个?星期|[去今明后]年|[上下本]个?月|每天|每周|每星期|左右|大约|大概|半夜|[ap]m\b/i

function relativeMinutes(match: RegExpMatchArray) {
  const [, mins, hours, half, extra] = match
  if (mins) return quantity(mins, 3)
  if (!hours) return 30
  const plus = extra ? quantity(extra) : 0
  if ((half && extra) || plus >= 60) return NaN
  return quantity(hours) * 60 + (half ? 30 : plus)
}

function calendar(text: string, now: Date) {
  const day = new Date(now)
  const explicit = text.match(
    /(?<![\d./-])(?:(\d{4})[年/-])?(\d{1,2})[月/-](\d{1,2})(?:日|号|(?![\d/-]))/,
  )
  const weekday = text.match(/(下周|本周|这周|周|星期)([一二三四五六日天])/)
  const offset = text.match(daysLater)
  const named = text.match(/今天|今晚|今早|明天|明早|明晚|后天/)
  const date = explicit || weekday || offset || named
  if (!date) return
  let implied = ''
  if (explicit) {
    const month = Number(explicit[2]) - 1,
      d = Number(explicit[3])
    const passed = month < now.getMonth() || (month === now.getMonth() && d < now.getDate())
    const year = explicit[1] ? Number(explicit[1]) : now.getFullYear() + Number(passed)
    day.setFullYear(year, month, d)
    if (!year || day.getDate() !== d || day.getMonth() !== month) return
  } else if (weekday) {
    const target = '一二三四五六日'.indexOf(weekday[2].replace('天', '日'))
    let delta = target - ((now.getDay() + 6) % 7)
    if (weekday[1] === '下周' || (delta < 0 && ['周', '星期'].includes(weekday[1]))) delta += 7
    day.setDate(day.getDate() + delta)
  } else if (offset) {
    const days = quantity(offset[1])
    if (!(days > 0)) return
    day.setDate(day.getDate() + days)
  } else {
    const [when, period] = date[0]
    day.setDate(day.getDate() + (when === '今' ? 0 : when === '明' ? 1 : 2))
    implied = period === '早' ? '早上' : period === '晚' ? '晚上' : ''
  }
  return { day, rest: text.replace(date[0], '|' + implied) }
}

function hourFor(hour: number, period?: string) {
  if (!period) return hour
  if (period === '凌晨' || period === '午夜') {
    if (hour === 12) return 0
    return hour <= (period === '午夜' ? 0 : 5) ? hour : NaN
  }
  if (period === '中午') {
    if (hour === 1) return 13
    return hour >= 11 && hour <= 13 ? hour : NaN
  }
  if (/清晨|上午|早/.test(period)) return hour >= 5 && hour < 12 ? hour : NaN
  const pm = hour < 12 ? hour + 12 : hour
  if (period === '下午') return hour && pm >= 12 && pm <= 18 ? pm : NaN
  return pm >= 17 && pm <= 23 ? pm : NaN
}

function minuteFor(unit: string, suffix?: string) {
  if (unit === ':') return suffix && /^\d{2}$/.test(suffix) ? Number(suffix) : NaN
  if (!suffix || suffix === '整' || suffix === '钟') return 0
  if (suffix === '半') return 30
  if (/^[一1]刻钟?$/.test(suffix)) return 15
  if (/^[三3]刻钟?$/.test(suffix)) return 45
  if (suffix.length === 1 && suffix !== '十') return NaN
  return quantity(suffix.replace(/分$/, ''))
}

export function parseSchedule(text: string, now = new Date()): { due: string; eventDate: string } {
  const empty = { due: '', eventDate: '' }
  // Preserve the separator between a numeric date and its clock.
  const s = text
    .normalize('NFKC')
    .replace(/(?<=\d)\s+(?=\d)/g, '|')
    .replace(/\s+/g, '')
  if (!s || !Number.isFinite(+now) || correction.test(s) || uncertain.test(s) || range.test(s))
    return empty
  const interval = s.match(intervalPattern)
  if (interval) {
    const minutes = relativeMinutes(interval)
    const rest = s.replace(interval[0], '|')
    if (!(minutes > 0) || extraTime.test(rest) || rest.match(periods)) return empty
    // The input stores minutes; never round a requested interval down.
    return { due: localDate(new Date((Math.ceil(+now / 60000) + minutes) * 60000)), eventDate: '' }
  }

  const leads = [...s.matchAll(leadPattern)]
  if (leads.length > 1) return empty
  const lead = leads[0]
  const event = calendar(lead ? s.slice(0, lead.index) : s, now)
  if (!event) return empty
  let { rest } = event
  const { day } = event
  let eventDate = ''
  if (lead) {
    if (extraTime.test(rest) || rest.match(periods)) return empty
    const evening = lead[0].startsWith('前一晚')
    const days = evening ? 1 : quantity(lead[1]) * (lead[2] === '天' ? 1 : 7)
    if (!(days > 0)) return empty
    eventDate = localDate(day).slice(0, 10)
    day.setDate(day.getDate() - days)
    rest = (evening ? '晚上' : '') + s.slice(lead.index + lead[0].length)
    if (/^半/.test(rest)) return empty
  }
  const labels = rest.match(periods) || []
  if (labels.length > 1) return empty
  const clock = rest.match(clockPattern)
  if (!clock) return extraTime.test(rest) ? empty : { due: '', eventDate }
  const tail = rest.slice(clock.index! + clock[0].length)
  if (
    extraTime.test(rest.replace(clock[0], '|')) ||
    tail.match(periods) ||
    /^(?:[:.]\d|分|刻|秒|半|点|差|多|几|前|后|以[前后]|之[前后内]|[至到~\-]\d)/.test(tail)
  )
    return empty
  const hour = hourFor(quantity(clock[1]), labels[0])
  const minute = minuteFor(clock[2], clock[3])
  if (!(hour >= 0 && hour <= 23 && minute >= 0 && minute < 60)) return empty
  day.setHours(hour, minute, 0, 0)
  if (day.getHours() !== hour || day.getMinutes() !== minute) return empty
  return { due: localDate(day), eventDate }
}

// A date without a clock is not a schedule. Only offer explicit, local choices.
// Never append a guessed hour to untrusted text or pass it through the model.
export function dateChoices(text: string, now = new Date()): string[] {
  const s = text.normalize('NFKC').replace(/\s+/g, '')
  if (
    !s ||
    !Number.isFinite(+now) ||
    correction.test(s) ||
    uncertain.test(s) ||
    range.test(s) ||
    s.match(leadPattern) ||
    s.match(periods)
  )
    return []
  const parsed = calendar(s, now)
  if (
    !parsed ||
    extraTime.test(parsed.rest) ||
    /[0-9:点时分秒刻]|早|午|晚|夜|傍晚|周末|周内|之前|之后|前夕|[至到]周/.test(parsed.rest)
  )
    return []
  const result: string[] = []
  for (const hour of [9, 20]) {
    const candidate = new Date(+parsed.day)
    candidate.setHours(hour, 0, 0, 0)
    if (+candidate > +now && candidate.getHours() === hour) result.push(localDate(candidate))
  }
  return result
}

export function inferDue(text: string, now = new Date()) {
  return parseSchedule(text, now).due
}

export function eventDay(text: string, now = new Date()) {
  return parseSchedule(text, now).eventDate
}

export function sensitive(text: string) {
  return /医|诊|复查|药|病|健康|手术|怀孕|怀胎|流产|体检|癌|抑郁|焦虑|心理|治疗|经期|月经|过敏|疼|血压|血糖|病历|处方|医院|hospital|medical|health|surgery|therapy|doctor/i.test(
    text.normalize('NFKC').replace(/\s+/g, ''),
  )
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
