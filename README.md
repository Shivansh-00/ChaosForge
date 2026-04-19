# ⚡ ChaosForge — Kubernetes Chaos Engineering & Resilience Platform

> Inject chaos. Measure impact. Auto-recover. Score resilience. **In real-time.**

ChaosForge is a full-stack chaos engineering platform with **real-time WebSocket dashboard, Kafka event streaming, Prometheus + Grafana monitoring, AlertManager auto-heal, and a quantified resilience score** — proving your system can survive real-world failures.

---

## Architecture

```
┌────────────────────────────────────────────────────────┐
│                    ChaosForge v2.0                      │
├────────────────────────────────────────────────────────┤
│                                                        │
│  React Dashboard ──WebSocket──▶ Node.js Backend        │
│  (recharts, live)              (Express + Socket.io)   │
│       :3001                          :3000             │
│                                      │                 │
│                    ┌─────────────────┼──────────────┐  │
│                    │                 │              │  │
│                    ▼                 ▼              ▼  │
│               Kafka ◀────────▶ Prometheus    AlertManager│
│               :9092              :9090          :9093   │
│                │                    │              │    │
│                ▼                    ▼              ▼    │
│            Kafka UI            Grafana      Webhook     │
│             :8080               :3002     /webhook/alert│
│                                                │       │
│                                                ▼       │
│                                         Auto-Heal      │
│                                         Script         │
│                                                        │
│  ── Kubernetes (Minikube) ──────────────────────────   │
│  │  LitmusChaos → Pod Delete / Network Latency     │   │
│  │  2 Replicas + Health Probes + HPA               │   │
│  └──────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Recharts + Socket.io (real-time) |
| Backend | Node.js + Express + Socket.io + prom-client |
| Streaming | Apache Kafka + Kafka UI |
| Orchestration | Kubernetes (Minikube / EKS) |
| Chaos | LitmusChaos + API-driven injection |
| Monitoring | Prometheus + Grafana 10 |
| Alerting | AlertManager → Webhook → Auto-Heal |
| CI/CD | GitHub Actions (build → chaos-test → recover) |
| Infra | Docker Compose (one-command) |
| Analysis | Python resilience scoring |

---

## Quick Start

### Option 1: Docker Compose (Recommended)

Runs the **entire stack** with one command — backend, frontend, Kafka, Prometheus, Grafana, AlertManager.

**Windows:**
```cmd
scripts\start.bat
```

**Linux / macOS:**
```bash
bash scripts/start.sh
```

**Or manually:**
```bash
docker compose up --build -d
```

### Access Points (Docker Compose)

| Service | URL | Credentials |
|---------|-----|-------------|
| Dashboard | http://localhost:3001 | — |
| Backend API | http://localhost:3000 | — |
| Grafana | http://localhost:3002 | admin / chaosforge |
| Prometheus | http://localhost:9090 | — |
| AlertManager | http://localhost:9093 | — |
| Kafka UI | http://localhost:8080 | — |

### Option 2: Kubernetes (Minikube)

Full Kubernetes deployment with LitmusChaos:

```bash
bash scripts/setup.sh
```

### Option 3: Local Development (No Docker)

```bash
# Backend
cd app/backend && npm install && npm start

# Frontend (new terminal)
cd app/frontend && npm install && npm start
```
Open http://localhost:3000 (API) and http://localhost:3001 (Dashboard)

---

## How It Works

### 1. System Runs Normally ✅
Two replicas serve traffic. Prometheus scrapes `/metrics` every 5s. Grafana shows green dashboards. WebSocket pushes live metrics to the dashboard.

### 2. Chaos Gets Injected 💥

**Via Dashboard (one-click):**
- Latency slider → inject 0-5000ms delay
- Failure mode → all requests return 500
- CPU stress → burn CPU for N seconds
- **Auto-Demo** → runs the full chaos cycle automatically!

**Via API:**
```bash
curl -X POST http://localhost:3000/chaos/delay -H "Content-Type: application/json" -d '{"ms":3000}'
curl -X POST http://localhost:3000/chaos/failure -H "Content-Type: application/json" -d '{"enabled":true}'
curl -X POST http://localhost:3000/chaos/cpu -H "Content-Type: application/json" -d '{"enabled":true,"duration":30}'
```

**Via Kubernetes (LitmusChaos):**
```bash
kubectl apply -f chaos/pod-delete.yaml
kubectl apply -f chaos/network-latency.yaml
```

### 3. System Degrades 📉
- Resilience score drops in real-time on the dashboard
- Grafana panels turn red
- Events stream via WebSocket + Kafka

### 4. AlertManager Fires 🚨
Prometheus rules trigger on:
- **HighErrorRate**: 5xx rate > 0.1/s for 30s
- **HighLatency**: P95 > 2s for 30s
- **PodDown**: `app_up == 0` for 10s
- **HighMemoryUsage**: > 256MB resident memory

AlertManager sends webhook to `/webhook/alert` → dashboard shows live alerts

### 5. Auto-Recovery 🔧
```bash
curl -X POST http://localhost:3000/chaos/reset
# Or via Kubernetes:
bash scripts/auto-heal.sh
```

### 6. Resilience Score 🏆
```bash
python3 scripts/resilience_score.py
```
```
  ⚡ ChaosForge — Resilience Report
  Uptime:          98.5%
  Error Rate:      0.50%
  Recovery Time:   25s
  Latency (P95):   0.800s
  🟢  Resilience Score:  84/100  (EXCELLENT)
```

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | API info + all endpoints |
| GET | `/health` | Liveness/readiness probe |
| GET | `/api/status` | Full status + chaos state + resilience |
| GET | `/api/events` | Event history (up to 500) |
| GET | `/api/resilience` | Resilience score breakdown |
| GET | `/api/alerts` | Active firing alerts |
| GET | `/api/metrics/summary` | Metrics summary + history |
| GET | `/metrics` | Prometheus OpenMetrics |
| POST | `/chaos/delay` | Inject latency `{ "ms": 2000 }` |
| POST | `/chaos/failure` | Enable 500s `{ "enabled": true }` |
| POST | `/chaos/cpu` | CPU stress `{ "enabled": true, "duration": 30 }` |
| POST | `/chaos/reset` | Reset all chaos experiments |
| POST | `/webhook/alert` | AlertManager webhook receiver |
| WS | `/` | Real-time events, metrics, alerts |

---

## Project Structure

```
chaosforge/
├── app/
│   ├── backend/                  # Node.js API v2.0
│   │   ├── server.js             # Express + Socket.io + Kafka + Prometheus
│   │   └── package.json
│   └── frontend/                 # React dashboard v2.0
│       ├── src/App.js            # Real-time dashboard with recharts
│       ├── public/index.html
│       └── package.json
├── docker/
│   ├── Dockerfile                # Backend container
│   ├── Dockerfile.frontend       # Frontend multi-stage build
│   └── nginx.conf                # Frontend static serving
├── k8s/
│   ├── deployment.yaml           # 2-replica deployment + probes
│   ├── service.yaml              # NodePort service
│   └── namespace-monitoring.yaml
├── chaos/
│   ├── pod-delete.yaml           # LitmusChaos pod deletion
│   ├── network-latency.yaml      # Network latency injection
│   ├── experiments.yaml          # Combined experiments
│   └── rbac.yaml                 # Chaos service account
├── monitoring/
│   ├── docker/                   # Docker Compose configs
│   │   ├── prometheus.yml        # Prometheus scrape config
│   │   ├── alert.rules.yml       # Alert rules
│   │   ├── alertmanager.yml      # AlertManager routing
│   │   ├── grafana-datasource.yml
│   │   └── grafana-dashboard-provider.yml
│   ├── prometheus.yaml           # K8s Prometheus manifest
│   ├── alertmanager.yaml         # K8s AlertManager manifest
│   ├── grafana.yaml              # K8s Grafana manifest
│   └── grafana-dashboard.json    # 9-panel dashboard
├── scripts/
│   ├── start.bat                 # Windows one-click start
│   ├── start.sh                  # Linux/Mac one-click start
│   ├── setup.sh                  # Minikube full setup
│   ├── deploy-local.bat          # Windows K8s deploy
│   ├── auto-heal.sh              # Recovery automation
│   ├── demo.sh                   # Interactive demo
│   └── resilience_score.py       # Scoring engine
├── .github/workflows/
│   └── pipeline.yml              # CI/CD pipeline
├── docker-compose.yaml           # Full stack orchestration
├── .env                          # Environment config
└── README.md
```

---

## CI/CD Pipeline

| Trigger | What Happens |
|---------|-------------|
| `push` / `PR` | Build frontend + backend + Docker images + chaos smoke test |
| `workflow_dispatch: chaos-test` | Minikube → deploy → inject chaos → auto-heal → score |
| `workflow_dispatch: recover` | Run auto-heal on live cluster |

---

## Key Differentiators

| Feature | Why It Matters |
|---------|---------------|
| **Real-Time Dashboard** | WebSocket-powered live metrics, not polling |
| **Kafka Event Streaming** | Enterprise-grade event bus (all events go through Kafka) |
| **Quantified Resilience Score** | Not just "it crashed" — you get a 0-100 score with breakdown |
| **Auto-Demo Mode** | One button runs the entire chaos→degrade→recover cycle |
| **Full Observability Stack** | Prometheus + Grafana + AlertManager + custom dashboard |
| **One-Command Start** | `docker compose up` runs 8 services in seconds |
| **Auto-Heal Pipeline** | AlertManager webhook → auto-recovery (not just alerts) |
| **CI/CD Chaos Testing** | Chaos runs in your pipeline — not just production |
| Live Demo Script | One command to show the full cycle to judges |
| Prometheus Integration | Real metrics, not fake dashboards |

---

## License

MIT