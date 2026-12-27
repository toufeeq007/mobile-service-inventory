@echo off
rem ========================================================================
rem Mobile Service Centre - Shop Startup Script
rem ========================================================================
rem 1. Checks/activates the Python virtual environment
rem 2. Runs a quick backup on startup if today's backup doesn't exist yet
rem 3. Prints the PC's local Wi-Fi IP address for technicians
rem 4. Starts uvicorn on 0.0.0.0:8000
rem ========================================================================

setlocal enabledelayedexpansion

rem ---- Configuration ----
set "APP_DIR=%~dp0"
set "BACKEND_DIR=%APP_DIR%backend"
set "VENV_DIR=%BACKEND_DIR%\.venv"
set "DB_FILE=%BACKEND_DIR%\data\service_centre.db"
set "BACKUP_DIR=%BACKEND_DIR%backups"
set "PORT=8000"

cd /d "%BACKEND_DIR%"

echo ========================================================================
echo  Mobile Service Centre - Starting Shop Server
echo ========================================================================
echo.

rem ---- Step 1: Check/activate Python virtual environment ----
echo [1/4] Checking Python virtual environment...
if exist "%VENV_DIR%\Scripts\activate.bat" (
    call "%VENV_DIR%\Scripts\activate.bat"
    echo   Virtual environment activated: %VENV_DIR%
) else (
    echo   WARNING: Virtual environment not found at %VENV_DIR%
    echo   Using system Python instead.
)

rem ---- Verify Python and uvicorn are available ----
python --version >nul 2>&1
if errorlevel 1 (
    echo   ERROR: Python is not installed or not in PATH.
    pause
    exit /b 1
)

where uvicorn >nul 2>&1
if errorlevel 1 (
    echo   ERROR: uvicorn is not installed. Run: pip install -r backend/app/requirements.txt
    pause
    exit /b 1
)

rem ---- Step 2: Run a quick backup if today's backup doesn't exist ----
echo [2/4] Checking today's backup...
python -c "
from pathlib import Path
import sys
sys.path.insert(0, r'%BACKEND_DIR%')
from app.utils.backup import backup_exists_today, perform_backup
if not backup_exists_today():
    try:
        p = perform_backup()
        print('   Backup created:', p.name)
    except Exception as e:
        print('   Backup skipped:', e)
else:
    print('   Today backup already exists.')
" 2>&1

rem ---- Step 3: Print the PC's local Wi-Fi IP address ----
echo [3/4] Detecting local Wi-Fi IP address...
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr "IPv4"') do (
    set "IP=%%a"
    set "IP=!IP: =!"
    echo   Local URL: http://!IP!:%PORT%
    echo   Technicians can open: http://!IP!:%PORT% on their phones
)
echo.

rem ---- Step 4: Start uvicorn ----
echo [4/4] Starting Uvicorn on 0.0.0.0:%PORT% ...
echo   Press Ctrl+C to stop the server.
echo ========================================================================
echo.

python -m uvicorn app.main:app --host 0.0.0.0 --port %PORT%

endlocal
