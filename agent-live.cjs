const { decide } = require("./agent.cjs");
const { parseEnv } = require("node:util");
const { readFileSync } = require("node:fs");
const key =
  process.env.DEEPSEEK_API_KEY ||
  parseEnv(readFileSync(".env.local", "utf8")).DEEPSEEK_API_KEY;
if (!key) throw Error("未设置 DEEPSEEK_API_KEY");
const samples = [
  ["咱俩后天晚上七点半在电影院门口碰头吧", "plan", "2026-12-28", "19:30"],
  ["等他忙完再给他看", "rest"],
  ["先别打扰他，等他手头的事情告一段落再把这句话送过去", "rest"],
  ["等这盘排位结束再递过去", "game"],
  ["明晚八点一起看电影", "plan", "2026-12-27", "20:00"],
  ["下周二傍晚六点老地方碰头", "plan", "2026-12-29", "18:00"],
  ["明天不看电影了", "none"],
  ["我明天八点要开会", "none"],
  ["今晚想抱抱你", "hug"],
  ["晚安啦，明儿见", "night"],
  ["最近有空再聚", "none"],
  ["周日咱们去公园散步吧", "plan", "2026-12-27", ""],
];
(async () => {
  let score = 0;
  for (const [draft, intent, date, time] of samples) {
    const d = await decide({ type: "intent", draft, day: "2026-12-26" }, key);
    if (d?.intent === intent && d.date === date && d.time === time) score++;
    else console.log("Mismatch", draft, d);
  }
  console.log("Intent", score, "/", samples.length);
  if (score !== samples.length) process.exitCode = 1;
  for (const event of ["break", "match", "free", "solo"]) {
    const d = await decide(
      {
        type: "scene",
        event,
        choices: [
          "quiet",
          "stretch",
          "groom",
          "pounce",
          ...(["free", "match"].includes(event)
            ? ["highfive", "yarn", "ticket"]
            : []),
        ],
        topics: ["电影"],
      },
      key,
    );
    console.log(event, d?.action);
    if (!d) process.exitCode = 1;
  }
})();
