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
app.setName("RemoteLove");
if (/^RemoteLove-Show\.exe$/i.test(path.basename(process.execPath)) &&
    !process.argv.some(a => ["--verify","--demo","--home","--paired-show"].includes(a))) {
  process.argv.push("--demo","--jury");
}
const agentPreview = process.argv.includes("--agent-preview"),
  preview = agentPreview || process.argv.includes("--portal-preview"),
  demo = preview || process.argv.includes("--demo"),
  test = process.argv.includes("--verify");
const jury = demo && !preview && process.argv.includes("--jury");
const pairedShow = !demo && !test && process.argv.includes("--paired-show");
let demoPort;
const cloudRoom =
  test && process.argv.includes("--public-test")
    ? process.env.GEBI_TEST_ROOM ||
      require("node:crypto").randomBytes(16).toString("hex")
    : "";
let booth;
const { classifyApp, sensedState } = require("./activity.cjs");
let sampled = false;
let activity = "未知",
  locked = false,
  worker;
const profiles = new Map();
function readDeepSeekKey() {
  if (jury) return process.env.DEEPSEEK_API_KEY?.trim();
  if (demo || test) return;
  if (process.env.DEEPSEEK_API_KEY?.trim())
    return process.env.DEEPSEEK_API_KEY.trim();
  const root = app.isPackaged ? path.resolve(__dirname, "../../..") : __dirname;
  if (app.isPackaged && !fs.existsSync(path.join(root, "agent.cjs"))) return;
  try {
    const local = fs.readFileSync(path.join(root, ".env.local"), "utf8");
    return require("node:util").parseEnv(local).DEEPSEEK_API_KEY?.trim();
  } catch {
    return;
  }
}
const deepseekKey = readDeepSeekKey();
const judge = jury && !deepseekKey ? require("./jury.cjs")(__dirname) : null;
delete process.env.DEEPSEEK_API_KEY;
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
  for (const event of ["show", "hide", "minimize", "restore"]) {
    w.on(event, () => {
      if (!w.webContents.isDestroyed())
        w.webContents.send(
          "pet-command",
          event === "hide" || event === "minimize" ? "suspended" : "resumed",
        );
    });
  }
  const hide = () => {
    w.webContents.send("pet-command", "pet");
    w.hide();
  };
  const exit = () => {
    w.allowExit = true;
    w.close();
  };
  const actions = [
    { label: "自主互动", click: () => cmd("auto") },
    { label: "双猫动作", click: () => cmd("together") },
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
  tray.setToolTip(
    "RemoteLove · 摆摊" +
      (id === "home" ? "" : id === "A" ? " · 栗子 A" : " · 橘子 B"),
  );
  tray.on("click", restore);
  const refreshTray = () => {
    const context = Menu.buildFromTemplate([
      ...booth.actions(w),
      { label: "显示桌宠", click: restore },
      ...actions,
    ]);
    tray.setContextMenu(context);
    if (test) w.testMenu = context;
  };
  refreshTray();
  const menu = Menu.buildFromTemplate(actions);
  w.on("close", (e) => {
    if (!quitting && !w.allowExit) {
      e.preventDefault();
      restore();
    }
  });
  w.once("closed", () => tray.destroy());
  return { menu, hide, restore, tray, refreshTray };
}
if (test || preview || jury)
  app.setPath(
    "userData",
    fs.mkdtempSync(path.join(app.getPath("temp"), "gebi-")),
  );
else {
  const folder = path.join(
    app.getPath("appData"),
    pairedShow ? "Gebi-Show-Pair" : "Gebi-Show",
  );
  fs.mkdirSync(folder, { recursive: true });
  app.setPath("userData", folder);
}
booth = require("./booth.cjs")(app, profiles);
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
$parent=Get-Process -Id ${process.pid} -ErrorAction Stop
while(!$parent.HasExited){
 [uint32]$procId=0
 [void][ActiveWindow]::GetWindowThreadProcessId([ActiveWindow]::GetForegroundWindow(),[ref]$procId)
 if($procId -eq ${process.pid}){if(!$previous){$previous="unknown";$previous}}else{
   $name=(Get-Process -Id $procId -ErrorAction SilentlyContinue).ProcessName
   if(!$name){$name='unknown'}
   if($name -ne $previous){$name; $previous=$name}
 }
 Start-Sleep -Milliseconds 900
}`;
  worker = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true },
  );
  worker.on("error", () => (activity = "未知"));
  worker.once("close", () => {
    activity = "未知";
    sampled = false;
    if (!quitting)
      setTimeout(() => {
        if (!quitting) sense();
      }, 10000).unref();
  });
  require("node:readline")
    .createInterface({ input: worker.stdout })
    .on("line", (line) => {
      activity = classifyApp(line);
      sampled = true;
    });
}
const interfaces = () =>
  Object.entries(require("node:os").networkInterfaces()).flatMap(
    ([name, addresses]) =>
      addresses
        .filter((a) => {
          const [x, y] = a.address.split(".").map(Number);
          return (
            a.family === "IPv4" &&
            !a.internal &&
            (x === 10 ||
              (x === 192 && y === 168) ||
              (x === 172 && y >= 16 && y <= 31) ||
              (x === 100 && y >= 64 && y <= 127))
          );
        })
        .map((a) => ({ name, address: a.address })),
  );
let localServer;
function stopLocal() {
  if (!localServer) return;
  for (const client of localServer.clients) client.terminate();
  localServer.close();
  localServer = null;
}
ipcMain.handle("api", async ({ sender }, op, a, b) => {
  const profile = profiles.get(sender.id);
  if (!profile) return;
  const { db, id, w, controls } = profile;
  if (op === "pauseStatus") {
    w.paused = !!a;
    controls.refreshTray();
    return;
  }
  if (op === "interfaces") return interfaces();
  if (op === "stopLocal" && id === "home") return stopLocal();
  if (op === "host" && id === "home") {
    if (
      !interfaces().some((i) => i.address === a) ||
      typeof b !== "string" ||
      !/^[0-9a-f]{32}$/.test(b)
    )
      return false;
    if (localServer?.address()?.address === a && localServer.room === b)
      return true;
    stopLocal();
    try {
      const s = require("./server.cjs").serve(
        8787,
        a,
        path.join(app.getPath("userData"), "local-room.db"),
        b,
      );
      s.room = b;
      localServer = s;
      await require("node:events").once(s, "listening");
      return true;
    } catch {
      stopLocal();
      return false;
    }
  }
  if (op === "booth" && typeof a === "boolean") return booth.enable(a);
  if (op === "sample") {
    const image = fs.readFileSync(path.join(__dirname, "visit.png"));
    return {
      name: "RemoteLove.png",
      mime: "image/png",
      size: image.length,
      data: image.toString("base64"),
    };
  }
  if (op === "presentNest") {
    // Only requested by the local F7 / tray command. Ordinary pet events never steal focus.
    if (w.isMinimized()) w.restore();
    w.show();
    w.moveTop();
    w.focus();
    w.webContents.invalidate();
    return;
  }
  if (op === "menu") controls.menu.popup({ window: w });
  if (op === "hide") controls.hide();
  if (op === "restore") controls.restore();
  const key = deepseekKey;
  if (op === "agent") {
    if (
      !w.isVisible() ||
      (!key && !judge) ||
      profile.pending ||
      Date.now() < (profile.nextRequest || 0)
    )
      return null;
    try {
      const stored = JSON.parse(
        db.prepare("select data from state where k=1").get()?.data || "{}",
      );
      if (!stored.cloud) return null;
      profile.pending = true;
      profile.nextRequest = Date.now() + 2000;
      if (judge) return await judge(JSON.parse(a));
      return await require("./agent.cjs").decide(JSON.parse(a), key);
    } catch {
      return null;
    } finally {
      profile.pending = false;
    }
  }
  if (op === "load")
    return {
      id,
      demo,
      demoPort,
      pairedShow,
      showIdle: process.argv.includes("--booth-idle"),
      initialRoom:
        pairedShow && /^[a-f0-9]{32}$/.test(process.env.GEBI_PAIR_ROOM || "")
          ? process.env.GEBI_PAIR_ROOM
          : "",
      cloudRoom,
      testDevice: test && cloudRoom ? process.env["GEBI_TEST_" + id] : null,
      armed: booth.armed,
      timing:
        (!test ||
          process.argv.includes("--booth") ||
          process.argv.includes("--keys")) &&
        !preview
          ? booth.timing
          : null,
      preview,
      agentPreview,
      jury,
      hasKey: !!key || !!judge,
      test,
      home: process.argv.includes("--home"),
      json: db.prepare("select data from state where k=1").get()?.data,
    };
  if (op === "store")
    return db.prepare("insert or replace into state values(1,?)").run(a);
  if (op === "sense") {
    const idle = powerMonitor.getSystemIdleTime();
    return {
      state: sensedState(activity, idle, locked),
      ready:
        sampled ||
        (test && !process.argv.includes("--sensor")) ||
        (preview && !agentPreview),
      locked,
    };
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
      hint: [Math.max(264, Number(b) || 0), 188],
      chat: [326, 438],
      bar: [326, 201],
      arc: [310, 310],
      popup: [330, 442],
      nest: [392, 510],
      full: [424, 604],
    };
    const [width, height] = (
      sizes[a] || [typeof b === "number" ? b : 132, 132]
    ).map((n, i) => Math.min(n, i ? area.height : area.width));
    const anchor = w.rightSide ? old.x + 132 : old.x + old.width;
    // Pick a side once per encounter. Never slide the resident to make room.
    const roomLeft = anchor - width >= area.x;
    const roomRight = anchor - 132 + width <= area.x + area.width;
    const choosing = old.height !== 132 || old.width === 132;
    w.rightSide =
      a === true &&
      width > 132 &&
      roomRight &&
      (!roomLeft || (choosing ? Math.random() < 0.5 : w.rightSide));
    const target = {
      x: Math.max(
        area.x,
        Math.min(
          area.x + area.width - width,
          anchor - (w.rightSide ? 132 : width),
        ),
      ),
      y: Math.max(
        area.y,
        Math.min(area.y + area.height - height, old.y + old.height - height),
      ),
      width,
      height,
    };
    if (Object.keys(target).some((k) => target[k] !== old[k])) {
      w.setBounds(target);
      if (a === "nest" || a === "full") w.webContents.invalidate();
    }
    return !!w.rightSide;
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
  if (test && id === "A")
    db.prepare("insert or ignore into state values(1,?)").run(
      JSON.stringify({
        notes: [
          { title: "旧版备忘", kind: "自己", date: "2026-01-01", id: "legacy" },
        ],
      }),
    );
  const { width, height, x, y } = screen.getPrimaryDisplay().workArea;
  const w = new BrowserWindow({
    width: 132,
    height: 132,
    x:
      x +
      Math.max(0, preview ? width / 2 + 118 - i * 370 : width - 158 - i * 456),
    y: y + Math.max(0, preview ? height / 2 - 66 : height - 154),
    ...(demo && !preview && !test ? {
      x: x + Math.max(0,Math.round(width * (i ? 0.825 : 0.58))-66),
      y: y + Math.max(0,height - 280)
    } : {}),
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
  if (demo && !preview) {
    const title = "RemoteLove · " + (i ? "橘子" : "栗子");
    w.on("page-title-updated", (e) => e.preventDefault());
    w.setTitle(title);
  }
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
    w.webContents.on("console-message", (e) => console.log(id, e.message));
  w.loadFile(path.join(__dirname, "dist/index.html"));
  return w;
}
app.whenReady().then(async () => {
  powerMonitor.on("lock-screen", () => (locked = true));
  powerMonitor.on("unlock-screen", () => (locked = false));
  if (
    (!test && (!preview || agentPreview)) ||
    (test && process.argv.includes("--sensor"))
  )
    sense();
  if ((demo && !preview) || (test && process.argv.includes("--keys")))
    booth.enable(true);
  if (demo || test) {
    const srv = require("./server.cjs").serve(
      0,
      "127.0.0.1",
      path.join(app.getPath("userData"), "demo-relay.db"),
    );
    srv.on("error", () =>
      dialog.showErrorBox("演示端口被占用", "请先退出已打开的演示。"),
    );
    {
      await require("node:events").once(srv, "listening");
      demoPort = srv.address().port;
    }
    const a = open("A", 0),
      b = open("B", 1);
    if (test) require("./verify.cjs")(a, b, app);
  } else open("home", 0);
});
app.on("before-quit", () => {
  quitting = true;
  stopLocal();
  worker?.kill();
});
app.on("window-all-closed", () => app.quit());
