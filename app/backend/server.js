const express = require("express");
const cors = require("cors");
const client = require("prom-client");

const app = express();
const PORT = process.env.PORT || 3000;

// --- Prometheus Metrics ---
const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequestDuration = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "Duration of HTTP requests in seconds",
  labelNames: ["method", "route", "status"],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});
register.registerMetric(httpRequestDuration);

const httpRequestTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "route", "status"],
});
register.registerMetric(httpRequestTotal);

const appUpGauge = new client.Gauge({
  name: "app_up",
  help: "Whether the application is up (1) or down (0)",
});
appUpGauge.set(1);
register.registerMetric(appUpGauge);

// --- Chaos simulation state ---
let simulateDelay = 0; // ms of artificial delay
let simulateFailure = false; // return 500s

app.use(cors());
app.use(express.json());

// Middleware: track metrics
app.use((req, res, next) => {
  const end = httpRequestDuration.startTimer();
  res.on("finish", () => {
    end({ method: req.method, route: req.path, status: res.statusCode });
    httpRequestTotal.inc({
      method: req.method,
      route: req.path,
      status: res.statusCode,
    });
  });
  next();
});

// --- Routes ---

// Root landing page
app.get("/", (_req, res) => {
  res.json({
    name: "ChaosForge",
    description: "Kubernetes Chaos Engineering Platform",
    endpoints: {
      health: "/health",
      status: "/api/status",
      metrics: "/metrics",
      chaos: {
        injectDelay: "POST /chaos/delay",
        injectFailure: "POST /chaos/failure",
        reset: "POST /chaos/reset",
      },
    },
  });
});

// Health check — the core endpoint Kubernetes probes hit
app.get("/health", async (_req, res) => {
  if (simulateFailure) {
    return res.status(500).json({ status: "unhealthy", chaos: true });
  }

  if (simulateDelay > 0) {
    await new Promise((resolve) => setTimeout(resolve, simulateDelay));
  }

  res.json({
    status: "healthy",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Main API endpoint
app.get("/api/status", async (_req, res) => {
  if (simulateFailure) {
    return res.status(500).json({ error: "Simulated failure active" });
  }

  if (simulateDelay > 0) {
    await new Promise((resolve) => setTimeout(resolve, simulateDelay));
  }

  res.json({
    service: "chaosforge-backend",
    version: "1.0.0",
    healthy: true,
    uptime: process.uptime(),
    chaos: {
      delayMs: simulateDelay,
      failureMode: simulateFailure,
    },
  });
});

// Inject chaos: enable delay
app.post("/chaos/delay", (req, res) => {
  const ms = parseInt(req.body.ms, 10);
  if (isNaN(ms) || ms < 0 || ms > 30000) {
    return res.status(400).json({ error: "ms must be 0–30000" });
  }
  simulateDelay = ms;
  res.json({ message: `Delay set to ${ms}ms` });
});

// Inject chaos: enable failure mode
app.post("/chaos/failure", (req, res) => {
  simulateFailure = req.body.enabled === true;
  res.json({ message: `Failure mode ${simulateFailure ? "ON" : "OFF"}` });
});

// Reset all chaos
app.post("/chaos/reset", (_req, res) => {
  simulateDelay = 0;
  simulateFailure = false;
  res.json({ message: "Chaos reset — system nominal" });
});

// Prometheus metrics endpoint
app.get("/metrics", async (_req, res) => {
  res.set("Content-Type", register.contentType);
  res.end(await register.metrics());
});

// --- Start ---
app.listen(PORT, () => {
  console.log(`ChaosForge backend listening on port ${PORT}`);
});
