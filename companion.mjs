const digits = "零一二三四五六七八九";
function num(s) {
  if (/^\d+$/.test(s)) return +s;
  s = s.replace("两", "二");
  if (!s.includes("十")) return digits.indexOf(s);
  const [a, b] = s.split("十");
  return (a ? digits.indexOf(a) : 1) * 10 + (b ? digits.indexOf(b) : 0);
}
export function classify(s, today) {
  if (
    !s ||
    /取消|别再|不想|不要|不用|算了|没空|不去|不看|不玩|不约|别发|别送|不见|不吃|改天|不一起/.test(
      s,
    )
  )
    return null;
  if (
    /(打完|玩完|这局结束|游戏结束|排位结束|下游戏).*(发|送|给|看|说|递)/.test(s)
  )
    return { intent: "game" };
  if (
    /(忙完|休息|下班|开完会|散会|腾出手).{0,8}(再|之后|以后|后)(发|送|给|看|说|递|提醒|告诉)/.test(
      s,
    )
  )
    return { intent: "rest" };
  if (/大后天|上周|下下周|昨天|前天/.test(s)) return null;
  if (
    (s.match(/今晚|今天|明晚|明天|后天|下?周[一二三四五六日天]/g) || [])
      .length > 1
  )
    return null;
  const m = s.match(/今晚|今天|明晚|明天|后天|下?周[一二三四五六日天]/);
  if (
    m &&
    /一起|咱俩|我们俩|咱们|约个|约吗|见面|碰头|会合|老地方|点半?见|开黑吗|要不要/.test(
      s,
    )
  ) {
    const date = new Date(today + "T00:00:00Z"),
      word = m[0];
    let delta = word.startsWith("明") ? 1 : word === "后天" ? 2 : 0;
    if (word.includes("周")) {
      delta =
        "一二三四五六日".indexOf(word.at(-1).replace("天", "日")) -
        ((date.getUTCDay() + 6) % 7);
      if (delta < 0 || word.startsWith("下")) delta += 7;
    }
    date.setUTCDate(date.getUTCDate() + delta);
    const stamp = s.match(
      /([零一二三四五六七八九十两\d]{1,3})(?:点|[:：])(半|\d{1,2})?/,
    );
    let time = "";
    if (stamp) {
      let h = num(stamp[1]),
        min = stamp[2] === "半" ? 30 : +(stamp[2] || 0);
      if (/晚|下午|中午|傍晚/.test(s) && h < 12) h += 12;
      if (h < 0 || h > 23 || min > 59) return null;
      time = String(h).padStart(2, "0") + ":" + String(min).padStart(2, "0");
    }
    return { intent: "plan", date: date.toISOString().slice(0, 10), time };
  }
  if (/抱抱|拥抱|抱一下/.test(s)) return { intent: "hug" };
  if (/晚安|睡啦|先睡了/.test(s)) return { intent: "night" };
  return null;
}
export function topics(notes, items, now) {
  const list = [],
    seen = new Set();
  function add(text, shared, id) {
    if (
      typeof text !== "string" ||
      text.length > 70 ||
      /密码|验证码|码是|https?:|www\.|\d{7}|取消|不想|不用|不了|不看|没空|不要/.test(
        text,
      )
    )
      return;
    if (!shared && !/一起|要不要|想去|想看|约不约/.test(text)) return;
    const tag = /电影|追剧/.test(text)
      ? "电影"
      : /游戏|开黑|联机/.test(text)
        ? "游戏"
        : /散步|旅行|公园|逛街/.test(text)
          ? "出门"
          : /吃饭|火锅|晚餐|吃个/.test(text)
            ? "吃饭"
            : shared
              ? "约定"
              : null;
    if (!tag || seen.has(tag)) return;
    seen.add(tag);
    list.push({
      id,
      tag,
      draft: shared
        ? "我们约的「" + text + "」还按原计划吗？"
        : {
            电影: "要不要一起看个电影？",
            游戏: "要不要一起玩一局？",
            出门: "找个时间一起出去走走？",
            吃饭: "要不要约个饭？",
          }[tag],
    });
  }
  for (const n of notes)
    if (
      n.kind === "共同" &&
      !n.done &&
      !n.deleted &&
      (!n.due || Date.parse(n.due) >= now)
    )
      add(n.title, true, n.id);
  for (const i of items.slice(-80).reverse())
    if (
      !i.op &&
      !i.file &&
      (i.mine ? i.ok && i.when === "立即送" : i.shown) &&
      now - i.at < 7 * 86400000
    )
      add(i.body, false, i.id);
  return list.slice(0, 4);
}
export function diary(events) {
  const minutes = Math.floor(
    events.reduce((a, e) => a + (e.ms || 0), 0) / 60000,
  );
  const count = (re) => events.filter((e) => re.test(e.msg)).length;
  return [
    [minutes, "一起专注", "分钟"],
    [count(/^成功递送/), "送出", "份心意"],
    [count(/^收到(文件|留言)/), "收到", "份心意"],
    [count(/^两只猫一起坐/), "串门", "次"],
  ]
    .filter(([n]) => n)
    .map(([n, v, u]) => v + " " + n + " " + u)
    .join("，");
}
