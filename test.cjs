const { serve } = require("./server.cjs"),
  WS = require("ws"),
  { once } = require("events"),
  assert = require("assert/strict");
(async () => {
  const server = serve(0, "127.0.0.1");
  await once(server, "listening");
  const open = (k = "a") =>
    new WS("ws://127.0.0.1:" + server.address().port + "/" + k.repeat(32));
  const a = open(),
    b = open(),
    c = open("b");
  await Promise.all([a, b, c].map((x) => once(x, "open")));
  assert.equal((await once(open(), "close"))[0], 4002);
  let leaked = false;
  c.on("message", (x) => {
    if (x.toString().includes("original")) leaked = true;
  });
  const data = once(b, "message");
  a.send(JSON.stringify({ type: "act", msg: "original" }));
  assert.equal(JSON.parse((await data)[0]).msg, "original");
  await new Promise((r) => setTimeout(r, 100));
  assert(!leaked);
  for (const x of [a, b, c]) x.terminate();
  server.close();
  console.log("PASS relay");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
