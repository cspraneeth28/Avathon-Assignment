@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

where py >nul 2>nul
if %errorlevel% neq 0 (
    where python >nul 2>nul
    if %errorlevel% neq 0 (
        echo [Gotcha!] Installing Python 3...
        winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
    )
)

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [Gotcha!] Installing Node.js LTS...
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
)

where ollama >nul 2>nul
if %errorlevel% neq 0 (
    echo [Gotcha!] Installing Ollama...
    winget install -e --id Ollama.Ollama --accept-package-agreements --accept-source-agreements
)

REM Refresh PATH for current session
set "PATH=%LOCALAPPDATA%\Programs\Python\Python312;%LOCALAPPDATA%\Programs\Python\Python312\Scripts;%ProgramFiles%\nodejs;%LOCALAPPDATA%\Programs\Ollama;%PATH%"

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 start_gotcha.py
) else (
    python start_gotcha.py
)
pause
