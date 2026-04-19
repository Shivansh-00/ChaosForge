@echo off
echo ============================================
echo  ChaosForge Live Connectivity Test (HTTPS)
echo ============================================
echo.

set IP=4.187.140.164

echo [1] Frontend (https://%IP%/)
curl -skm10 https://%IP%/
echo.
echo.

echo [2] Health Check (https://%IP%/health)
curl -skm10 https://%IP%/health
echo.
echo.

echo [3] API Status (https://%IP%/api/status)
curl -skm10 https://%IP%/api/status
echo.
echo.

echo [4] API Events (https://%IP%/api/events)
curl -skm10 https://%IP%/api/events
echo.
echo.

echo [5] API Alerts (https://%IP%/api/alerts)
curl -skm10 https://%IP%/api/alerts
echo.
echo.

echo [6] API Resilience (https://%IP%/api/resilience)
curl -skm10 https://%IP%/api/resilience
echo.
echo.

echo [7] Socket.IO
curl -skm10 "https://%IP%/socket.io/?EIO=4&transport=polling"
echo.
echo.

echo [8] Grafana Proxy (https://%IP%/grafana/)
curl -skm10 https://%IP%/grafana/api/health
echo.
echo.

echo [9] Prometheus Proxy (https://%IP%/prometheus/)
curl -skm10 https://%IP%/prometheus/api/v1/status/config
echo.
echo.

echo [10] Prometheus Metrics (https://%IP%/metrics)
curl -skm10 https://%IP%/metrics
echo.
echo.

echo ============================================
echo  Test Complete
echo ============================================
