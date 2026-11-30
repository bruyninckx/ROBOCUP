@echo off
rem ROBOCUS T79 (30 Nov 2026): the balance re-measure. Kev: "remeasure balance yes".
rem Double-click it in your ROBOCUS folder (tools\rebalance.cmd). It fights the whole matchup table again with next gen on
rem (parts that fly off, damage levels, the new body shapes), exactly as the game's fights run, with the game files that are in
rem this folder. It uses all logical processors but one, at low priority (the PC stays usable, just slower).
rem Close the window to stop; double-click again to go on where it stopped (no fight is lost or done twice).
rem It writes ONLY into rebalance-results\ in this folder (and, if the physics library is missing, installs it in there).
rem It does not pull, switch branches or change any game file. At the end: DONE and the two files to send back.
rem docs\robocus-rebalance.md says more. Needs Node.js (already used by play-latest).
setlocal
title ROBOCUS balance re-measure - leave this window open
cd /d "%~dp0.."
if not exist "tools\damage-lab\rebalance.js" (echo This file must stay in the tools folder of your ROBOCUS folder. & pause & exit /b 1)
where node >nul 2>nul || (echo Node.js is not installed. Get it from nodejs.org, then double-click this again. & pause & exit /b 1)
where git >nul 2>nul && (
  git fetch -q origin main >nul 2>nul
  for /f %%a in ('git rev-parse HEAD 2^>nul') do set HERE=%%a
  for /f %%a in ('git rev-parse origin/main 2^>nul') do set GH=%%a
)
if defined GH if not "%HERE%"=="%GH%" (
  echo.
  echo Your ROBOCUS folder is not the latest game on GitHub. The measure should run on the latest game.
  echo Close this window, double-click play-latest once ^(it updates the folder^), then double-click this again.
  set /p GOON=Or type y and Enter to measure this folder as it is anyway: 
)
if defined GH if not "%HERE%"=="%GH%" if /i not "%GOON%"=="y" exit /b 1
if not exist "node_modules\planck" if not exist "rebalance-results\lib\node_modules\planck" (
  echo Installing the physics library into rebalance-results\lib once ^(a minute^)...
  call npm install --prefix "%CD%\rebalance-results\lib" --no-package-lock --no-save --loglevel=error planck@1.4.3
)
set "NODE_PATH=%CD%\rebalance-results\lib\node_modules"
echo.
node tools\damage-lab\rebalance.js
if errorlevel 1 (echo. & echo Stopped before the end. Double-click again to go on. & pause & exit /b 1)
node tools\damage-lab\rebalance-report.js rebalance-results --final
echo.
pause
