@echo off
setlocal
cd /d "%~dp0"
if not defined PORT set "PORT=3000"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

curl -s -m 5 -o nul http://localhost:%PORT%/
if not errorlevel 1 (
  echo Port %PORT% is already in use. Opening http://localhost:%PORT%
  if not defined NO_OPEN start "" http://localhost:%PORT%
  exit /b 0
)

if not exist "node_modules\next\package.json" (
  echo Installing packages. This happens only the first time.
  call npx -y pnpm@12.3.4 install --frozen-lockfile
  if errorlevel 1 (
    echo Install failed. Check the messages above.
    pause
    exit /b 1
  )
)

if not defined NO_OPEN start "" /b powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){try{$null=Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 http://localhost:%PORT%/;Start-Process http://localhost:%PORT%/;break}catch{Start-Sleep 1}}"

echo Starting http://localhost:%PORT%  (press Ctrl+C to stop)
call npm run dev -- -H 127.0.0.1 -p %PORT%
if errorlevel 1 pause
