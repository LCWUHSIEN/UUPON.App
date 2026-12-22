@echo off
chcp 65001 >nul
rem 在 Windows 雙擊啟動示範網站。用 npm.cmd，不受 PowerShell 的指令碼執行原則限制。
rem 電腦上的 Node.js 不是 22 或 24 版時，會自動改用免安裝版（見 scripts\use-node22.cmd）。
cd /d "%~dp0"

call "%~dp0scripts\use-node22.cmd"
if errorlevel 1 goto :fail

rem --ignore-scripts：資料庫套件已附 Windows 現成檔案，跳過編譯，電腦不必裝 Visual Studio。
echo [1/3] 安裝套件...
call npm.cmd install --ignore-scripts --no-audit --no-fund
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

:fail
echo.
echo 啟動失敗，請把上面的訊息複製給開發人員。
pause
exit /b 1
