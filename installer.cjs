const fs = require("fs"),
  path = require("path");
const online=process.argv.includes("--online");
const files = [],
  dirs = [];
function collect(root, dir = "") {
  for (const f of fs.readdirSync(path.join(root, dir), {
    withFileTypes: true,
  })) {
    const src = path.join(dir, f.name);
    if (f.isDirectory()) {
      collect(root, src);
      dirs.push(src);
    } else files.push(src === "electron.exe" ? "NextDoor.exe" : src);
  }
}
collect("node_modules/electron/dist");
collect("release", "resources/app");
dirs.push("resources/app");
const script = [
  "Unicode true",
  "RequestExecutionLevel user",
  'Name "隔壁 · 摆摊版"',
  'OutFile "Gebi-Show-Setup-x64.exe"',
  'InstallDir "$LOCALAPPDATA\\Programs\\GebiShow"',
  "SetCompressor zlib",
  "Page instfiles",
  "UninstPage uninstConfirm",
  "UninstPage instfiles",
  "Section",
  ...(online?[fs.readFileSync("online.nsh","utf8")]:[]),
  ...files.filter(f=>!online||f.startsWith("resources\\app\\")).flatMap((f) => [
    'SetOutPath "$INSTDIR\\' + path.dirname(f) + '"',
    'File "..\\release\\' + f + '"',
  ]),
  "IfSilent done",
  'SetOutPath "$INSTDIR"',
  'WriteUninstaller "$INSTDIR\\Uninstall.exe"',
  'CreateShortcut "$DESKTOP\\隔壁双机.lnk" "$INSTDIR\\NextDoor.exe" "--home"',
  'CreateShortcut "$SMPROGRAMS\\隔壁单机演示.lnk" "$INSTDIR\\NextDoor.exe" "--demo"',
  'WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GebiShow" "DisplayName" "隔壁 · 摆摊版"',
  'WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GebiShow" "UninstallString" \' "$INSTDIR\\Uninstall.exe" \'',
  "done:",
  "SectionEnd",
  'Section "Uninstall"',
  'Delete "$DESKTOP\\隔壁双机.lnk"',
  'Delete "$SMPROGRAMS\\隔壁单机演示.lnk"',
  'DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GebiShow"',
  ...files.map((f) => 'Delete "$INSTDIR\\' + f + '"'),
  ...dirs
    .sort((a, b) => b.length - a.length)
    .map((f) => 'RMDir "$INSTDIR\\' + f + '"'),
  'Delete "$INSTDIR\\Uninstall.exe"',
  'RMDir "$INSTDIR"',
  "SectionEnd",
];
const output=online?"Gebi-Fast.exe":"Gebi-Show-Setup-x64.exe";
fs.writeFileSync("dist/setup.nsi", script.join("\r\n").replace("Gebi-Show-Setup-x64.exe",output));
require("child_process").execFileSync(
  process.env.MAKENSIS ||
    path.join(
      process.env.LOCALAPPDATA,
      "electron-builder/Cache/nsis/nsis-3.0.4.1/makensis.exe",
    ),
  ["/INPUTCHARSET", "UTF8", "dist/setup.nsi"],
  { stdio: "inherit" },
);
fs.copyFileSync(
  "dist/"+output,
  "release/"+output,
);
