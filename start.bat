@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "node_modules\electron\dist\electron.exe" goto run
echo 第一次打开，正在下载 Electron，大概要几分钟，别关这个窗口……
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
call npm install --registry=https://registry.npmmirror.com
if exist "node_modules\electron\dist\electron.exe" goto run
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; $v=(Get-Content 'node_modules\electron\package.json' -Raw | ConvertFrom-Json).version; $n='electron-v'+$v+'-win32-x64.zip'; $z=Join-Path $env:TEMP $n; try { Invoke-WebRequest -UseBasicParsing -Uri ('https://npmmirror.com/mirrors/electron/'+$v+'/'+$n) -OutFile $z } catch { Invoke-WebRequest -UseBasicParsing -Uri ('https://github.com/electron/electron/releases/download/v'+$v+'/'+$n) -OutFile $z }; Expand-Archive -Force -LiteralPath $z -DestinationPath 'node_modules\electron\dist'; Set-Content -Path 'node_modules\electron\path.txt' -Value 'electron.exe' -Encoding Ascii -NoNewline; Remove-Item $z -Force"
if exist "node_modules\electron\dist\electron.exe" goto run
echo 下载没成功，把这个窗口截图发给鱼鱼。
pause
exit /b
:run
start "" "node_modules\electron\dist\electron.exe" .
