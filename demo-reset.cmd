@echo off
chcp 65001 >nul
rem 清空並重建示範資料（data\uupon.db），點數、票券、活動都回到初始狀態。
cd /d "%~dp0"
echo 這會清空目前的示範資料，點數、票券、活動都回到初始狀態。
choice /m "確定要重建嗎"
if errorlevel 2 exit /b 0
call "%~dp0scripts\use-node22.cmd"
if errorlevel 1 (
  pause
  exit /b 1
)
if not exist node_modules call npm.cmd install --ignore-scripts --no-audit --no-fund
call npm.cmd run seed
if errorlevel 1 (
  echo 重建失敗，請把上面的訊息複製給開發人員。
  pause
  exit /b 1
)
echo 完成。如果網站正在執行，重新整理瀏覽器即可。
pause
