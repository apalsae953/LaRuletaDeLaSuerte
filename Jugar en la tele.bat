@echo off
title La ruleta de la suerte
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Hace falta Node.js. Se descarga gratis en https://nodejs.org
  pause
  exit /b 1
)
start "" http://localhost:8123/tele
node servidor.js
pause
