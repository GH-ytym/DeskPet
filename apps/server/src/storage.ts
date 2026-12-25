import { DatabaseSync } from 'node:sqlite'
import type { Gift, World } from '../../../packages/world/simulation'
import type { Mood } from '../../../packages/protocol/messages'
export interface Room {
  id: string
  keys: string[]
  names: string[]
  world: World
  moods: { value: Mood; until: number }[]
  inbox: Gift[]
}
export class Store {
  db: DatabaseSync
  constructor(file: string) {
    this.db = new DatabaseSync(file)
    this.db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS receipts(room TEXT, actor TEXT, command TEXT, digest TEXT, at INTEGER, PRIMARY KEY(room,actor,command));`)
  }
  read(id: string) {
    const row = this.db.prepare('SELECT data FROM rooms WHERE id=?').get(id)
    return row ? (JSON.parse(String(row.data)) as Room) : null
  }
  find(key: string) {
    const row = this.db.prepare('SELECT id FROM rooms WHERE a=? OR b=?').get(key, key)
    return row ? this.read(String(row.id)) : null
  }
  save(r: Room) {
    this.db
      .prepare('INSERT OR REPLACE INTO rooms VALUES(?,?,?,?)')
      .run(r.id, r.keys[0], r.keys[1], JSON.stringify(r))
  }
  all() {
    return this.db
      .prepare('SELECT data FROM rooms')
      .all()
      .map((row) => JSON.parse(String(row.data)) as Room)
  }
  drop(id: string) {
    this.db.prepare('DELETE FROM rooms WHERE id=?').run(id)
    this.db.prepare('DELETE FROM receipts WHERE room=?').run(id)
  }
  once(r: Room, key: string, command: string, digest: string, fn: () => void) {
    const row = this.db
      .prepare('SELECT digest FROM receipts WHERE room=? AND actor=? AND command=?')
      .get(r.id, key, command)
    if (row) {
      if (row.digest !== digest) throw Error('请刷新后重试')
      return false
    }
    this.db.exec('BEGIN IMMEDIATE')
    try {
      fn()
      this.save(r)
      this.db
        .prepare('INSERT INTO receipts VALUES(?,?,?,?,?)')
        .run(r.id, key, command, digest, Date.now())
      this.db.exec('COMMIT')
      return true
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
}
