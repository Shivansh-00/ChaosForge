#!/bin/bash
# =============================================================
# ChaosForge — Live Demo Script
# Run this during your presentation for maximum impact
# =============================================================

set -euo pipefail

CYAN='\033[0;36m'
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

pause() {
  echo ""
  read -rp "  Press ENTER to continue..."
  echo ""
}

log() {
  echo -e "${CYAN}[DEMO]${NC} $1"
}

# --- Step 1: Show healthy system ---
echo -e "${GREEN}"
echo "  ╔═══════════════════════════════════════════╗"
echo "  ║      ⚡ ChaosForge — Live Demo            ║"
echo "  ╚═══════════════════════════════════════════╝"
echo -e "${NC}"

log "Step 1: Verify system is healthy"
kubectl get pods -l app=chaos-app
echo ""
curl -s http://localhost:30080/health | python3 -m json.tool 2>/dev/null || \
  curl -s http://localhost:30080/health
pause

# --- Step 2: Show metrics ---
log "Step 2: Current metrics (Prometheus is scraping these)"
curl -s http://localhost:30080/metrics | head -20
pause

# --- Step 3: Inject Chaos ---
echo -e "${RED}"
echo "  ╔═══════════════════════════════════════════╗"
echo "  ║    💥 INJECTING CHAOS — Pod Delete        ║"
echo "  ╚═══════════════════════════════════════════╝"
echo -e "${NC}"

log "Applying pod-delete chaos experiment..."
kubectl apply -f chaos/pod-delete.yaml
pause

log "Watch pods (some should be terminating):"
kubectl get pods -l app=chaos-app -w &
WATCH_PID=$!
sleep 15
kill $WATCH_PID 2>/dev/null || true
pause

# --- Step 4: Show degradation ---
echo -e "${YELLOW}"
echo "  ╔═══════════════════════════════════════════╗"
echo "  ║    📉 System Degraded — Check Grafana     ║"
echo "  ╚═══════════════════════════════════════════╝"
echo -e "${NC}"

log "Open Grafana at http://localhost:30030 to see the spike"
log "Current pod status:"
kubectl get pods -l app=chaos-app
pause

# --- Step 5: Auto-Recovery ---
echo -e "${GREEN}"
echo "  ╔═══════════════════════════════════════════╗"
echo "  ║    🔧 Auto-Recovery Triggered             ║"
echo "  ╚═══════════════════════════════════════════╝"
echo -e "${NC}"

log "Running auto-heal script..."
bash scripts/auto-heal.sh
pause

# --- Step 6: System restored ---
log "Step 6: Verify recovery"
kubectl get pods -l app=chaos-app
echo ""
curl -s http://localhost:30080/health | python3 -m json.tool 2>/dev/null || \
  curl -s http://localhost:30080/health

echo ""
echo -e "${GREEN}"
echo "  ╔═══════════════════════════════════════════╗"
echo "  ║    ✅  System Recovered — Demo Complete   ║"
echo "  ╚═══════════════════════════════════════════╝"
echo -e "${NC}"

# --- Step 7: Resilience Score ---
log "Calculating Resilience Score..."
python3 scripts/resilience_score.py
