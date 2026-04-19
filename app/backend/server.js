const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const client = require("prom-client");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

const PORT = process.env.PORT || 3000;
const KAFKA_ENABLED = process.env.KAFKA_ENABLED === "true";
const KAFKA_BROKER = process.env.KAFKA_BROKER || "kafka:9092";
const PROMETHEUS_URL = process.env.PROMETHEUS_URL || "http://prometheus:9090";

// ================================================================
//  PROMETHEUS METRICS
// ================================================================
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

const activeExperimentsGauge = new client.Gauge({
  name: "chaos_experiments_active",
  help: "Number of active chaos experiments",
});
register.registerMetric(activeExperimentsGauge);

const resilienceScoreGauge = new client.Gauge({
  name: "resilience_score",
  help: "Current resilience score 0-100",
});
resilienceScoreGauge.set(100);
register.registerMetric(resilienceScoreGauge);

const wsClientsGauge = new client.Gauge({
  name: "websocket_connected_clients",
  help: "Number of connected WebSocket clients",
});
register.registerMetric(wsClientsGauge);

// ================================================================
//  IN-MEMORY STATE
// ================================================================
let simulateDelay = 0;
let simulateFailure = false;
let simulateCpuStress = false;
let cpuStressTimer = null;
const events = [];
const MAX_EVENTS = 500;
const alerts = [];
let totalRequests = 0;
let totalErrors = 0;
const startTime = Date.now();
const metricsHistory = [];
const MAX_HISTORY = 180;

// ================================================================
//  KAFKA (OPTIONAL)
// ================================================================
let kafkaProducer = null;

async function initKafka() {
  if (!KAFKA_ENABLED) {
    console.log("  Kafka disabled (set KAFKA_ENABLED=true to enable)");
    return;
  }
  try {
    const { Kafka } = require("kafkajs");
    const kafka = new Kafka({
      clientId: "chaosforge-backend",
      brokers: [KAFKA_BROKER],
      retry: { retries: 5, initialRetryTime: 1000 },
    });
    kafkaProducer = kafka.producer();
    await kafkaProducer.connect();
    addEvent("system", "Kafka producer connected", { broker: KAFKA_BROKER });
    console.log("  Kafka producer connected to " + KAFKA_BROKER);
  } catch (err) {
    console.warn("  Kafka unavailable: " + err.message);
    addEvent("warning", "Kafka unavailable: " + err.message);
  }
}

// ================================================================
//  EVENT SYSTEM
// ================================================================
function addEvent(type, message, details) {
  const event = {
    id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
    timestamp: new Date().toISOString(),
    type,
    message,
    details: details || {},
  };
  events.unshift(event);
  if (events.length > MAX_EVENTS) events.length = MAX_EVENTS;

  io.emit("event", event);

  if (kafkaProducer) {
    kafkaProducer
      .send({
        topic: "chaosforge-events",
        messages: [{ key: type, value: JSON.stringify(event) }],
      })
      .catch(function () {});
  }

  return event;
}

// ================================================================
//  RESILIENCE SCORE
// ================================================================
function calculateResilience() {
  const uptimePct =
    totalRequests > 0
      ? ((totalRequests - totalErrors) / totalRequests) * 100
      : 100;

  let score = uptimePct;

  const errorRate =
    totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0;
  score -= Math.min(errorRate * 20, 40);

  if (simulateDelay > 0) {
    const latencyExcess = Math.max(0, simulateDelay / 1000 - 0.5);
    score -= Math.min(latencyExcess * 5, 20);
  }

  if (simulateFailure) score -= 30;
  if (simulateCpuStress) score -= 10;

  score = Math.max(0, Math.min(100, Math.round(score)));
  resilienceScoreGauge.set(score);

  const activeCount =
    (simulateDelay > 0 ? 1 : 0) +
    (simulateFailure ? 1 : 0) +
    (simulateCpuStress ? 1 : 0);
  activeExperimentsGauge.set(activeCount);

  return {
    score,
    grade:
      score >= 80
        ? "EXCELLENT"
        : score >= 60
          ? "GOOD"
          : score >= 40
            ? "DEGRADED"
            : "CRITICAL",
    uptimePct: Math.round(uptimePct * 10) / 10,
    errorRate: Math.round(errorRate * 100) / 100,
    totalRequests,
    totalErrors,
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
    chaosActive: simulateDelay > 0 || simulateFailure || simulateCpuStress,
    activeExperiments: activeCount,
  };
}

// ================================================================
//  MIDDLEWARE
// ================================================================
app.use(cors({ origin: "*" }));
app.use(express.json());

app.use(function (req, res, next) {
  const end = httpRequestDuration.startTimer();
  totalRequests++;
  res.on("finish", function () {
    const route = req.route ? req.route.path : req.path;
    const labels = { method: req.method, route: route, status: res.statusCode };
    end(labels);
    httpRequestTotal.inc(labels);
    if (res.statusCode >= 500) totalErrors++;
  });
  next();
});

// ================================================================
//  API ROUTES
// ================================================================

app.get("/", function (_req, res) {
  res.json({
    name: "ChaosForge",
    version: "2.0.0",
    description: "Kubernetes Chaos Engineering & Resilience Platform",
    status: simulateFailure ? "degraded" : "operational",
    endpoints: {
      health: "GET /health",
      status: "GET /api/status",
      events: "GET /api/events",
      alerts: "GET /api/alerts",
      resilience: "GET /api/resilience",
      metricsSummary: "GET /api/metrics/summary",
      prometheus: "GET /metrics",
      chaos: {
        delay: "POST /chaos/delay { ms: 2000 }",
        failure: "POST /chaos/failure { enabled: true }",
        cpu: "POST /chaos/cpu { enabled: true, duration: 30 }",
        reset: "POST /chaos/reset",
      },
      webhook: "POST /webhook/alert",
    },
  });
});

app.get("/health", async function (_req, res) {
  if (simulateFailure) {
    appUpGauge.set(0);
    return res.status(500).json({
      status: "unhealthy",
      chaos: true,
      timestamp: new Date().toISOString(),
    });
  }
  if (simulateDelay > 0) {
    await new Promise(function (r) {
      setTimeout(r, simulateDelay);
    });
  }
  appUpGauge.set(1);
  res.json({
    status: "healthy",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    version: "2.0.0",
  });
});

app.get("/api/status", async function (_req, res) {
  if (simulateFailure) {
    return res.status(500).json({
      error: "Simulated failure active",
      healthy: false,
      chaos: {
        delayMs: simulateDelay,
        failureMode: true,
        cpuStress: simulateCpuStress,
      },
    });
  }
  if (simulateDelay > 0) {
    await new Promise(function (r) {
      setTimeout(r, simulateDelay);
    });
  }
  res.json({
    service: "chaosforge-backend",
    version: "2.0.0",
    healthy: true,
    uptime: process.uptime(),
    chaos: {
      delayMs: simulateDelay,
      failureMode: simulateFailure,
      cpuStress: simulateCpuStress,
    },
    resilience: calculateResilience(),
    connectedClients: io.engine.clientsCount,
    kafkaConnected: !!kafkaProducer,
  });
});

app.get("/api/events", function (req, res) {
  var limitVal = parseInt(req.query.limit) || 50;
  var limit = Math.min(limitVal, MAX_EVENTS);
  res.json({ events: events.slice(0, limit), total: events.length });
});

app.get("/api/alerts", function (_req, res) {
  res.json({ alerts: alerts, count: alerts.length });
});

app.get("/api/resilience", function (_req, res) {
  res.json(calculateResilience());
});

app.get("/api/metrics/summary", function (_req, res) {
  res.json({
    totalRequests: totalRequests,
    totalErrors: totalErrors,
    errorRate: totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0,
    uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
    activeDelay: simulateDelay,
    failureMode: simulateFailure,
    cpuStress: simulateCpuStress,
    connectedClients: io.engine.clientsCount,
    kafkaConnected: !!kafkaProducer,
    history: metricsHistory.slice(-60),
  });
});

app.get("/metrics", async function (_req, res) {
  res.set("Content-Type", register.contentType);
  res.end(await register.metrics());
});

// ── Chaos Injection ──

app.post("/chaos/delay", function (req, res) {
  var ms = parseInt(req.body.ms, 10);
  if (isNaN(ms) || ms < 0 || ms > 30000) {
    return res.status(400).json({ error: "ms must be 0-30000" });
  }
  simulateDelay = ms;
  addEvent("chaos", "Latency injection: " + ms + "ms", {
    type: "delay",
    value: ms,
  });
  res.json({ success: true, message: "Delay set to " + ms + "ms" });
});

app.post("/chaos/failure", function (req, res) {
  simulateFailure = req.body.enabled === true;
  var state = simulateFailure ? "ENABLED" : "DISABLED";
  if (simulateFailure) appUpGauge.set(0);
  else appUpGauge.set(1);
  addEvent("chaos", "Failure mode " + state, {
    type: "failure",
    enabled: simulateFailure,
  });
  res.json({ success: true, message: "Failure mode " + state });
});

app.post("/chaos/cpu", function (req, res) {
  var enabled = req.body.enabled === true;
  var duration = Math.min(parseInt(req.body.duration) || 30, 120);

  if (enabled && !simulateCpuStress) {
    simulateCpuStress = true;
    addEvent("chaos", "CPU stress started (" + duration + "s)", {
      type: "cpu",
      duration: duration,
    });

    var endTime = Date.now() + duration * 1000;
    cpuStressTimer = setInterval(function () {
      if (Date.now() >= endTime) {
        clearInterval(cpuStressTimer);
        cpuStressTimer = null;
        simulateCpuStress = false;
        addEvent("recovery", "CPU stress ended");
        return;
      }
      var cpuEnd = Date.now() + 50;
      while (Date.now() < cpuEnd) {
        Math.random() * Math.random();
      }
    }, 100);

    res.json({
      success: true,
      message: "CPU stress for " + duration + "s",
    });
  } else if (!enabled) {
    if (cpuStressTimer) {
      clearInterval(cpuStressTimer);
      cpuStressTimer = null;
    }
    simulateCpuStress = false;
    addEvent("recovery", "CPU stress manually stopped");
    res.json({ success: true, message: "CPU stress stopped" });
  } else {
    res.json({ success: false, message: "CPU stress already active" });
  }
});

app.post("/chaos/reset", function (_req, res) {
  simulateDelay = 0;
  simulateFailure = false;
  if (cpuStressTimer) {
    clearInterval(cpuStressTimer);
    cpuStressTimer = null;
  }
  simulateCpuStress = false;
  appUpGauge.set(1);
  activeExperimentsGauge.set(0);
  addEvent("recovery", "All chaos experiments reset - system nominal");
  res.json({ success: true, message: "All chaos reset - system nominal" });
});

// ── AlertManager Webhook ──

app.post("/webhook/alert", function (req, res) {
  var payload = req.body;
  var alertList = payload.alerts || [];

  alertList.forEach(function (alert) {
    var alertEvent = {
      name: (alert.labels && alert.labels.alertname) || "Unknown",
      status: alert.status,
      severity: (alert.labels && alert.labels.severity) || "unknown",
      summary: (alert.annotations && alert.annotations.summary) || "",
      startsAt: alert.startsAt,
      endsAt: alert.endsAt,
    };

    if (alert.status === "firing") {
      alerts.push(alertEvent);
      addEvent("alert", "Alert FIRING: " + alertEvent.name, alertEvent);
    } else {
      var idx = alerts.findIndex(function (a) {
        return a.name === alertEvent.name;
      });
      if (idx >= 0) alerts.splice(idx, 1);
      addEvent("recovery", "Alert RESOLVED: " + alertEvent.name, alertEvent);
    }
  });

  io.emit("alerts", alerts);
  res.json({ status: "received", processed: alertList.length });
});

// ================================================================
//  WEBSOCKET
// ================================================================
io.on("connection", function (socket) {
  wsClientsGauge.set(io.engine.clientsCount);
  addEvent("system", "Client connected (" + io.engine.clientsCount + " total)");

  socket.emit("init", {
    status: {
      healthy: !simulateFailure,
      chaos: {
        delayMs: simulateDelay,
        failureMode: simulateFailure,
        cpuStress: simulateCpuStress,
      },
      resilience: calculateResilience(),
    },
    events: events.slice(0, 50),
    alerts: alerts,
  });

  socket.on("disconnect", function () {
    wsClientsGauge.set(io.engine.clientsCount);
  });
});

// Periodic metrics broadcast every 2 seconds
setInterval(function () {
  var snapshot = {
    timestamp: new Date().toISOString(),
    totalRequests: totalRequests,
    totalErrors: totalErrors,
    errorRate: totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0,
    delayMs: simulateDelay,
    failureMode: simulateFailure,
    cpuStress: simulateCpuStress,
    resilience: calculateResilience(),
    connectedClients: io.engine.clientsCount,
    uptime: process.uptime(),
    memoryMB:
      Math.round((process.memoryUsage().rss / 1024 / 1024) * 10) / 10,
  };

  metricsHistory.push(snapshot);
  if (metricsHistory.length > MAX_HISTORY) metricsHistory.shift();

  io.emit("metrics", snapshot);
}, 2000);

// ================================================================
//  START
// ================================================================
async function start() {
  await initKafka();

  server.listen(PORT, function () {
    console.log("");
    console.log("  ================================================");
    console.log("    ChaosForge Backend v2.0.0");
    console.log("  ================================================");
    console.log("    Port:       " + PORT);
    console.log("    Kafka:      " + (KAFKA_ENABLED ? "enabled" : "disabled"));
    console.log("    WebSocket:  enabled");
    console.log("    Prometheus: /metrics");
    console.log("  ================================================");
    console.log("");
    addEvent("system", "ChaosForge backend started", { port: PORT });
  });
}

start();
