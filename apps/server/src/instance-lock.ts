import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'

// This transaction is deliberately separate from world.sqlite. The OS owns
// the lock, not the file's existence, so a crash needs no stale-file cleanup.
export function acquireInstanceLock(directory: string): DatabaseSync | null {
  let lock: DatabaseSync | undefined
  try {
    lock = new DatabaseSync(join(directory, 'instance-lock.sqlite'))
    // No application data belongs here. Keep even the empty journal off disk.
    lock.exec('PRAGMA busy_timeout = 0; PRAGMA journal_mode = MEMORY; BEGIN EXCLUSIVE')
    return lock
  } catch (error) {
    lock?.close()
    // SQLite extended result codes carry the primary code in the low byte.
    if (error instanceof Error && 'errcode' in error && typeof error.errcode === 'number') {
      const primary = error.errcode & 0xff
      if (primary === 5 || primary === 6) return null // SQLITE_BUSY / SQLITE_LOCKED
    }
    throw error
  }
}
