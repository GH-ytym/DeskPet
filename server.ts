const { WebSocketServer } = require("ws");
const { DatabaseSync } = require("node:sqlite");
function serve(
  port = 8787,
  host = "0.0.0.0",
  file = process.env.GEBI_DB || ":memory:",
) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS members(room TEXT,device TEXT,PRIMARY KEY(room,device));
 CREATE TABLE IF NOT EXISTS mailbox(room TEXT,sender TEXT,id TEXT,payload TEXT,expires INTEGER,PRIMARY KEY(room,sender,id));`);
  const sql = (q, ...args) => db.prepare(q).all(...args);
  const run = (q, ...args) => db.prepare(q).run(...args);
  function clean() {
    run("DELETE FROM mailbox WHERE expires<=?", Date.now());
  }
  clean();
  const rooms = new Map(),
    s = new WebSocketServer({ port, host, maxPayload: 8 * 1024 * 1024 });
  const timer = setInterval(() => {
    clean();
    for (const c of s.clients) {
      if (!c.alive) c.terminate();
      else {
        c.alive = false;
        c.ping();
        c.pump?.();
      }
    }
  }, 15000);
  timer.unref();
  s.on("close", () => {
    clearInterval(timer);
    db.close();
  });
  const emit = (c, m) => {
    if (c?.readyState === 1) c.send(JSON.stringify(m));
  };
  s.on("connection", (c, req) => {
    const key = req.url.slice(1);
    if (!/^[a-f0-9]{32}$/.test(key)) return c.close(4001);
    let device = "",
      group;
    c.alive = true;
    c.on("pong", () => (c.alive = true));
    c.on("error", () => {});
    const presence = () =>
      group.forEach((p) =>
        emit(p, {
          connected: group.size === 2,
          paired:
            sql("SELECT device FROM members WHERE room=?", key).length === 2,
        }),
      );
    const partner = () => [...group.values()].find((p) => p !== c);
    function pump() {
      if (!device || c.readyState !== 1) return;
      const row = db
        .prepare(
          "SELECT id,payload FROM mailbox WHERE room=? AND sender<>? AND payload IS NOT NULL AND expires>? ORDER BY rowid LIMIT 1",
        )
        .get(key, device, Date.now());
      if (row && (!c.inflight || Date.now() - c.inflight > 10000)) {
        c.inflight = Date.now();
        c.send(row.payload);
      }
    }
    c.on("message", (buf) => {
      let m;
      try {
        m = JSON.parse(buf);
      } catch {
        return;
      }
      if (!device) {
        if (m?.type !== "hello" || !/^[a-f0-9]{32}$/.test(m.device))
          return c.close(4001);
        group = rooms.get(key) || new Map();
        const members = sql("SELECT device FROM members WHERE room=?", key);
        if (
          group.has(m.device) ||
          (members.length >= 2 && !members.some((x) => x.device === m.device))
        )
          return c.close(4002);
        device = m.device;
        run("INSERT OR IGNORE INTO members VALUES(?,?)", key, device);
        rooms.set(key, group);
        group.set(device, c);
        c.pump = pump;
        presence();
        pump();
        for (const r of sql(
          "SELECT id FROM mailbox WHERE room=? AND sender=? AND payload IS NULL",
          key,
          device,
        ))
          emit(c, { type: "ack", id: r.id });
        return;
      }
      const peer = partner();
      if (m?.type === "state") {
        c.until = Number(m.until) || 0;
        delete m.until;
        const until = Math.min(c.until, peer?.until || 0);
        for (const p of group.values())
          emit(p, { type: "match", until: until > Date.now() ? until : 0 });
        emit(peer, m);
      } else if (m?.type === "act") emit(peer, m);
      else if (typeof m?.id === "string" && m.id.length <= 100) {
        if (m.type === "item") {
          const r = db
            .prepare(
              "SELECT payload IS NULL AS done FROM mailbox WHERE room=? AND sender=? AND id=?",
            )
            .get(key, device, m.id);
          if (r?.done) return emit(c, { type: "ack", id: m.id });
          if (!r) {
            const stats = db
              .prepare(
                "SELECT COUNT(*) AS n,coalesce(sum(length(payload)),0) AS bytes FROM mailbox WHERE room=? AND payload IS NOT NULL",
              )
              .get(key);
            if (stats.n >= 256 || stats.bytes + buf.length > 64 * 1024 * 1024)
              return emit(c, { type: "full" });
            run(
              "INSERT INTO mailbox VALUES(?,?,?,?,?)",
              key,
              device,
              m.id,
              buf.toString(),
              Date.now() + 7 * 86400000,
            );
          }
          emit(c, { type: "stored", id: m.id });
          peer?.pump();
        } else if (m.type === "ack") {
          run(
            "UPDATE mailbox SET payload=NULL WHERE room=? AND sender<>? AND id=?",
            key,
            device,
            m.id,
          );
          emit(peer, { type: "ack", id: m.id });
          c.inflight = 0;
          pump();
        }
      }
    });
    c.on("close", () => {
      if (!device) return;
      group.delete(device);
      if (!group.size) rooms.delete(key);
      else presence();
    });
  });
  return s;
}
module.exports = { serve };
if (require.main === module)
  serve(
    Number(process.env.PORT || 8787),
    "0.0.0.0",
    process.env.GEBI_DB || "gebi.db",
  );
