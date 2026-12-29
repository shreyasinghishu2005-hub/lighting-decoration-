# SmartGlow Integrated Localhost Server Launcher
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path "backend\.venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment and installing dependencies..."
    python -m venv backend\.venv
    backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
}

if (-not (Test-Path "frontend\dist\index.html")) {
    Write-Host "Building React dashboard bundle..."
    Push-Location frontend
    npm install
    npm run build
    Pop-Location
}

Write-Host "Starting SmartGlow Central Server on http://127.0.0.1:8000 ..."
backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
