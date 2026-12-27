const fs = require("node:fs"),
  p = require("node:path");
const dest = "release/resources/app";
if (!fs.existsSync("release/NextDoor.exe")) {
  fs.cpSync("node_modules/electron/dist", "release", { recursive: true });
  fs.renameSync("release/electron.exe", "release/NextDoor.exe");
}
fs.mkdirSync(dest, { recursive: true });
// Retire only Vite-generated, hashed assets from earlier local builds.
const assets = p.join(dest, "dist", "assets");
if (fs.existsSync(assets))
  for (const f of fs.readdirSync(assets)) {
    if (
      /^index-[\w-]+\.(css|js)$/.test(f) &&
      !fs.existsSync(p.join("dist/assets", f))
    )
      fs.unlinkSync(p.join(assets, f));
  }
for (const name of [
  "package.json",
  "visit.png",
  "main.cjs",
  "jury.cjs",
  "booth.cjs",
  "agent.cjs",
  "relay-agent.cjs",
  "activity.cjs",
  "preload.cjs",
  "dist",
  "server.cjs",
  "node_modules/ws",
  "verify.cjs",
])
  fs.cpSync(name, p.join(dest, name), { recursive: true });
fs.writeFileSync(
  "release/Agent.cmd",
  '@echo off\r\nstart "" "%~dp0NextDoor.exe" --agent-preview\r\n',
);
fs.writeFileSync(
  "release/Portal.cmd",
  '@echo off\r\nstart "" "%~dp0NextDoor.exe" --portal-preview\r\n',
);
fs.writeFileSync(
  "release/Demo.cmd",
  '@echo off\r\nstart "" "%~dp0NextDoor.exe" --demo\r\n',
);
fs.writeFileSync(
  "release/Relay.cmd",
  '@echo off\r\ncd /d "%~dp0resources\\app"\r\nset ELECTRON_RUN_AS_NODE=1\r\n"%~dp0NextDoor.exe" server.cjs\r\npause\r\n',
);
for (const file of [
  "README.md",
  "陪伴Agent计划.md",
  "第二版计划.md",
  "第三版开发计划.md",
  "pose.png",
  "side.png",
  "rear.png",
  "lie.png",
  "pat.png",
  "fastbar.png",
  "received.png",
  "flight.png",
  "visit.png",
  "gift.png",
  "reply.png",
  "dates.png",
  "later.png",
  "arc.png",
  "home.png",
  "bar.png",
  "calendar.png",
  "outfit.png",
])
  if (fs.existsSync(file)) fs.copyFileSync(file, p.join("release", file));

fs.copyFileSync("release/Demo.cmd", "release/Show.cmd");
