// This module is only shipped on the show branch. Never change a normal profile.
const fs = require("node:fs"),
  path = require("node:path");
const choices = { first: [5, 8, 15, 30, 0], gap: [15, 30, 60, 120] };
function booth(app, profiles) {
  const file = path.join(app.getPath("userData"), "booth.json");
  const timing = { first: 8, gap: 30 };
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const k of Object.keys(choices))
      if (choices[k].includes(saved[k])) timing[k] = saved[k];
  } catch {}
  const dispatch = (w, action) => {
    if (!w.isDestroyed())
      w.webContents.send("pet-command", { action, timing, armed });
  };
  const all = (action) => {
    for (const { w } of profiles.values()) dispatch(w, action);
  };
  function change(key, value) {
    timing[key] = value;
    try {
      fs.writeFileSync(file, JSON.stringify(timing));
    } catch {
      all("unsaved");
    }
    for (const { controls } of profiles.values()) controls.refreshTray();
    all("timing");
  }
  const keys = [
    ["cuddle", "串门碰爪"],
    ["yarn", "一起玩球"],
    ["glow", "追萤火虫"],
    ["nap", "依偎打盹"],
    ["hug", "送抱抱"],
    ["photo", "送示例图"],
    ["nest", "共同猫窝"],
    ["pause", "暂停 / 继续自主展示"],
    ["reset", "展示复位"],
    ["judge", "现在判断 · DeepSeek"],
    ["album", "今日回忆录"],
  ];
  const { globalShortcut } = require("electron");
  let armed = false,
    failed = [],
    last = 0,
    lastAction = "";
  function enable(on) {
    globalShortcut.unregisterAll();
    armed = on;
    failed = [];
    if (on)
      keys.forEach(([action], i) => {
        const key = "F" + (i + 1);
        const trigger = () => {
          const w = profiles.values().next().value?.w;
          if (!w || (action === lastAction && Date.now() - last < 480)) return;
          lastAction = action;
          last = Date.now();
          dispatch(w, action);
        };
        if (!globalShortcut.register(key, trigger)) {
          failed.push(key);
          globalShortcut.register("Control+Alt+" + key, trigger);
        }
      });
    for (const { controls } of profiles.values()) controls.refreshTray();
    all("armed");
  }
  app.on("will-quit", () => globalShortcut.unregisterAll());
  function actions(w) {
    const submenu = (k) =>
      choices[k].map((value) => ({
        id: k + value,
        label: value ? value + " 秒" : "恢复日常",
        type: "radio",
        checked: timing[k] === value,
        click: () => change(k, value),
      }));
    return [
      {
        id: "keys",
        label:
          "演示快捷键 F1–F11" +
          (failed.length ? " · 被占用 " + failed.join(" ") : ""),
        type: "checkbox",
        checked: armed,
        click: () => enable(!armed),
      },
      {
        label: w.paused ? "快捷展示 · 已暂停" : "快捷展示",
        submenu: keys.map(([id, label], i) => ({
          id: "key" + (i + 1),
          label:
            (failed.includes("F" + (i + 1)) ? "Ctrl+Alt+" : "") +
            "F" +
            (i + 1) +
            "   " +
            (id === "pause"
              ? w.paused
                ? "继续自主展示"
                : "暂停自主展示"
              : label),
          click: () => dispatch(w, id),
        })),
      },
      ...[
        ["visit", "串门"],
        ["hug", "抱抱"],
        ["ball", "传球"],
      ].map(([id, label]) => ({ id, label, click: () => dispatch(w, id) })),
      { type: "separator" },
      { label: "首次等待", submenu: submenu("first") },
      { label: "后续间隔", enabled: !!timing.first, submenu: submenu("gap") },
      { id: "reset", label: "复位本机展示", click: () => all("reset") },
      { type: "separator" },
    ];
  }
  return {
    timing,
    actions,
    enable,
    get armed() {
      return armed;
    },
  };
}
module.exports = booth;
