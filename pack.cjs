const fs = require("node:fs"),
  p = require("node:path");
const dest = "release/resources/app";
if (!fs.existsSync("release/NextDoor.exe")) {
  fs.cpSync("node_modules/electron/dist", "release", { recursive: true });
  fs.renameSync("release/electron.exe", "release/NextDoor.exe");
}
fs.mkdirSync(dest, { recursive: true });
for (const name of [
  "package.json",
  "main.cjs",
  "preload.cjs",
  "dist",
  "server.cjs",
  "node_modules/ws",
  "verify.cjs",
])
  fs.cpSync(name, p.join(dest, name), { recursive: true });
fs.writeFileSync(
  "release/Demo.cmd",
  '@echo off\r\nstart "" "%~dp0NextDoor.exe" --demo\r\n',
);
fs.writeFileSync(
  "release/Relay.cmd",
  '@echo off\r\ncd /d "%~dp0resources\\app"\r\nset ELECTRON_RUN_AS_NODE=1\r\n"%~dp0NextDoor.exe" server.cjs\r\npause\r\n',
);
fs.copyFileSync("README.md", "release/README.md");
