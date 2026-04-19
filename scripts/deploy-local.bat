@echo off
setlocal enabledelayedexpansion

set MINIKUBE="C:\Program Files\Kubernetes\Minikube\minikube.exe"

echo ============================================
echo   ChaosForge - Local K8s Deployment
echo ============================================
echo.

:: Step 1: Check cluster is running
echo [1/8] Checking Minikube cluster...
kubectl cluster-info >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Minikube cluster not running. Start it first.
    exit /b 1
)
echo       Cluster is running.
echo.

:: Step 2: Load Docker image into Minikube
echo [2/8] Loading chaosforge-backend image into Minikube...
%MINIKUBE% image load chaosforge-backend:latest
echo       Image loaded.
echo.

:: Step 3: Create namespaces
echo [3/8] Creating namespaces...
kubectl apply -f k8s\namespace-monitoring.yaml
echo.

:: Step 4: Deploy the app
echo [4/8] Deploying ChaosForge application...
kubectl apply -f k8s\deployment.yaml
kubectl apply -f k8s\service.yaml
echo.

:: Step 5: Deploy monitoring stack
echo [5/8] Deploying Prometheus + AlertManager + Grafana...
kubectl apply -f monitoring\prometheus.yaml
kubectl apply -f monitoring\alertmanager.yaml
:: Create dashboard ConfigMap from actual JSON file
kubectl delete configmap grafana-dashboard -n monitoring 2>nul
kubectl create configmap grafana-dashboard -n monitoring --from-file=chaosforge.json=monitoring\grafana-dashboard.json
kubectl apply -f monitoring\grafana.yaml
echo.

:: Step 6: Apply LitmusChaos RBAC
echo [6/8] Applying LitmusChaos RBAC...
kubectl apply -f chaos\rbac.yaml
echo.

:: Step 7: Wait for pods to be ready
echo [7/8] Waiting for pods to be ready...
echo       Waiting for chaos-app...
kubectl rollout status deployment/chaos-app --timeout=120s 2>nul
echo       Waiting for prometheus...
kubectl rollout status deployment/prometheus -n monitoring --timeout=120s 2>nul
echo       Waiting for alertmanager...
kubectl rollout status deployment/alertmanager -n monitoring --timeout=120s 2>nul
echo       Waiting for grafana...
kubectl rollout status deployment/grafana -n monitoring --timeout=120s 2>nul
echo.

:: Step 8: Show status
echo [8/8] Deployment complete! Getting status...
echo.
echo --- Pods (default namespace) ---
kubectl get pods -o wide
echo.
echo --- Pods (monitoring namespace) ---
kubectl get pods -n monitoring -o wide
echo.
echo --- Services ---
kubectl get svc
kubectl get svc -n monitoring
echo.

:: Get URLs
echo ============================================
echo   Access URLs (via minikube service):
echo ============================================
for /f "tokens=*" %%i in ('%MINIKUBE% service chaos-app-service --url 2^>nul') do set APP_URL=%%i
for /f "tokens=*" %%i in ('%MINIKUBE% service prometheus -n monitoring --url 2^>nul') do set PROM_URL=%%i
for /f "tokens=*" %%i in ('%MINIKUBE% service grafana -n monitoring --url 2^>nul') do set GRAF_URL=%%i
echo   App:        %APP_URL%
echo   Prometheus: %PROM_URL%
echo   Grafana:    %GRAF_URL% (admin / ChaosForge123)
echo ============================================
echo.
echo To run chaos experiments:
echo   kubectl apply -f chaos\pod-delete.yaml
echo   kubectl apply -f chaos\network-latency.yaml
echo.

endlocal
