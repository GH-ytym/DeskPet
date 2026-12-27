const fs = require("node:fs"),
  path = require("node:path");
const { decide, requestData } = require("./agent.cjs");
function relayAgent(db) {
  const dir = process.env.CREDENTIALS_DIRECTORY;
  if (!dir || !process.env.GEBI_AI_ROOMS) return null;
  const secret = fs.readFileSync(path.join(dir, "deepseek"), "utf8").trim();
  const permitted = new Set(
    fs
      .readFileSync(process.env.GEBI_AI_ROOMS, "utf8")
      .split(/\s+/)
      .filter((v) => /^[a-f0-9]{32}$/.test(v)),
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS ai_usage(day TEXT PRIMARY KEY, calls INTEGER NOT NULL)",
  );
  const active = new Set(),
    cooldown = new Map();
  const allowed = (room) => !!secret && permitted.has(room);
  async function ask(room, device, x) {
    if (
      !allowed(room) ||
      active.has(device) ||
      Date.now() < (cooldown.get(device) || 0)
    )
      return null;
    const safe = requestData(x);
    if (!safe || (safe.type === "scene" && !safe.choices.length)) return null;
    const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const budget = db
      .prepare(
        "INSERT INTO ai_usage(day,calls) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET calls=calls+1 WHERE calls<1200",
      )
      .run(day);
    if (!budget.changes) return null;
    cooldown.set(device, Date.now() + 2500);
    active.add(device);
    try {
      return await decide(x, secret);
    } finally {
      active.delete(device);
    }
  }
  return { allowed, ask };
}
module.exports = relayAgent;
