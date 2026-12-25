import type { LocalState } from '../../../../packages/protocol/messages'

type Inbox = Pick<LocalState, 'plate' | 'received' | 'inboxPaused'>
const retention = 7 * 24 * 60 * 60 * 1000

/** Use a server-time estimate only after the current room has been authenticated. */
export function pruneInbox(state: Inbox, now: number) {
  const previous = state.received?.length || 0
  const hadPlate = !!state.plate
  const paused = !!state.inboxPaused
  if (state.plate && now - state.plate.at >= retention) state.plate = undefined
  if (previous && state.received?.some((g) => now - g.at >= retention)) {
    state.received = state.received.filter((g) => now - g.at < retention)
  }
  // An expired backlog must not silence unrelated future deliveries.
  if (!state.received?.length) state.inboxPaused = false
  return (
    hadPlate !== !!state.plate ||
    previous !== (state.received?.length || 0) ||
    paused !== !!state.inboxPaused
  )
}

export function takePlate(local: LocalState, room: string, manual: boolean, at: number) {
  if (local.room !== room || (!manual && (local.plate || local.inboxPaused))) return
  const gift = local.received?.shift()
  if (!gift) return
  const priorPlate = local.plate,
    priorPause = local.inboxPaused
  const event = {
    text: '收到 · ' + (gift.template === 'luck' ? '星结好运' : '大的那半红薯'),
    room,
    at,
  }
  const displaced = local.events[159]
  local.plate = gift
  local.events = [event, ...local.events].slice(0, 160)
  local.inboxPaused = !!local.received?.length
  return {
    gift,
    rollback() {
      if (local.room !== room || local.plate?.id !== gift.id) return
      local.events = local.events.filter((e) => e !== event)
      if (displaced && local.events.length < 160) local.events.push(displaced)
      local.received?.unshift(gift)
      local.plate = priorPlate
      local.inboxPaused = priorPause
    },
  }
}
