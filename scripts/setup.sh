#!/bin/bash
# =============================================================
# ChaosForge — Full Setup Script
# Sets up Minikube + all components for a live demo
# =============================================================

set -euo pipefail

log() {
  echo ""
  echo "============================================"
  echo " $1"
  echo "============================================"
}

# 1. Start Minikube
log "Starting Minikube cluster"
minikube start --driver=docker --cpus=2 --memory=4096

# 2. Build Docker image inside Minikube
log "Building Docker image"
eval $(minikube docker-env)
docker build -t chaosforge-backend:latest -f docker/Dockerfile .

# 3. Create monitoring namespace
log "Creating namespaces"
kubectl apply -f k8s/namespace-monitoring.yaml

# 4. Deploy the app
log "Deploying ChaosForge app"
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml

# 5. Deploy monitoring stack
log "Deploying Prometheus"
kubectl apply -f monitoring/prometheus.yaml

log "Deploying AlertManager"
kubectl apply -f monitoring/alertmanager.yaml

log "Deploying Grafana"
kubectl create secret generic grafana-secret \
  --from-literal=admin-password=chaosforge \
  -n monitoring --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -f monitoring/grafana.yaml

# 6. Setup LitmusChaos
log "Setting up LitmusChaos"
kubectl apply -f chaos/rbac.yaml

echo ""
echo "To install LitmusChaos operator, run:"
echo "  kubectl apply -f https://litmuschaos.github.io/litmus/litmus-operator-v3.0.0.yaml"
echo ""

# 7. Wait for pods
log "Waiting for pods to be ready"
kubectl wait --for=condition=ready pod -l app=chaos-app --timeout=120s
kubectl wait --for=condition=ready pod -l app=prometheus -n monitoring --timeout=120s

# 8. Print access info
log "Setup Complete!"
echo ""
echo "Access points:"
echo "  App:        $(minikube service chaos-app-service --url 2>/dev/null || echo 'http://localhost:30080')"
echo "  Prometheus:  http://localhost:30090"
echo "  Grafana:     http://localhost:30030  (admin / chaosforge)"
echo ""
echo "To inject chaos:"
echo "  kubectl apply -f chaos/pod-delete.yaml"
echo ""
echo "To run auto-heal:"
echo "  bash scripts/auto-heal.sh"
