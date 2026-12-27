InitPluginsDir
SetOutPath "$PLUGINSDIR"
DetailPrint "正在从国内镜像下载桌面运行环境，约 130 MB…"
File "..\runtime.curl"
nsExec::ExecToLog '"$SYSDIR\curl.exe" -q -K runtime.curl'
Pop $0
StrCmp $0 "0" +2
Abort "下载失败，请检查网络后重试"
nsExec::ExecToLog '"$SYSDIR\cmd.exe" /D /C copy /b part0+part1+part2+part3+part4+part5+part6+part7 runtime.zip'
Pop $0
StrCmp $0 "0" +2
Abort "下载失败，请检查网络后重试"
DetailPrint "校验运行环境…"
nsExec::ExecToStack '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$$f=[IO.File]::OpenRead($\'runtime.zip$\');[Console]::Write([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($$f)).Replace($\'-$\',$\'$\'))"'
Pop $0
Pop $1
StrCmp $1 "3464537fa4be6b7b073f1c9b694ac2eb1f632d6ec36f6eeac9e00d8a279f188c" +2
Abort "运行环境校验失败，已停止安装"
CreateDirectory "$INSTDIR"
nsExec::ExecToLog '"$SYSDIR\tar.exe" -xf runtime.zip -C "$INSTDIR"'
Pop $0
StrCmp $0 "0" +2
Abort "解压失败，请检查空间或使用完整版"
ClearErrors
CopyFiles /SILENT "$INSTDIR\electron.exe" "$INSTDIR\NextDoor.exe"
IfErrors 0 +2
Abort "请先退出RemoteLove再重新安装"
Delete "$INSTDIR\electron.exe"
