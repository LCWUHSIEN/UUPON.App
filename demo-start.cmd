@echo off
chcp 65001 >nul
rem 在 Windows 雙擊啟動示範網站。用 npm.cmd，不受 PowerShell 的指令碼執行原則限制。
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo 找不到 Node.js。請安裝 Node.js 22 或 24：https://nodejs.org/
  goto :fail
)
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 22 goto :badnode
if %NODE_MAJOR% GTR 24 goto :badnode

echo [1/3] 安裝套件...
call npm.cmd install --no-audit --no-fund
if errorlevel 1 goto :fail

if not exist "data\uupon.db" (
  echo [2/3] 第一次啟動，建立示範資料...
  call npm.cmd run seed
  if errorlevel 1 goto :fail
) else (
  echo [2/3] 沿用現有資料。要從頭開始，請先雙擊 demo-reset.cmd。
)

echo [3/3] 啟動網站。會員端 http://127.0.0.1:5173/ ，管理端 http://127.0.0.1:5173/admin
echo 關閉這個視窗或按 Ctrl+C 即可停止。
start "" cmd /c "timeout /t 6 >nul & start http://127.0.0.1:5173/"
call npm.cmd run dev
goto :eof

:badnode
echo 目前的 Node.js 是 %NODE_MAJOR% 版，這個專案需要 22 或 24 版。
:fail
echo.
echo 啟動失敗，請把上面的訊息複製給開發人員。
pause
exit /b 1
