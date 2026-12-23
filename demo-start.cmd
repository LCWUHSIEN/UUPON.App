@echo off
chcp 65001 >nul
rem 在 Windows 雙擊啟動示範網站。用 npm.cmd，不受 PowerShell 的指令碼執行原則限制。
rem 電腦上的 Node.js 不是 22 或 24 版時，會自動改用免安裝版（見 scripts\use-node22.cmd）。
cd /d "%~dp0"
rem 由 demo-phone.cmd 呼叫時帶入 phone，讓同一個 Wi-Fi 的手機也能開啟。
set "UUPON_DEV=dev"
if "%~1"=="phone" set "UUPON_DEV=dev:phone"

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
if "%~1"=="phone" echo 手機請開啟下方 Network 後面的網址。防火牆詢問時，請允許「私人網路」。
echo 關閉這個視窗或按 Ctrl+C 即可停止。
start "" cmd /c "timeout /t 6 >nul & start http://127.0.0.1:5173/"
call npm.cmd run %UUPON_DEV%
goto :eof

:fail
echo.
echo 啟動失敗，請把上面的訊息複製給開發人員。
pause
exit /b 1
