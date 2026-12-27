@echo off
REM HomeShala - open the built app on this laptop. No internet needed.
cd /d "%~dp0docs"
if not exist "index.html" (
  echo The built app is missing. Run:  cd app ^&^& npm install ^&^& npm run build
  pause
  exit /b 1
)
start "HomeShala server" cmd /c "python -m http.server 8000 --bind 127.0.0.1"
timeout /t 2 >nul
start "" http://localhost:8000/
echo HomeShala is running at http://localhost:8000/ (this laptop only)
echo Close the "HomeShala server" window to stop it.
echo For a phone, use the hosted link instead - see README, Hosting.
