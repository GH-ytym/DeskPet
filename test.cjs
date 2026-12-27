const { serve } = require("./server.cjs"),
  WS = require("ws"),
  { once } = require("events"),
  assert = require("assert/strict");
const fs = require("fs"),
  path = require("path");
const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "gebi-mail-"));
const room = "a".repeat(32);
let s;
async function start() {
  s = serve(0, "127.0.0.1", path.join(tmp, "test.db"));
  await once(s, "listening");
}
async function connect(device, key = room) {
  const w = new WS("ws://127.0.0.1:" + s.address().port + "/" + key);
  w.list = [];
  w.on("message", (buf) => w.list.push(JSON.parse(buf)));
  w.post = (obj) => w.send(JSON.stringify(obj));
  await once(w, "open");
  w.post({ type: "hello", device: device.repeat(32) });
  return w;
}
async function expect(w, test) {
  for (let i = 0; i < 100; i++) {
    const found = w.list.find(test);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw Error("timeout " + test);
}
async function close(w) {
  w.close();
  await once(w, "close");
}
(async () => {
  await start();
  let a = await connect("1"),
    b = await connect("2"),
    c = await connect("3", "c".repeat(32));
  await expect(a, (x) => x.connected);
  await close(b);
  await expect(a, (x) => x.paired && !x.connected);
  const third = await connect("3");
  assert.equal((await once(third, "close"))[0], 4002);
  const m = {
    type: "item",
    id: "postcard",
    body: "昨天的花",
    file: { name: "test", data: "AQID" },
  };
  a.post(m);
  a.post(m);
  await expect(a, (x) => x.type === "stored");
  assert(!c.list.some((x) => x.id));
  await close(a);
  await close(c);
  s.close();
  await once(s, "close");
  await start();
  b = await connect("2");
  const got = await expect(b, (x) => x.id === m.id);
  assert.deepEqual(got, m);
  b.post({ type: "ack", id: m.id });
  await close(b);
  a = await connect("1");
  await expect(a, (x) => x.type === "ack" && x.id === m.id);
  b = await connect("2");
  await expect(b, (x) => x.connected);
  a.post(m);
  a.post({ type: "act", msg: "wave" });
  await expect(b, (x) => x.msg === "wave");
  assert(!b.list.some((x) => x.id === m.id));
  await close(a);
  await close(b);
  s.close();
  await once(s, "close");
  s = serve(0, "127.0.0.1", ":memory:", room);
  await once(s, "listening");
  const wrong = new WS(
    "ws://127.0.0.1:" + s.address().port + "/" + "b".repeat(32),
  );
  assert.equal((await once(wrong, "close"))[0], 4001);
  const host = await connect("1");
  await expect(host, (m) => m.connected === false);
  const guest = await connect("2");
  await expect(guest, (m) => m.connected);
  await close(host);
  await close(guest);
  s.close();
  await once(s, "close");
  console.log("PASS restricted local hosting");
  fs.unlinkSync(path.join(tmp, "test.db"));
  fs.rmdirSync(tmp);
  console.log(
    "PASS device binding / isolation / durable offline delivery / dedup / receipt",
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
