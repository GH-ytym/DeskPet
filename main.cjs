const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  nativeImage,
  ipcMain,
  screen,
  powerMonitor,
  dialog,
  shell,
} = require("electron");
const path = require("path"),
  fs = require("fs"),
  { spawn } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const demo = process.argv.includes("--demo"),
  test = process.argv.includes("--verify");
let activity = "未知",
  locked = false,
  worker;
const profiles = new Map();
let quitting = false;
function setupMenu(w, id) {
  const pixels = Buffer.alloc(32 * 32 * 4);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const dx = Math.abs(x - 15.5);
      if (
        dx ** 2 / 202 + (y - 17) ** 2 / 142 < 1 ||
        (dx > 5 && dx < 13 && y > 14 - dx && y < 13)
      ) {
        const eye = y >= 14 && y <= 18 && dx >= 5 && dx < 8;
        pixels.writeUInt32LE(eye ? 0xffffffff : 0xff7355cc, (y * 32 + x) * 4);
      }
    }
  const tray = new Tray(
    nativeImage.createFromBitmap(pixels, { width: 32, height: 32 }),
  );
  const cmd = (v) => {
    w.webContents.send("pet-command", v);
    w.show();
    w.focus();
  };
  const restore = () => cmd("pet");
  const hide = () => {
    w.webContents.send("pet-command", "pet");
    w.hide();
  };
  const exit = () => {
    w.allowExit = true;
    w.close();
  };
  const actions = [
    { label: "打开主页", click: () => cmd("home") },
    { label: "聊天", click: () => cmd("chat") },
    { label: "抚摸", click: () => cmd("petting") },
    { label: "休眠 / 唤醒", click: () => cmd("sleep") },
    { label: "开始 / 停止漫游", click: () => cmd("roam") },
    { label: "配对与设置", click: () => cmd("settings") },
    { type: "separator" },
    { label: "挂起到后台", click: hide },
    { label: "退出", click: exit },
  ];
  tray.setToolTip("隔壁" + (id === "home" ? "" : " · " + id));
  tray.on("click", restore);
  tray.setContextMenu(
    Menu.buildFromTemplate([{ label: "显示桌宠", click: restore }, ...actions]),
  );
  const menu = Menu.buildFromTemplate(actions);
  w.on("close", (e) => {
    if (!quitting && !w.allowExit) {
      e.preventDefault();
      restore();
    }
  });
  w.once("closed", () => tray.destroy());
  return { menu, hide, restore, tray };
}
if (test)
  app.setPath(
    "userData",
    fs.mkdtempSync(path.join(app.getPath("temp"), "gebi-")),
  );
function sense() {
  const script = `
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class ActiveWindow {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
}
'@
while($true){
 $procId=0
 [void][ActiveWindow]::GetWindowThreadProcessId([ActiveWindow]::GetForegroundWindow(),[ref]$procId)
 (Get-Process -Id $procId -ErrorAction SilentlyContinue).ProcessName
 Start-Sleep 3
}`;
  worker = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true },
  );
  worker.on("error", () => (activity = "未知"));
  worker.stdout.on("data", (d) => {
    const n = d.toString().trim().toLowerCase();
    activity = /^(code|devenv|idea64|pycharm64|cursor|webstorm64)$/.test(n)
      ? "编程"
      : /^(winword|excel|powerpnt|wps|et|wpp|onenote|acrord32)$/.test(n)
        ? "办公"
        : /^(cs2|valorant.*|league of legends|genshinimpact|dota2|minecraft.*)$/.test(
              n,
            )
          ? "游戏"
          : /^(vlc|spotify|cloudmusic|qqmusic|potplayer.*|bilibili)$/.test(n)
            ? "娱乐"
            : /^(chrome|msedge|firefox|brave)$/.test(n)
              ? "浏览"
              : "未知";
  });
}
ipcMain.handle("api", async ({ sender }, op, a, b) => {
  const { db, id, w, controls } = profiles.get(sender.id);
  if (op === "menu") controls.menu.popup({ window: w });
  if (op === "hide") controls.hide();
  if (op === "restore") controls.restore();
  if (op === "load")
    return {
      id,
      demo,
      test,
      home: process.argv.includes("--home"),
      json: db.prepare("select data from state where k=1").get()?.data,
    };
  if (op === "store")
    return db.prepare("insert or replace into state values(1,?)").run(a);
  if (op === "sense") {
    const idle = powerMonitor.getSystemIdleTime();
    return locked || idle >= 600 ? "离开" : idle >= 120 ? "发呆" : activity;
  }
  if (op === "drag" && Number.isFinite(a) && Number.isFinite(b)) {
    const point = screen.getCursorScreenPoint(),
      area = screen.getDisplayNearestPoint(point).workArea;
    w.setPosition(
      Math.round(
        Math.max(
          area.x,
          Math.min(area.x + area.width - w.getBounds().width, point.x - a),
        ),
      ),
      Math.round(
        Math.max(
          area.y,
          Math.min(area.y + area.height - w.getBounds().height, point.y - b),
        ),
      ),
    );
  }
  if (op === "step" && w.isVisible() && w.getBounds().height === 132) {
    const r = w.getBounds(),
      s = screen.getDisplayMatching(r).workArea;
    const x = Math.max(
      s.x,
      Math.min(s.x + s.width - r.width, r.x + (a < 0 ? -2 : 2)),
    );
    if (x === r.x) return false;
    w.setPosition(x, r.y);
    return true;
  }
  if (op === "size") {
    const old = w.getBounds(),
      area = screen.getDisplayMatching(old).workArea;
    const sizes = {
      chat: [326, 444],
      bar: [326, 201],
      arc: [310, 310],
      popup: [330, 442],
      full: [424, 604],
    };
    const [width, height] = (sizes[a] || [b ? 264 : 132, 132]).map((n, i) =>
      Math.min(n, i ? area.height : area.width),
    );
    w.setBounds({
      x: Math.max(
        area.x,
        Math.min(area.x + area.width - width, old.x + old.width - width),
      ),
      y: Math.max(
        area.y,
        Math.min(area.y + area.height - height, old.y + old.height - height),
      ),
      width,
      height,
    });
  }
  if (op === "quit") w.close();
  if (
    op === "link" &&
    /^https?:\/\//i.test(a) &&
    (
      await dialog.showMessageBox(w, {
        message: "打开外部网页？",
        detail: a,
        buttons: ["取消", "打开"],
      })
    ).response === 1
  )
    await shell.openExternal(new URL(a).href);
  if (op === "save") {
    const out = await dialog.showSaveDialog(w, {
      defaultPath: path.basename(a).replace(/[<>:"|?*]/g, "_"),
    });
    if (out.filePath)
      await fs.promises.writeFile(out.filePath, Buffer.from(b, "base64"));
  }
  if (op === "report" && test) console.log(id, a);
});
function open(id, i) {
  const db = new DatabaseSync(path.join(app.getPath("userData"), id + ".db"));
  db.exec("create table if not exists state(k integer primary key,data text)");
  const { width, height, x, y } = screen.getPrimaryDisplay().workArea;
  const w = new BrowserWindow({
    width: 132,
    height: 132,
    x: x + Math.max(0, width - 158 - i * 456),
    y: y + Math.max(0, height - 154),
    transparent: true,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    show: false,
    paintWhenInitiallyHidden: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      backgroundThrottling: false,
    },
  });
  if (!test) w.once("ready-to-show", () => w.showInactive());
  const key = w.webContents.id;
  profiles.set(key, { db, id, w, controls: setupMenu(w, id) });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  w.on("closed", () => {
    db.close();
    profiles.delete(key);
  });
  if (test)
    w.webContents.on("console-message", (_, m) => console.log(id, m.message));
  w.loadFile(path.join(__dirname, "dist/index.html"));
  return w;
}
app.whenReady().then(async () => {
  powerMonitor.on("lock-screen", () => (locked = true));
  powerMonitor.on("unlock-screen", () => (locked = false));
  if (!test) sense();
  if (demo || test) {
    const srv = require("./server.cjs").serve(18787, "127.0.0.1");
    srv.on("error", () =>
      dialog.showErrorBox("演示端口被占用", "请先退出已打开的演示。"),
    );
    const a = open("A", 0),
      b = open("B", 1);
    if (test) require("./verify.cjs")(a, b, app);
  } else open("home", 0);
});
app.on("before-quit", () => {
  quitting = true;
  worker?.kill();
});
app.on("window-all-closed", () => app.quit());
