@echo off
rem Starts GT Degree Planner in its own window. Plans autosave to the "saves" folder next to this file.
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo GT Degree Planner needs Node.js to run as an app and to autosave to a file.
  echo Install it from https://nodejs.org and start this again,
  echo or open index.html in a browser to use the planner without it.
  pause
  exit /b 1
)
powershell -NoProfile -WindowStyle Hidden -Command "Start-Process node -ArgumentList 'launcher/server.mjs %*' -WindowStyle Hidden"
