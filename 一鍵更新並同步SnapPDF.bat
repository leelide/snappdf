@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\update-all.ps1"
if %errorlevel% neq 0 (
  echo.
  echo [錯誤] 更新過程發生異常，請查看上方訊息。
  pause
  exit /b %errorlevel%
)
echo.
pause
