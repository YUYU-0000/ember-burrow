@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo 第一次打开，正在下载 Electron，大概要几分钟，别关这个窗口……
  set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
  call npm install --registry=https://registry.npmmirror.com
  if not exist "node_modules\electron\dist\electron.exe" powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $v=(Get-Content 'node_modules\electron\package.json' -Raw | ConvertFrom-Json).version; $n='electron-v'+$v+'-win32-x64.zip'; $z=Join-Path $env:TEMP $n; $urls=@(('https://npmmirror.com/mirrors/electron/'+$v+'/'+$n),('https://github.com/electron/electron/releases/download/v'+$v+'/'+$n)); foreach($u in $urls){ try { Invoke-WebRequest -UseBasicParsing -Uri $u -OutFile $z; break } catch { } }; Expand-Archive -Force $z 'node_modules\electron\dist'; Set-Content -NoNewline 'node_modules\electron\path.txt' 'electron.exe'"
  if not exist "node_modules\electron\dist\electron.exe" (
    echo 下载没成功，把这个窗口截图发给鱼鱼。
    pause
    exit /b
  )
)
start "" "node_modules\electron\dist\electron.exe" .
