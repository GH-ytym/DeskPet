const assert = require("node:assert/strict");
const { decide, requestData } = require("./agent.cjs");
(async () => {
  const { classifyApp, sensedState } = require("./activity.cjs");
  for (const [group, apps] of Object.entries({
    编程: [
      "Code",
      "Code - Insiders",
      "GoLand64",
      "idea64",
      "Cursor",
      "pycharm64",
      "WindowsTerminal",
    ],
    办公: ["WINWORD", "WPS", "EXCEL", "notepad", "POWERPNT"],
    游戏: [
      "VALORANT-Win64-Shipping",
      "cs2",
      "Dota2",
      "GenshinImpact",
      "League of Legends",
    ],
    娱乐: ["QQMusic", "VLC", "CloudMusic", "KuGou", "PotPlayerMini64"],
    浏览: ["msedge", "Firefox", "Chrome", "explorer"],
    未知: ["", "javaw", "unrelated"],
  }))
    for (const name of apps) assert.equal(classifyApp(name), group, name);
  for (const [idle, expected] of [
    [119, "编程"],
    [120, "发呆"],
    [599, "发呆"],
    [600, "离开"],
  ])
    assert.equal(sensedState("编程", idle, false), expected);
  assert.equal(sensedState("娱乐", 180, false), "娱乐");
  assert.equal(sensedState("游戏", 180, false), "游戏");
  assert.equal(sensedState("游戏", 1, true), "离开");
  console.log("PASS process categories, inactivity thresholds and lock");
  const { classify, topics, diary } = await import("./companion.mjs");
  const { album } = await import("./album.mjs");
  const events = [
    { id: 1, mine: true, ok: true, at: 1, op: "gesture", kind: "hug" },
    { id: 2, mine: false, ok: true, at: 2, shown: true, body: "secret" },
    { id: 3, at: 3, ok: true, op: "house", kind: "visit", label: "猫咪相遇" },
    { id: 4, at: 1, ok: false, mine: true },
    { id: 5, at: 6, ok: true, mine: true },
  ];
  const book = album(
    [...events, events[0]],
    "day",
    (n) => (n < 4 ? "day" : "next"),
    String,
  );
  assert.deepEqual([book.sent, book.received, book.cats], [1, 1, 1]);
  assert(!JSON.stringify(book).includes("secret"));
  console.log("PASS daily album counts, privacy, date selection, dedup");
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
  for (const text of [
    "我明天八点要开会",
    "明天不看电影了",
    "明天还是后天一起去",
    "我明天去吃饭",
    "今天不见面了",
    "等我下班一起看电影",
  ])
    assert.equal(classify(text, today), null);
  assert.equal(
    classify("咱俩后天晚上七点半在电影院门口碰头吧", today).time,
    "19:30",
  );
  assert.equal(classify("等他忙完再给他看", today).intent, "rest");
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
