@echo off
title Le Fief
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable. Installez la version LTS depuis https://nodejs.org puis relancez.
  pause
  exit /b 1
)
node demarrer.mjs
echo.
echo Le Fief est arrete.
pause
