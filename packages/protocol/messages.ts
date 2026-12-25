import type { World, Gift, Side } from '../world/simulation'
export type Mood = 'work' | 'rest' | 'away' | 'quiet' | ''
export type Template = 'sweet' | 'luck'
export type Action =
  | { kind: 'invite' }
  | { kind: 'wish' }
  | { kind: 'join'; code: string }
  | { kind: 'approve'; request: string }
  | { kind: 'cancel' }
  | { kind: 'leave' }
  | { kind: 'mood'; value: Mood }
  | { kind: 'throw'; x: number; y: number; vx: number; vy: number }
  | { kind: 'stop' }
  | { kind: 'place'; x: number }
  | { kind: 'home' }
  | { kind: 'send'; template: Template }
  | { kind: 'collect'; giftId: string }
export type Command = Action & { id: string; room: string; revision: number }
export type Moment = { id: string; at: number }
export type View = {
  wishEnabled?: boolean
  moment?: Moment
  room: string
  side: Side
  partner: string
  world: World
  mood: Mood
  inbox: Gift[]
}
export type ServerMessage =
  | { type: 'sync'; now: number; view: View | null }
  | { type: 'code'; code: string; until: number }
  | { type: 'request'; name: string; request: string; checkWords?: string }
  | { type: 'note'; text: string; checkWords?: string }
  | { type: 'reply'; id: string; error?: string }
  | { type: 'pong'; sent: number; now: number; rtt?: number }
  | { type: 'offline'; reason?: string }
export type Memory = {
  id: string
  text: string
  due: number
  eventDate?: string
  zone?: string
  partnerCare?: boolean
  snoozed?: boolean
  offered: boolean
  done: boolean
  room: string
}
export type LocalState = {
  name: string
  focus: boolean
  share: boolean
  memories: Memory[]
  events: { at: number; text: string; room: string }[]
  seen: string[]
  lastSuggestion?: string
  moments?: Moment[]
  lastMomentId?: string
  focusUntil?: number
  inboxPaused?: boolean
  pending?: Command
  pendingAt?: number
  source?: string
  room?: string
  received?: Gift[]
  plate?: Gift
}
export type Draft = {
  subjectLabel: string
  eventKind: string
  dateText: string
  reminderText: string
  uncertainties: string[]
}
export type Initial = { local: LocalState; endpoint: string; profile: string; ai: boolean }
