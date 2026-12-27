Unicode true
RequestExecutionLevel user
Name "RemoteLove · 鼠标互动更新"
OutFile "release\RemoteLove-Update.exe"
InstallDir "$LOCALAPPDATA\Programs\GebiShow"
Page instfiles
Section
IfFileExists "$INSTDIR\NextDoor.exe" 0 missing
IfFileExists "$INSTDIR\resources\app\booth.cjs" 0 missing
SetOutPath "$INSTDIR\resources\app\dist\assets"
File "dist\assets\*"
SetOutPath "$INSTDIR\resources\app"
File "main.cjs"
File "booth.cjs"
File "jury.cjs"
SetOutPath "$INSTDIR\resources\app\dist"
File "dist\index.html"
IfSilent done
SetOutPath "$INSTDIR"
IfFileExists "$APPDATA\Gebi-Show-Pair\home.db" 0 normal
Exec '"$INSTDIR\NextDoor.exe" --paired-show'
Goto done
normal:
Exec '"$INSTDIR\NextDoor.exe" --home --booth-idle'
Goto done
missing:
SetErrorLevel 2
Abort "请先安装双机版，再运行此更新。"
done:
SectionEnd
