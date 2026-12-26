const assert = require("node:assert/strict");
const { decide, requestData } = require("./agent.cjs");
(async () => {
  const { classify, topics, diary } = await import("./companion.mjs");
  const today = "2026-12-25";
  assert.deepEqual(classify("明晚八点一起看电影", today), {
    intent: "plan",
    date: "2026-12-26",
    time: "20:00",
  });
  assert.equal(classify("周六一起吃饭", today).date, "2026-12-26");
  assert.equal(classify("下周一下午两点半见", today).time, "14:30");
  assert.equal(classify("不要抱抱", today), null);
  assert.equal(classify("这局结束再看", today).intent, "game");
  assert.equal(classify("下班再说", today).intent, "rest");
  const now = Date.now(),
    movie = { at: now, body: "想看电影", shown: true };
  assert.deepEqual(
    topics(
      [
        { kind: "自己", title: "私密" },
        { kind: "共同", done: true, title: "完成" },
      ],
      [
        movie,
        movie,
        { ...movie, body: "一起开黑", shown: false },
        { ...movie, body: "一起吃饭", file: {} },
        { ...movie, body: "一起散步 https://x" },
      ],
      now,
    ).map((x) => x.tag),
    ["电影"],
  );
  assert.equal(
    diary([{ msg: "共同专注", ms: 61000 }, { msg: "收到留言 · 立即送" }]),
    "一起专注 1 分钟，收到 1 份心意",
  );
  const scene = {
    type: "scene",
    choices: ["ticket", "quiet", "shell"],
    topics: ["电影", "私密"],
    event: "free",
    key: "private",
    history: "private",
  };
  const draft = { type: "intent", draft: "明天下午见", day: today };
  let calls = 0;
  const reply = (value) => async (url, opts) => {
    calls++;
    assert.equal(url, "https://api.deepseek.com/chat/completions");
    assert.equal(opts.headers.Authorization, "Bearer test");
    assert(!opts.body.includes("private") && !opts.body.includes("私密"));
    assert.equal(JSON.parse(opts.body).model, "deepseek-flash");
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: value } }] }),
    };
  };
  const mock = (input, x) => decide(input, "test", reply(JSON.stringify(x)));
  assert.equal(await decide(scene, "", reply("{}")), null);
  assert.equal(await mock({ ...draft, draft: "验证码 123456" }, {}), null);
  assert.equal(calls, 0);
  assert.deepEqual(
    await mock(scene, { action: "ticket", index: 0, extra: "irrelevant" }),
    { action: "ticket", index: 0 },
  );
  assert.equal(await mock(scene, { action: "ticket", index: 1 }), null);
  assert.equal(await mock(scene, { action: "shell" }), null);
  assert.equal(await mock(draft, { intent: "plan", date: "2027-02-30" }), null);
  assert.equal(
    await mock(draft, { intent: "plan", date: "2026-12-26", time: "25:00" }),
    null,
  );
  assert.equal(
    (await mock(draft, { intent: "plan", date: "2026-12-26", time: "14:00" }))
      .time,
    "14:00",
  );
  assert.equal(await decide(scene, "test", reply("bad json")), null);
  assert.equal(
    await decide(scene, "test", async () => {
      throw Error("offline");
    }),
    null,
  );
  console.log("PASS agent intent, memory, diary, privacy, mock API, fallback");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
