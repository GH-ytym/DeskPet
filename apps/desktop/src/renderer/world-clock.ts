// UI reminders use civil time. Physics must not jump if the user corrects a system clock.
// A connection starts from its authoritative snapshot, then tracks the lowest-delay
// sample in a short rolling window. Never rewind a flight due to a late packet.
export class WorldClock {
  private samples: { delay: number; offset: number; at: number }[] = []
  private anchor = performance.timeOrigin
  private adjustment = 0
  private updated = 0

  reset(serverTime: number, received = performance.now()) {
    this.samples = []
    this.updated = received
    this.anchor = serverTime - received
    this.adjustment = 0
  }

  observe(serverTime: number, delay: number, received = performance.now()) {
    if (!Number.isFinite(delay) || delay < 0 || delay > 2000 || !Number.isFinite(serverTime)) return
    const offset = serverTime + delay * 0.5 - received
    this.samples = this.samples.filter((sample) => received - sample.at < 18000)
    this.samples.push({ offset, delay, at: received })
    const best = this.samples.reduce((a, b) => (a.delay < b.delay ? a : b))
    const estimate = this.read(received)
    this.anchor = estimate - received
    this.updated = received
    this.adjustment = best.offset - this.anchor
  }

  read(t = performance.now()) {
    const step = Math.max(0, t - this.updated) * 0.08
    return t + this.anchor + Math.max(-step, Math.min(step, this.adjustment))
  }
}
