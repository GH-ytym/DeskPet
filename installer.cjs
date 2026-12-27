const fs = require("fs"),
  path = require("path");
const pair = process.argv.includes("--pair");
const online = pair || process.argv.includes("--online");
const room = process.env.GEBI_PAIR_ROOM;
if (pair && !/^[0-9a-f]{32}$/.test(room || "")) throw Error("Missing room");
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
  'Name "RemoteLove · 摆摊版"',
  'OutFile "Gebi-Show-Setup-x64.exe"',
  'InstallDir "$LOCALAPPDATA\\Programs\\GebiShow"',
  "SetCompressor zlib",
  "Page instfiles",
  "UninstPage uninstConfirm",
  "UninstPage instfiles",
  "Section",
  ...(pair
    ? [
        'IfFileExists "$INSTDIR\\NextDoor.exe" 0 download',
        'IfFileExists "$INSTDIR\\resources\\app\\booth.cjs" runtimeReady download',
        "download:",
      ]
    : []),
  ...(online ? [fs.readFileSync("online.nsh", "utf8")] : []),
  "runtimeReady:",
  ...files
    .filter((f) => !online || f.startsWith("resources\\app\\"))
    .flatMap((f) => [
      'SetOutPath "$INSTDIR\\' + path.dirname(f) + '"',
      'File "..\\release\\' + f + '"',
    ]),
  "IfSilent done",
  'SetOutPath "$INSTDIR"',
  'WriteUninstaller "$INSTDIR\\Uninstall.exe"',
  'CreateShortcut "$DESKTOP\\RemoteLove双机.lnk" "$INSTDIR\\NextDoor.exe" "--home"',
  'CreateShortcut "$SMPROGRAMS\\RemoteLove双机.lnk" "$INSTDIR\\NextDoor.exe" "--home"',
  'CreateShortcut "$SMPROGRAMS\\RemoteLove单机演示.lnk" "$INSTDIR\\NextDoor.exe" "--demo"',
  'WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GebiShow" "DisplayName" "RemoteLove · 摆摊版"',
  'WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GebiShow" "UninstallString" \' "$INSTDIR\\Uninstall.exe" \'',
  ...(pair
    ? [
        'CreateShortcut "$DESKTOP\\RemoteLove联调.lnk" "$INSTDIR\\NextDoor.exe" "--paired-show"',
        'System::Call \'kernel32::SetEnvironmentVariable(t "GEBI_PAIR_ROOM",t "' +
          room +
          "\")i.r0'",
        "Exec '\"$INSTDIR\\NextDoor.exe\" --paired-show'",
      ]
    : []),
  "done:",
  "SectionEnd",
  'Section "Uninstall"',
  'Delete "$DESKTOP\\RemoteLove双机.lnk"',
  'Delete "$SMPROGRAMS\\RemoteLove单机演示.lnk"',
  'Delete "$SMPROGRAMS\\RemoteLove双机.lnk"',
  'Delete "$DESKTOP\\RemoteLove联调.lnk"',
  'DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GebiShow"',
  ...files.map((f) => 'Delete "$INSTDIR\\' + f + '"'),
  ...dirs
    .sort((a, b) => b.length - a.length)
    .map((f) => 'RMDir "$INSTDIR\\' + f + '"'),
  'Delete "$INSTDIR\\Uninstall.exe"',
  'RMDir "$INSTDIR"',
  "SectionEnd",
];
const output = pair
  ? "Gebi-Link.exe"
  : online
    ? "Gebi-Fast.exe"
    : "Gebi-Show-Setup-x64.exe";
fs.writeFileSync(
  "dist/setup.nsi",
  script.join("\r\n").replace("Gebi-Show-Setup-x64.exe", output),
);
require("child_process").execFileSync(
  process.env.MAKENSIS ||
    path.join(
      process.env.LOCALAPPDATA,
      "electron-builder/Cache/nsis/nsis-3.0.4.1/makensis.exe",
    ),
  ["/INPUTCHARSET", "UTF8", "dist/setup.nsi"],
  { stdio: "inherit" },
);
fs.copyFileSync("dist/" + output, "release/" + output);
