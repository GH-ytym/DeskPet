const { WebSocketServer } = require("ws");
const { DatabaseSync } = require("node:sqlite");
function serve(
  port = 8787,
  host = "0.0.0.0",
  file = process.env.GEBI_DB || ":memory:",
  onlyRoom = "",
) {
  const db = new DatabaseSync(file);
  const agent = process.env.GEBI_AI_ROOMS
    ? require("./relay-agent.cjs")(db)
    : null;
  const limit = Number(process.env.GEBI_ROOM_LIMIT || 0);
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
        emit(c, { type: "heartbeat" });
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
    c.on("error", () => {});
    if (s.clients.size > 100) return c.close(1013);
    if ((onlyRoom && key !== onlyRoom) || !/^[a-f0-9]{32}$/.test(key))
      return c.close(4001);
    let device = "",
      group;
    c.alive = true;
    const hello = setTimeout(() => {
      if (!device) c.terminate();
    }, 10000);
    c.on("close", () => clearTimeout(hello));
    c.on("pong", () => (c.alive = true));
    const presence = () =>
      group.forEach((p) =>
        emit(p, {
          connected: group.size === 2,
          ai: agent?.allowed(key) === true,
          first:
            sql(
              "SELECT device FROM members WHERE room=? ORDER BY rowid LIMIT 1",
              key,
            )[0]?.device === p.identity,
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
    let windowStart = Date.now(),
      bytes = 0,
      packets = 0;
    c.on("message", (buf) => {
      if (Date.now() - windowStart > 10000) {
        windowStart = Date.now();
        bytes = packets = 0;
      }
      bytes += buf.length;
      if (++packets > 600 || bytes > 32 * 1024 * 1024) return c.close(1013);
      let m;
      try {
        m = JSON.parse(buf);
      } catch {
        return;
      }
      if (!device) {
        if (
          m?.type !== "hello" ||
          typeof m.device !== "string" ||
          !/^[a-f0-9]{32}$/.test(m.device)
        )
          return c.close(4001);
        group = rooms.get(key) || new Map();
        const members = sql("SELECT device FROM members WHERE room=?", key);
        if (
          !members.length &&
          limit &&
          sql("SELECT count(distinct room) as n FROM members")[0].n >= limit
        )
          return c.close(4003);
        if (
          group.has(m.device) ||
          (members.length >= 2 && !members.some((x) => x.device === m.device))
        )
          return c.close(4002);
        device = m.device;
        run("INSERT OR IGNORE INTO members VALUES(?,?)", key, device);
        rooms.set(key, group);
        c.identity = device;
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
      if (m?.type !== "item" && buf.length > 65536) return c.close(1009);
      if (peer?.bufferedAmount > 16 * 1024 * 1024) peer.terminate();
      if (m?.type === "agent") {
        if (typeof m.req !== "string" || m.req.length > 48) return;
        const reply = (result) =>
          emit(c, { type: "decision", req: m.req, result });
        if (!agent?.allowed(key) || buf.length > 4096) return reply(null);
        agent
          .ask(key, device, m.input)
          .then(reply)
          .catch(() => reply(null));
        return;
      }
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
                "SELECT COUNT(payload) AS n,COUNT(*) AS rows,coalesce(sum(length(payload)),0) AS bytes FROM mailbox WHERE room=?",
              )
              .get(key);
            if (
              stats.rows >= 20000 ||
              stats.n >= 256 ||
              stats.bytes + buf.length > (limit ? 16 : 64) * 1024 * 1024
            )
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
    process.env.HOST || "0.0.0.0",
    process.env.GEBI_DB || "gebi.db",
  );
