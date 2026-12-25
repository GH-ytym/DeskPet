import type { LocalState, Moment, View } from '../../../../packages/protocol/messages'
import { dayKey } from '../main/reminders'

const day = 86400000
type Memories = Pick<LocalState, 'room' | 'moments' | 'lastMomentId'>

// No pending wishes in a profile. A moment only exists after a match from the current room.
export function recordMoment(local: Memories, view: View, now: number) {
  const result = view.moment
  if (
    !view.wishEnabled ||
    !view.room ||
    view.room !== local.room ||
    !result ||
    typeof result.id !== 'string' ||
    !result.id ||
    !Number.isSafeInteger(result.at) ||
    now - result.at >= day ||
    result.at - now > 5000 ||
    result.id === local.lastMomentId ||
    local.moments?.some((x) => x.id === result.id)
  )
    return false
  local.lastMomentId = result.id
  local.moments = [
    { id: result.id, at: result.at },
    ...(local.moments ?? []).filter((x) => dayKey(x.at) !== dayKey(result.at)),
  ].slice(0, 7)
  return true
}

export function expireMoments(local: Memories, now: number) {
  if (!local.moments?.length) return false
  const cutoff = new Date(now)
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - 6)
  const keep = local.moments.filter((x) => x.at >= +cutoff)
  if (keep.length === local.moments.length) return false
  local.moments = keep
  return true
}

// Display a single bookmark per day; don't turn affection into a count or streak.
export function dailyMoments(list: Moment[], now: number, week: boolean) {
  const latest = new Map<string, Moment>()
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (week) start.setDate(start.getDate() - 6)
  for (const m of list) {
    if (m.at < +start || m.at > now + 5000) continue
    const key = dayKey(m.at)
    if (!latest.has(key)) latest.set(key, m)
  }
  return [...latest.values()]
}
