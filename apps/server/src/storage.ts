import { DatabaseSync } from 'node:sqlite'
import { CommandRejected, type Gift, type World } from '../../../packages/world/simulation'
import type { Mood } from '../../../packages/protocol/messages'
import type { StoredMoment } from './moments'
export interface Room {
  id: string
  keys: string[]
  names: string[]
  world: World
  moods: { value: Mood; until: number }[]
  inbox: Gift[]
  moment?: StoredMoment
}
export class Store {
  db: DatabaseSync
  constructor(file: string) {
    this.db = new DatabaseSync(file)
    this.db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, data TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS rooms_a ON rooms(a);
 CREATE INDEX IF NOT EXISTS rooms_b ON rooms(b);
 CREATE TRIGGER IF NOT EXISTS unique_members BEFORE INSERT ON rooms
 WHEN NEW.a=NEW.b OR EXISTS (
   SELECT 1 FROM rooms WHERE id<>NEW.id AND (a IN (NEW.a, NEW.b) OR b IN (NEW.a, NEW.b))
 ) BEGIN SELECT RAISE(ABORT, 'member already paired'); END;
 CREATE TABLE IF NOT EXISTS receipts(room TEXT, actor TEXT, command TEXT, digest TEXT, at INTEGER, PRIMARY KEY(room,actor,command));
 CREATE INDEX IF NOT EXISTS receipts_at ON receipts(at);`)
    // Existing installations have success-only receipts with five columns.
    const cols = this.db.prepare('PRAGMA table_info(receipts)').all()
    if (!cols.some((c) => c.name === 'error'))
      this.db.exec('ALTER TABLE receipts ADD COLUMN error TEXT')
    if (!cols.some((c) => c.name === 'revision'))
      this.db.exec('ALTER TABLE receipts ADD COLUMN revision INTEGER')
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
      .prepare('INSERT INTO rooms VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data')
      .run(r.id, r.keys[0], r.keys[1], JSON.stringify(r))
  }
  all() {
    return this.db
      .prepare('SELECT data FROM rooms')
      .all()
      .map((row) => JSON.parse(String(row.data)) as Room)
  }
  drop(id: string) {
    this.transaction(() => {
      this.db.prepare('DELETE FROM rooms WHERE id=?').run(id)
      this.db.prepare('DELETE FROM receipts WHERE room=?').run(id)
    })
  }
  hasReceipt(room: string, key: string, command: string) {
    return Boolean(
      this.db
        .prepare('SELECT 1 FROM receipts WHERE room=? AND actor=? AND command=?')
        .get(room, key, command),
    )
  }
  private transaction<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  once(
    r: Room,
    key: string,
    command: string,
    digest: string,
    fn: () => void,
    legacyDigest: string,
  ) {
    const result = this.transaction(() => {
      const row = this.db
        .prepare(
          'SELECT digest,error,revision FROM receipts WHERE room=? AND actor=? AND command=?',
        )
        .get(r.id, key, command)
      if (row) {
        const expected = row.revision === null ? legacyDigest : digest
        if (row.digest !== expected) throw new CommandRejected('请刷新后重试')
        return { changed: false, error: row.error as string | null }
      }
      let error: string | null = null
      const previousRevision = r.world.rev
      try {
        fn()
      } catch (e) {
        if (!(e instanceof CommandRejected)) throw e
        error = e.message
      }
      if (!error) this.save(r)
      this.db
        .prepare(
          'INSERT INTO receipts(room,actor,command,digest,at,error,revision) VALUES(?,?,?,?,?,?,?)',
        )
        .run(r.id, key, command, digest, Date.now(), error, error ? previousRevision : r.world.rev)
      return { changed: !error, error }
    })
    if (result.error) throw new CommandRejected(result.error)
    return result.changed
  }
}
