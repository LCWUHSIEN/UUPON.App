@echo off
chcp 65001 >nul
rem 雙擊啟動示範網站，並讓同一個 Wi-Fi 的手機也能開啟。
call "%~dp0demo-start.cmd" phone
