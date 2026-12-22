@echo off
chcp 65001 >nul
title ContentOS
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto :nonode
node src\server.js --open
if errorlevel 1 pause
exit /b
:nonode
echo.
echo   ContentOS braucht Node.js. Installiere es einmal mit:
echo.
echo     winget install OpenJS.NodeJS.LTS
echo.
echo   Danach dieses Fenster schliessen und start.cmd noch einmal oeffnen.
echo.
pause
