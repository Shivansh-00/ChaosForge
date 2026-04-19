@echo off
setlocal
echo.
echo  ==================================================
echo   ChaosForge v2.0 -- One-Click Start (Docker)
echo  ==================================================
echo.

:: Check Docker
docker version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Docker is not running. Please start Docker Desktop first.
    pause
    exit /b 1
)

:: Start the full stack
echo [1/2] Starting full ChaosForge stack...
cd /d "%~dp0\.."
docker compose up --build -d

echo.
echo [2/2] Waiting for services to initialize...
timeout /t 10 /nobreak >nul

echo.
echo  ==================================================
echo   All services running!
echo  ==================================================
echo.
echo   Dashboard:    http://localhost:3001
echo   Backend API:  http://localhost:3000
echo   Grafana:      http://localhost:3002  (admin / chaosforge)
echo   Prometheus:   http://localhost:9090
echo   AlertManager: http://localhost:9093
echo   Kafka UI:     http://localhost:8080
echo.
echo   To stop:  docker compose down
echo  ==================================================
echo.

:: Open the dashboard
start http://localhost:3001
pause
