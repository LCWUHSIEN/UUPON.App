@echo off
chcp 65001 >nul
rem 由 demo-start.cmd 與 demo-reset.cmd 呼叫：找可用的 Node.js（22 或 24）。
rem 電腦上沒有合適的版本，就下載免安裝版 Node.js 22 到專案的 .tools 資料夾，只在這個視窗使用，不改動電腦設定。
set "NODE_VERSION=v22.24.0"
set "NODE_SHA256=4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366"
set "TOOLS_DIR=%~dp0..\.tools"
set "NODE_DIR=%TOOLS_DIR%\node-%NODE_VERSION%-win-x64"
set "NODE_URL=https://nodejs.org/dist/%NODE_VERSION%/node-%NODE_VERSION%-win-x64.zip"

if exist "%NODE_DIR%\node.exe" goto :use_portable

where node >nul 2>nul
if errorlevel 1 goto :download
set "NODE_MAJOR="
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR goto :download
if %NODE_MAJOR% GEQ 22 if %NODE_MAJOR% LEQ 24 exit /b 0
echo 電腦上的 Node.js 是 %NODE_MAJOR% 版，這個專案需要 22 或 24 版。

:download
echo 下載免安裝版 Node.js %NODE_VERSION%（約 30 MB，只放在專案的 .tools 資料夾）...
if not exist "%TOOLS_DIR%" mkdir "%TOOLS_DIR%"
set "NODE_ZIP=%TOOLS_DIR%\node.zip"
curl.exe -fL -o "%NODE_ZIP%" "%NODE_URL%"
if errorlevel 1 goto :fail
certutil -hashfile "%NODE_ZIP%" SHA256 | findstr /i "%NODE_SHA256%" >nul
if errorlevel 1 (
  echo 下載的檔案檢查碼不符，已刪除。
  del "%NODE_ZIP%"
  goto :fail
)
tar.exe -xf "%NODE_ZIP%" -C "%TOOLS_DIR%"
if errorlevel 1 goto :fail
del "%NODE_ZIP%"

:use_portable
set "PATH=%NODE_DIR%;%PATH%"
echo 使用免安裝版 Node.js %NODE_VERSION%。
exit /b 0

:fail
echo 無法自動下載 Node.js。可以手動下載 %NODE_URL%
echo 解壓縮到專案的 .tools 資料夾，讓 .tools\node-%NODE_VERSION%-win-x64\node.exe 存在，再重新執行。
exit /b 1
