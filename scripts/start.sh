#!/bin/bash
set -euo pipefail

echo ""
echo "  =================================================="
echo "   ⚡ ChaosForge v2.0 — One-Click Start (Docker)"
echo "  =================================================="
echo ""

if ! command -v docker &>/dev/null; then
  echo "[ERROR] Docker not found. Install Docker first."
  exit 1
fi

echo "[1/2] Starting full ChaosForge stack..."
cd "$(dirname "$0")/.."
docker compose up --build -d

echo ""
echo "[2/2] Waiting for services to initialize..."
sleep 10

echo ""
echo "  =================================================="
echo "   All services running!"
echo "  =================================================="
echo ""
echo "   Dashboard:    http://localhost:3001"
echo "   Backend API:  http://localhost:3000"
echo "   Grafana:      http://localhost:3002  (admin / chaosforge)"
echo "   Prometheus:   http://localhost:9090"
echo "   AlertManager: http://localhost:9093"
echo "   Kafka UI:     http://localhost:8080"
echo ""
echo "   To stop:  docker compose down"
echo "  =================================================="
echo ""

# Open in browser (macOS / Linux)
if command -v open &>/dev/null; then
  open http://localhost:3001
elif command -v xdg-open &>/dev/null; then
  xdg-open http://localhost:3001
fi
