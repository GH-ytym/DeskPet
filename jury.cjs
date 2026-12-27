// Optional competition build. Pairing, chat and files stay on the local relay.
// Only the same structured scene data as a normal decision may leave the demo.
const { requestData, validate } = require("./agent.cjs");

module.exports = function juryRelay(dir) {
  let room, device;
  try {
    ({ room, device } = JSON.parse(
      require("node:fs").readFileSync(require("node:path").join(dir, ".env.jury"), "utf8"),
    ));
  } catch {
    return null;
  }
  if (![room, device].every((v) => /^[a-f0-9]{32}$/.test(v))) return null;
  const WebSocket = require("ws");
  return (input) => new Promise((resolve) => {
    if (input?.type !== "scene") return resolve(null);
    const data = requestData(input);
    if (!data?.choices.length) return resolve(null);
    const req = require("node:crypto").randomUUID();
    const socket = new WebSocket("wss://124.220.23.245/gebi/" + room, {
      handshakeTimeout: 4500, maxPayload: 65536,
    });
    let sent = false, done = false;
    const timer = setTimeout(() => end(null), 7800);
    function end(result) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(result);
      socket.terminate();
    }
    const send = (msg) => socket.send(JSON.stringify(msg));
    socket.on("open", () => send({ type: "hello", device }));
    socket.on("message", (raw) => {
      try {
        const m = JSON.parse(raw);
        if (!sent && m.ai === true) {
          sent = true;
          send({ type: "agent", req, input: data });
        } else if (m.type === "decision" && m.req === req) {
          end(validate(data, m.result));
        } else if (m.ai === false) end(null);
      } catch {
        end(null);
      }
    });
    socket.on("error", () => end(null));
    socket.on("close", () => end(null));
  });
};
