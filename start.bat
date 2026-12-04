@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" (
  echo 第一次打开，正在下载 Electron，大概要几分钟，别关这个窗口……
  set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
  call npm install --allow-scripts=electron --registry=https://registry.npmmirror.com
  if not exist "node_modules\electron\dist\electron.exe" if exist "node_modules\electron\install.js" node "node_modules\electron\install.js"
  if not exist "node_modules\electron\dist\electron.exe" (
    echo 下载没成功，把这个窗口截图发给鱼鱼。
    pause
    exit /b
  )
)
start "" "node_modules\electron\dist\electron.exe" .
