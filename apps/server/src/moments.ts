import { createHash, randomUUID } from 'node:crypto'
import type { Moment } from '../../../packages/protocol/messages'
import type { Side } from '../../../packages/world/simulation'

const windowMs = 10 * 60_000
const retentionMs = 24 * 60 * 60_000
const debounceMs = 3000

// Guards are ordered by room side, never click order. No individual timestamps
// or device identifiers are written to the room, even for a successful match.
export type StoredMoment = Moment & { guards: [string, string] }
type Room = { id: string; moment?: StoredMoment }
type Intent = { side: Side; at: number; guard: string }

export function expiresAt(moment: Moment) {
  return moment.at + retentionMs
}

export function publicMoment(moment: StoredMoment | undefined, now: number): Moment | undefined {
  if (moment && now < expiresAt(moment)) return { id: moment.id, at: moment.at }
}

function digest(room: Room, side: Side, command: string) {
  return createHash('sha256')
    .update(JSON.stringify([room.id, side, command]))
    .digest('hex')
}

export class Wishes {
  private pending = new Map<string, Intent>()
  // Each side has its own bounded set of opaque retry keys. One person's
  // activity must never evict, or otherwise affect, the other's retry history.
  private retries = new Map<string, Map<string, number>>()

  seen(room: Room, side: Side, command: string, now: number) {
    return this.known(room, side, digest(room, side, command), now)
  }

  private known(room: Room, side: Side, key: string, now: number) {
    return (
      (room.moment?.guards[side] === key && now < expiresAt(room.moment)) ||
      this.pending.get(room.id)?.guard === key ||
      (this.retries.get(room.id + ':' + side)?.get(key) ?? 0) > now
    )
  }

  touch(
    room: Room,
    side: Side,
    command: string,
    now: number,
    persist: (match: StoredMoment) => void,
  ): boolean {
    const guard = digest(room, side, command)
    if (this.known(room, side, guard, now)) return false
    const prior = this.pending.get(room.id)
    let matched = false
    if (!room.moment || now >= room.moment.at + windowMs) {
      if (!prior || now < prior.at || now - prior.at >= windowMs) {
        this.pending.set(room.id, { side, at: now, guard })
      } else if (prior.side !== side) {
        // The service processes commands synchronously. Consume only after the
        // room update succeeds, so a failed SQLite write can be retried.
        persist({
          id: randomUUID(),
          at: now,
          guards: side === 0 ? [guard, prior.guard] : [prior.guard, guard],
        })
        this.pending.delete(room.id)
        matched = true
      } else if (now - prior.at >= debounceMs) {
        this.pending.set(room.id, { side, at: now, guard })
      }
    }
    const member = room.id + ':' + side
    const retries = this.retries.get(member) ?? new Map<string, number>()
    if (retries.size >= 512) retries.delete(retries.keys().next().value!)
    retries.set(guard, now + retentionMs)
    this.retries.set(member, retries)
    return matched
  }

  forget(room: string) {
    this.pending.delete(room)
    this.retries.delete(room + ':0')
    this.retries.delete(room + ':1')
  }

  sweep(now: number) {
    for (const [room, intent] of this.pending) {
      if (now - intent.at >= windowMs) this.pending.delete(room)
    }
    for (const [member, keys] of this.retries) {
      for (const [key, until] of keys) {
        if (until > now) break
        keys.delete(key)
      }
      if (!keys.size) this.retries.delete(member)
    }
  }
}
