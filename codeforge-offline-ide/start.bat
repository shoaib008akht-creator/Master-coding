@echo off
cd /d "%~dp0"
set PORT=%1
if "%PORT%"=="" set PORT=8080
echo Starting CodeForge Offline IDE on http://127.0.0.1:%PORT% ...
start "" "http://127.0.0.1:%PORT%"
python server.py --host 127.0.0.1 --port %PORT%
pause
