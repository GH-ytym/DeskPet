import { dayKey } from '../main/reminders'
import type { LocalState } from '../../../../packages/protocol/messages'

// Counts are limited to the current room's actual local history. Walk calendar dates, not 24 h offsets.
export function diarySummary(local: LocalState, week: boolean, now = Date.now()) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (week) start.setDate(start.getDate() - 6)
  const history = local.events.filter((e) => e.room === (local.room || ''))
  const events = history.filter((e) => e.at >= +start && e.at <= now)
  const days = Array.from({ length: week ? 7 : 1 }, (_, i) => {
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    const key = dayKey(+d)
    const entries = events.filter((e) => dayKey(e.at) === key)
    const sent = entries.filter((e) => e.text.startsWith('送出')).length
    return { key, label: '日一二三四五六'[d.getDay()], sent, received: entries.length - sent }
  })
  const sent = days.reduce((n, d) => n + d.sent, 0)
  const stats = {
    sent,
    received: events.length - sent,
    days: days.filter((d) => d.sent + d.received > 0).length,
  }
  return { history, events, days, stats }
}

export function landscapePhase(time = new Date()) {
  const hour = time.getHours()
  if (hour < 6 || hour >= 20) return 'night'
  return hour >= 17 ? 'dusk' : 'day'
}
