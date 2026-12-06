@echo off
cd /d "%~dp0"
title ORGANIC motor
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js saknas pa datorn.
  echo   En sida oppnas nu: ladda ner LTS-versionen och installera den.
  echo   Starta sedan start.bat igen.
  start "" https://nodejs.org/en/download
  echo.
  pause
  exit /b
)
if not exist node_modules\@solana\spl-token (
  echo.
  echo   Installerar det motorn behover. Tar en minut...
  call npm install --no-audit --no-fund --loglevel=error
  if errorlevel 1 (
    echo   Installationen misslyckades. Kolla internet och forsok igen.
    pause
    exit /b
  )
)
node menu.js
pause
