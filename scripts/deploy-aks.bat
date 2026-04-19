@echo off
setlocal EnableDelayedExpansion

REM ═══════════════════════════════════════════════════════
REM   ChaosForge — Azure AKS Deployment Script
REM ═══════════════════════════════════════════════════════

set RESOURCE_GROUP=ChaosForge-RG
set LOCATION=centralindia
set AKS_CLUSTER=chaosforge-aks
set ACR_NAME=chaosforgeacr
set BACKEND_IMAGE=%ACR_NAME%.azurecr.io/chaosforge-backend:v2.0.0
set FRONTEND_IMAGE=%ACR_NAME%.azurecr.io/chaosforge-frontend:v2.0.0

echo.
echo ╔══════════════════════════════════════════════╗
echo ║    ChaosForge — AKS Deployment              ║
echo ╚══════════════════════════════════════════════╝
echo.

REM ── Step 1: Create Resource Group ──
echo [1/8] Creating Resource Group: %RESOURCE_GROUP%...
az group create --name %RESOURCE_GROUP% --location %LOCATION% --output table
if %ERRORLEVEL% NEQ 0 (echo FAILED: Resource Group creation & exit /b 1)
echo.

REM ── Step 2: Create Azure Container Registry ──
echo [2/8] Creating ACR: %ACR_NAME%...
az acr create --resource-group %RESOURCE_GROUP% --name %ACR_NAME% --sku Basic --output table
if %ERRORLEVEL% NEQ 0 (echo FAILED: ACR creation & exit /b 1)
echo.

REM ── Step 3: Create AKS Cluster ──
echo [3/8] Creating AKS Cluster: %AKS_CLUSTER% (this takes a few minutes)...
az aks create ^
  --resource-group %RESOURCE_GROUP% ^
  --name %AKS_CLUSTER% ^
  --node-count 2 ^
  --node-vm-size Standard_B2s ^
  --attach-acr %ACR_NAME% ^
  --generate-ssh-keys ^
  --output table
if %ERRORLEVEL% NEQ 0 (echo FAILED: AKS creation & exit /b 1)
echo.

REM ── Step 4: Get AKS credentials ──
echo [4/8] Getting AKS credentials...
az aks get-credentials --resource-group %RESOURCE_GROUP% --name %AKS_CLUSTER% --overwrite-existing
if %ERRORLEVEL% NEQ 0 (echo FAILED: Get credentials & exit /b 1)
echo.

REM ── Step 5: Login to ACR ──
echo [5/8] Logging into ACR...
az acr login --name %ACR_NAME%
if %ERRORLEVEL% NEQ 0 (echo FAILED: ACR login & exit /b 1)
echo.

REM ── Step 6: Build and push images ──
echo [6/8] Building and pushing Docker images...

echo   Building backend...
docker build -t %BACKEND_IMAGE% -f docker/Dockerfile .
docker push %BACKEND_IMAGE%

echo   Building frontend...
docker build -t %FRONTEND_IMAGE% -f docker/Dockerfile.frontend .
docker push %FRONTEND_IMAGE%
echo.

REM ── Step 7: Deploy to AKS ──
echo [7/8] Deploying to AKS...

echo   Creating monitoring namespace...
kubectl apply -f k8s/namespace-monitoring.yaml

echo   Deploying backend...
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml

echo   Deploying frontend...
kubectl apply -f k8s/frontend-deployment.yaml
kubectl apply -f k8s/frontend-service.yaml

echo   Deploying Prometheus...
kubectl apply -f monitoring/prometheus.yaml

echo   Deploying Alertmanager...
kubectl apply -f monitoring/alertmanager.yaml

echo   Deploying Grafana...
kubectl apply -f monitoring/grafana.yaml

echo   Deploying Chaos RBAC...
kubectl apply -f chaos/rbac.yaml
echo.

REM ── Step 8: Wait and show status ──
echo [8/8] Waiting for deployments to be ready...
kubectl rollout status deployment/chaos-app --timeout=120s
kubectl rollout status deployment/chaos-frontend --timeout=120s

echo.
echo ═══════════════════════════════════════════════
echo   Deployment Status
echo ═══════════════════════════════════════════════
kubectl get pods -A
echo.
echo ═══════════════════════════════════════════════
echo   External IPs  (may take 1-2 min)
echo ═══════════════════════════════════════════════
kubectl get svc --all-namespaces -o wide
echo.
echo Done! If EXTERNAL-IP shows "pending", run:
echo   kubectl get svc --all-namespaces -w
echo.
