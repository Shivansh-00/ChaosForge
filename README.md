# ⚡ ChaosForge — Kubernetes Resilience Engineering Platform

> Inject chaos. Measure impact. Auto-recover. Score resilience.

ChaosForge is a full-stack chaos engineering platform that **automatically detects degradation, triggers recovery pipelines, and calculates a resilience score** — proving your system can survive real-world failures.

---

## Architecture

```
Frontend (React Dashboard)
        │
        ▼
Backend (Node.js + Express + Prometheus metrics)
        │
        ▼
Kubernetes Cluster (Minikube / EKS)
        │
┌───────┴────────┐
│  LitmusChaos   │ ← Injects pod-delete, network latency
└───────┬────────┘
        │
        ▼
Prometheus → AlertManager → Webhook
        │
        ▼
Auto-Heal Script → kubectl rollout restart
        │
        ▼
Resilience Score (Python) → 82/100
```

---

## Project Structure

```
chaosforge/
├── app/
│   ├── backend/          # Node.js API with Prometheus metrics
│   │   ├── server.js
│   │   └── package.json
│   └── frontend/         # React resilience dashboard
│       ├── src/App.js
│       └── package.json
│
├── docker/
│   └── Dockerfile        # Production container image
│
├── k8s/
│   ├── deployment.yaml   # 2-replica deployment with probes
│   ├── service.yaml      # NodePort service
│   └── namespace-monitoring.yaml
│
├── chaos/
│   ├── pod-delete.yaml        # LitmusChaos pod deletion
│   ├── network-latency.yaml   # Network latency injection
│   └── rbac.yaml              # Chaos service account & roles
│
├── monitoring/
│   ├── prometheus.yaml         # Prometheus + alert rules
│   ├── alertmanager.yaml       # Alert routing to webhook
│   ├── grafana.yaml            # Grafana deployment + provisioning
│   └── grafana-dashboard.json  # Pre-built resilience dashboard
│
├── scripts/
│   ├── setup.sh               # One-command full setup
│   ├── auto-heal.sh           # Automatic recovery script
│   ├── demo.sh                # Live demo (presentation-ready)
│   └── resilience_score.py    # Resilience scoring engine
│
├── .github/workflows/
│   └── pipeline.yml           # CI/CD: build, chaos-test, recover
│
└── README.md
```

---

## Tech Stack

| Layer | Tool |
|-------|------|
| Container | Docker |
| Orchestration | Kubernetes (Minikube / EKS) |
| Chaos | LitmusChaos |
| Monitoring | Prometheus + Grafana |
| Alerting | AlertManager |
| CI/CD | GitHub Actions |
| Analysis | Python |
| Backend | Node.js + Express |
| Frontend | React |

---

## Quick Start

### Prerequisites
- Docker
- Minikube (`brew install minikube` / `choco install minikube`)
- kubectl
- Python 3.x

### One-Command Setup

```bash
bash scripts/setup.sh
```

This will:
1. Start a Minikube cluster
2. Build the Docker image
3. Deploy the app (2 replicas with health probes)
4. Deploy Prometheus, AlertManager, and Grafana
5. Setup LitmusChaos RBAC

### Access Points

| Service | URL |
|---------|-----|
| App | http://localhost:30080 |
| Prometheus | http://localhost:30090 |
| Grafana | http://localhost:30030 (admin / chaosforge) |

---

## How It Works

### 1. System Runs Normally ✅
Two replicas serve traffic. Prometheus scrapes `/metrics` every 10s. Grafana shows green dashboards.

### 2. Chaos Gets Injected 💥
```bash
kubectl apply -f chaos/pod-delete.yaml
```
LitmusChaos randomly kills pods. You can also inject network latency:
```bash
kubectl apply -f chaos/network-latency.yaml
```

### 3. System Degrades 📉
- Health checks fail → pods marked not-ready
- Error rate spikes → Prometheus alert fires
- Grafana dashboard shows red

### 4. Monitoring Detects It 👀
Prometheus alert rules trigger on:
- **HighErrorRate**: 5xx rate > 0.1/s for 30s
- **HighLatency**: P95 > 2s for 30s
- **PodDown**: `app_up == 0` for 10s

### 5. Auto-Recovery Triggers 🔧
```bash
bash scripts/auto-heal.sh
```
The script:
- Detects CrashLoopBackOff / Error / not-ready pods
- Runs `kubectl rollout restart`
- Verifies recovery with rollout status
- Retries up to 3 times

### 6. Resilience Score Calculated 🏆
```bash
python3 scripts/resilience_score.py
```
```
====================================================
  ⚡ ChaosForge — Resilience Report
====================================================
  Uptime:          98.5%
  Error Rate:      0.50%
  Recovery Time:   25s
  Latency (P95):   0.800s
----------------------------------------------------
  🟢  Resilience Score:  84/100  (EXCELLENT)
====================================================
```

**Formula:**
```
Score = Uptime% - (ErrorRate × 20) - (RecoveryTime/10) - (LatencyExcess × 5)
```

---

## Live Demo Script

For presentations, run the interactive demo:

```bash
bash scripts/demo.sh
```

This walks through the full cycle with pauses:
1. Show healthy system
2. Inject chaos (pods die)
3. Show degradation in Grafana
4. Trigger auto-recovery
5. Verify system restored
6. Display resilience score

---

## CI/CD Pipeline

The GitHub Actions workflow supports four modes:

| Trigger | What it does |
|---------|-------------|
| `push` / `PR` | Build image + run health check |
| `workflow_dispatch: build` | Same as above |
| `workflow_dispatch: chaos-test` | Full Minikube → deploy → chaos → heal → score |
| `workflow_dispatch: recover` | Run auto-heal script on live cluster |

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Kubernetes liveness/readiness probe |
| GET | `/api/status` | Full system status + chaos state |
| GET | `/metrics` | Prometheus metrics (OpenMetrics) |
| POST | `/chaos/delay` | Inject latency `{ "ms": 2000 }` |
| POST | `/chaos/failure` | Enable 500s `{ "enabled": true }` |
| POST | `/chaos/reset` | Clear all chaos |

---

## Grafana Dashboard

The pre-built dashboard includes:
- **Resilience Score** gauge (0–100)
- **Request Rate** by method/status
- **Error Rate** (5xx) timeline
- **P95 Latency** timeline
- **Pod Status** (UP/DOWN)
- **CPU & Memory** usage
- **Active Alerts** table

---

## Key Differentiators

| Feature | Why It Matters |
|---------|---------------|
| Resilience Score | Quantifies system health — not just "it crashed" |
| Auto-Heal | Proves you built intelligence, not just monitoring |
| Full Pipeline | Chaos → Detect → Recover — end-to-end automated |
| Live Demo Script | One command to show the full cycle to judges |
| Prometheus Integration | Real metrics, not fake dashboards |

---

## License

MIT