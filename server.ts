const { WebSocketServer } = require("ws");
function serve(port = 8787, host = "0.0.0.0") {
  const rooms = new Map();
  const s = new WebSocketServer({ port, host, maxPayload: 8 * 1024 * 1024 });
  const timer = setInterval(() => {
    for (const c of s.clients) {
      if (!c.alive) c.terminate();
      else {
        c.alive = false;
        c.ping();
      }
    }
  }, 15000);
  timer.unref();
  s.on("close", () => clearInterval(timer));
  s.on("connection", (c, req) => {
    const key = req.url.slice(1);
    if (!/^[a-f0-9]{32}$/.test(key)) return c.close(4001, "invalid");
    const group = rooms.get(key) || new Set();
    if (group.size >= 2) return c.close(4002, "full");
    rooms.set(key, group);
    group.add(c);
    c.alive = true;
    c.on("pong", () => (c.alive = true));
    const presence = () =>
      group.forEach((p) =>
        p.send(JSON.stringify({ connected: group.size === 2 })),
      );
    c.on("error", () => {});
    c.on("message", (data) => {
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (!["state", "act", "item", "ack"].includes(msg?.type)) return;
      if (msg.type === "state") {
        c.until = Number(msg.until) || 0;
        delete msg.until;
        const until = Math.min(...Array.from(group, (p) => p.until || 0));
        for (const p of group)
          if (p.readyState === 1)
            p.send(
              JSON.stringify({
                type: "match",
                until: group.size === 2 && until > Date.now() ? until : 0,
              }),
            );
      }
      for (const p of group)
        if (p !== c && p.readyState === 1) {
          if (p.bufferedAmount > 16e6) c.close(4003);
          else p.send(JSON.stringify(msg));
        }
    });
    c.on("close", () => {
      group.delete(c);
      if (!group.size) rooms.delete(key);
      else presence();
    });
    presence();
  });
  return s;
}
module.exports = { serve };
if (require.main === module) serve(Number(process.env.PORT || 8787));
