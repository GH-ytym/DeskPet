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
    if (!w.isDestroyed()) w.webContents.send("pet-command", { action, timing });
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
  return { timing, actions };
}
module.exports = booth;
