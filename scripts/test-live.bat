@echo off
echo ============================================
echo  ChaosForge Live Connectivity Test
echo ============================================
echo.

echo [1] Frontend (http://4.188.101.68/)
curl -sm10 http://4.188.101.68/nginx-health
echo.
echo.

echo [2] API Proxy (http://4.188.101.68/api/status)
curl -sm10 http://4.188.101.68/api/status
echo.
echo.

echo [3] Socket.IO
curl -sm10 "http://4.188.101.68/socket.io/?EIO=4&transport=polling"
echo.
echo.

echo [4] Grafana Proxy (http://4.188.101.68/grafana/)
curl -sm10 http://4.188.101.68/grafana/api/health
echo.
echo.

echo [5] Prometheus Proxy (http://4.188.101.68/prometheus/)
curl -sm10 http://4.188.101.68/prometheus/api/v1/status/config
echo.
echo.

echo [6] Backend Direct (http://20.204.224.209/health)
curl -sm10 http://20.204.224.209/health
echo.
echo.

echo ============================================
echo  Test Complete
echo ============================================
