// Summarize delivery metadata only. Never read a draft, message, file name or note title.
export function album(items, selected, day, clock) {
  const names = {
    hug: "抱抱",
    wave: "招手",
    pat: "摸摸",
    gift: "送礼",
    water: "浇水",
    photo: "合照",
    note: "猫窝留言",
  };
  const human = [],
    cats = [],
    seen = new Set();
  for (const it of items) {
    if (seen.has(it.id) || !it.ok || (!it.mine && !it.op && !it.shown))
      continue;
    const at = it.createdAtLocal || it.at;
    if (!Number.isFinite(at) || day(at) !== selected) continue;
    seen.add(it.id);
    if (it.op === "house" && ["visit", "duetAI", "yarn"].includes(it.kind)) {
      cats.push({ at, label: String(it.label || "").slice(0, 32) });
      continue;
    }
    const label = !it.op
      ? it.file
        ? String(it.file.mime || "").startsWith("image/")
          ? "照片"
          : "文件"
        : "消息"
      : ["gesture", "house"].includes(it.op) && Object.hasOwn(names, it.kind)
        ? names[it.kind]
        : "";
    if (label) human.push({ at, mine: it.mine, label });
  }
  human.sort((a, b) => a.at - b.at);
  cats.sort((a, b) => a.at - b.at);
  const sent = human.filter((x) => x.mine).length,
    received = human.length - sent;
  const counts = new Map();
  for (const x of human) counts.set(x.label, (counts.get(x.label) || 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1])[0];
  const first = human[0],
    last = human.at(-1);
  const title = !first
    ? cats.length
      ? "两只猫的小日常"
      : "留一页给今天"
    : sent && received
      ? "有来有往的一天"
      : first.mine
        ? "你先捎去了心意"
        : "隔壁捎来了心意";
  const line = first
    ? clock(first.at) +
      "，" +
      (first.mine ? "你送出" : "对方送来") +
      "了「" +
      first.label +
      "」。" +
      (human.length > 1
        ? clock(last.at) +
          "，" +
          (last.mine ? "你送出" : "对方送来") +
          "了「" +
          last.label +
          "」。"
        : "")
    : cats.length
      ? "这一天没有主动递送，两只猫留下了自己的足迹。"
      : "这一天还没有送达的互动。";
  return {
    title,
    line,
    sent,
    received,
    top: top && top[1] > 1 ? top[0] + " × " + top[1] : "",
    cats: cats.length,
    lastCat: cats.at(-1)?.label || "",
    catTime: cats.length ? clock(cats.at(-1).at) : "",
  };
}
