#!/bin/bash
# =============================================================
# ChaosForge Auto-Heal Script
# Detects degraded pods and triggers automatic recovery
# =============================================================

set -euo pipefail

NAMESPACE="${NAMESPACE:-default}"
DEPLOYMENT="${DEPLOYMENT:-chaos-app}"
MAX_RETRIES=3
RETRY_DELAY=10

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
}

check_crashloop() {
  kubectl get pods -n "$NAMESPACE" -l "app=$DEPLOYMENT" --no-headers 2>/dev/null \
    | grep -c "CrashLoopBackOff" || echo 0
}

check_not_ready() {
  kubectl get pods -n "$NAMESPACE" -l "app=$DEPLOYMENT" --no-headers 2>/dev/null \
    | grep -c "0/" || echo 0
}

check_error_pods() {
  kubectl get pods -n "$NAMESPACE" -l "app=$DEPLOYMENT" --no-headers 2>/dev/null \
    | grep -cE "Error|ImagePullBackOff" || echo 0
}

heal() {
  log "Issue detected — initiating recovery..."
  log "Rolling restart of deployment/$DEPLOYMENT"
  kubectl rollout restart "deployment/$DEPLOYMENT" -n "$NAMESPACE"

  log "Waiting for rollout to complete..."
  kubectl rollout status "deployment/$DEPLOYMENT" -n "$NAMESPACE" --timeout=120s

  log "Recovery complete. Current pod status:"
  kubectl get pods -n "$NAMESPACE" -l "app=$DEPLOYMENT"
}

# --- Main ---
log "=== ChaosForge Auto-Heal Check ==="
log "Namespace: $NAMESPACE | Deployment: $DEPLOYMENT"

CRASH_COUNT=$(check_crashloop)
NOT_READY_COUNT=$(check_not_ready)
ERROR_COUNT=$(check_error_pods)

log "CrashLoopBackOff pods: $CRASH_COUNT"
log "Not-ready pods: $NOT_READY_COUNT"
log "Error pods: $ERROR_COUNT"

if [ "$CRASH_COUNT" -gt 0 ] || [ "$NOT_READY_COUNT" -gt 0 ] || [ "$ERROR_COUNT" -gt 0 ]; then
  for attempt in $(seq 1 $MAX_RETRIES); do
    log "Healing attempt $attempt/$MAX_RETRIES"
    heal && break
    log "Attempt $attempt failed. Waiting ${RETRY_DELAY}s..."
    sleep "$RETRY_DELAY"
  done
else
  log "All pods healthy. No action needed."
fi

log "=== Auto-Heal Check Complete ==="
