import React, { useState, useEffect, useCallback, useRef } from "react";
import { io } from "socket.io-client";
import {
  LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from "recharts";

const API = process.env.REACT_APP_API_URL != null ? process.env.REACT_APP_API_URL : "http://localhost:3000";

// ================================================================
//  COLOR PALETTE
// ================================================================
const C = {
  bg: "#06060a", card: "#0d0d14", cardHover: "#12121c",
  border: "#1a1a2e", borderActive: "#2a2a4e",
  cyan: "#00d4ff", green: "#10b981", yellow: "#f59e0b",
  red: "#ef4444", purple: "#a855f7", text: "#f0f0f5",
  muted: "#6b7280", dim: "#3b3b5c",
};

// ================================================================
//  SMALL COMPONENTS
// ================================================================
function ResilienceGauge({ score }) {
  const r = 62, circ = 2 * Math.PI * r;
  const progress = (score / 100) * circ;
  const color = score >= 80 ? C.green : score >= 50 ? C.yellow : C.red;
  const grade = score >= 80 ? "EXCELLENT" : score >= 60 ? "GOOD" : score >= 40 ? "DEGRADED" : "CRITICAL";
  return (
    <div style={{ textAlign: "center" }}>
      <svg width="160" height="160" viewBox="0 0 160 160">
        <circle cx="80" cy="80" r={r} fill="none" stroke={C.border} strokeWidth="8" />
        <circle cx="80" cy="80" r={r} fill="none" stroke={color} strokeWidth="8"
          strokeDasharray={`${progress} ${circ}`} strokeLinecap="round"
          transform="rotate(-90 80 80)"
          style={{ transition: "stroke-dasharray 0.6s ease-out" }} />
        <text x="80" y="72" textAnchor="middle" fill={color} fontSize="36" fontWeight="800">{score}</text>
        <text x="80" y="94" textAnchor="middle" fill={C.muted} fontSize="12">/100</text>
      </svg>
      <div style={{ color, fontSize: 13, fontWeight: 700, letterSpacing: 2 }}>{grade}</div>
    </div>
  );
}

function StatCard({ label, value, unit, color, icon }) {
  return (
    <div style={{ background: C.card, borderRadius: 12, padding: "18px 20px", border: `1px solid ${C.border}`, minWidth: 130 }}>
      <div style={{ fontSize: 12, color: C.muted, marginBottom: 6, textTransform: "uppercase", letterSpacing: 1 }}>
        {icon && <span style={{ marginRight: 6 }}>{icon}</span>}{label}
      </div>
      <div style={{ fontSize: 28, fontWeight: 800, color: color || C.text }}>
        {value}<span style={{ fontSize: 14, fontWeight: 400, color: C.muted, marginLeft: 4 }}>{unit}</span>
      </div>
    </div>
  );
}

function EventBadge({ type }) {
  const map = {
    chaos: { bg: "#ef444420", color: C.red, text: "CHAOS" },
    alert: { bg: "#f59e0b20", color: C.yellow, text: "ALERT" },
    recovery: { bg: "#10b98120", color: C.green, text: "RECOVER" },
    system: { bg: "#00d4ff20", color: C.cyan, text: "SYSTEM" },
    warning: { bg: "#a855f720", color: C.purple, text: "WARN" },
  };
  const s = map[type] || map.system;
  return (
    <span style={{ background: s.bg, color: s.color, padding: "2px 8px", borderRadius: 4, fontSize: 10, fontWeight: 700, letterSpacing: 1 }}>
      {s.text}
    </span>
  );
}

function Btn({ onClick, color, children, disabled, small }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      padding: small ? "6px 12px" : "10px 20px", borderRadius: 8, border: "none",
      background: disabled ? C.dim : color, color: "#fff", fontWeight: 700,
      cursor: disabled ? "not-allowed" : "pointer", fontSize: small ? 12 : 13,
      opacity: disabled ? 0.5 : 1, transition: "all 0.2s",
      boxShadow: disabled ? "none" : `0 0 20px ${color}40`,
    }}>{children}</button>
  );
}

// ================================================================
//  MAIN APP
// ================================================================
export default function App() {
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState(null);
  const [events, setEvents] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [chartData, setChartData] = useState([]);
  const [delayMs, setDelayMs] = useState(2000);
  const [cpuDuration, setCpuDuration] = useState(30);
  const [autoDemo, setAutoDemo] = useState(false);
  const socketRef = useRef(null);

  const addLog = useCallback(function (type, msg) {
    setEvents(function (prev) {
      var next = [{ id: Date.now() + Math.random(), timestamp: new Date().toISOString(), type: type, message: msg }, ...prev];
      return next.slice(0, 100);
    });
  }, []);

  // ── WebSocket Connection ──
  useEffect(function () {
    var socket = io(API, { transports: ["websocket", "polling"], reconnection: true });
    socketRef.current = socket;

    socket.on("connect", function () { setConnected(true); });
    socket.on("disconnect", function () { setConnected(false); });

    socket.on("init", function (data) {
      if (data.events) setEvents(data.events);
      if (data.alerts) setAlerts(data.alerts);
      if (data.status) setStatus(data.status);
    });

    socket.on("event", function (evt) {
      setEvents(function (prev) { return [evt].concat(prev).slice(0, 100); });
    });

    socket.on("metrics", function (m) {
      setStatus(function () {
        return {
          healthy: !m.failureMode,
          chaos: { delayMs: m.delayMs, failureMode: m.failureMode, cpuStress: m.cpuStress },
          resilience: m.resilience,
          connectedClients: m.connectedClients,
          uptime: m.uptime,
          memoryMB: m.memoryMB,
        };
      });
      setChartData(function (prev) {
        var t = new Date(m.timestamp).toLocaleTimeString();
        var point = { time: t, requests: m.totalRequests, errors: m.totalErrors, errorRate: Math.round(m.errorRate * 100) / 100, score: m.resilience.score };
        var next = prev.concat([point]);
        return next.length > 30 ? next.slice(next.length - 30) : next;
      });
    });

    socket.on("alerts", function (a) { setAlerts(a); });

    return function () { socket.close(); };
  }, []);

  // ── Polling fallback ──
  useEffect(function () {
    if (connected) return;
    var interval = setInterval(function () {
      fetch(API + "/api/status").then(function (r) { return r.json(); }).then(function (data) {
        setStatus({ healthy: data.healthy, chaos: data.chaos, resilience: data.resilience, connectedClients: data.connectedClients, uptime: data.uptime });
      }).catch(function () {});
    }, 3000);
    return function () { clearInterval(interval); };
  }, [connected]);

  // ── Chaos Actions ──
  function postChaos(path, body) {
    return fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  }
  function injectDelay() { postChaos("/chaos/delay", { ms: delayMs }); addLog("chaos", "Injected " + delayMs + "ms latency"); }
  function injectFailure() { postChaos("/chaos/failure", { enabled: true }); addLog("chaos", "Enabled failure mode - 500 errors"); }
  function injectCpu() { postChaos("/chaos/cpu", { enabled: true, duration: cpuDuration }); addLog("chaos", "CPU stress for " + cpuDuration + "s"); }
  function resetChaos() { postChaos("/chaos/reset", {}); addLog("recovery", "Chaos reset - system recovering"); }

  // ── Auto Demo ──
  async function runAutoDemo() {
    if (autoDemo) return;
    setAutoDemo(true);
    addLog("system", "AUTO-DEMO: Starting sequence...");
    await wait(3000);

    addLog("chaos", "AUTO-DEMO: Injecting 3s latency...");
    await postChaos("/chaos/delay", { ms: 3000 });
    await wait(10000);

    addLog("chaos", "AUTO-DEMO: Enabling failure mode...");
    await postChaos("/chaos/failure", { enabled: true });
    await wait(12000);

    addLog("recovery", "AUTO-DEMO: Auto-recovering...");
    await postChaos("/chaos/reset", {});
    await wait(8000);

    addLog("system", "AUTO-DEMO: Complete!");
    setAutoDemo(false);
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var healthy = status ? status.healthy : true;
  var score = status && status.resilience ? status.resilience.score : 100;
  var resilience = status && status.resilience ? status.resilience : {};
  var chaos = status && status.chaos ? status.chaos : {};
  var chaosActive = chaos.delayMs > 0 || chaos.failureMode || chaos.cpuStress;

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif", padding: "20px 28px" }}>
      {/* ── HEADER ── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 30 }}>&#9889;</span>
          <div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: -0.5 }}>ChaosForge</h1>
            <span style={{ fontSize: 12, color: C.muted }}>Kubernetes Chaos Engineering & Resilience Platform</span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 13 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: connected ? C.green : C.red,
              boxShadow: connected ? `0 0 8px ${C.green}` : `0 0 8px ${C.red}`,
              animation: connected ? "pulse 2s infinite" : "none" }} />
            {connected ? "Live" : "Connecting..."}
          </span>
          {status && status.connectedClients != null && (
            <span style={{ color: C.muted }}>{status.connectedClients} client{status.connectedClients !== 1 ? "s" : ""}</span>
          )}
          <a href="http://localhost:3002" target="_blank" rel="noopener noreferrer"
            style={{ color: C.cyan, textDecoration: "none", fontWeight: 600, padding: "4px 12px", border: `1px solid ${C.cyan}40`, borderRadius: 6 }}>
            Grafana
          </a>
          <a href="http://localhost:9090" target="_blank" rel="noopener noreferrer"
            style={{ color: C.yellow, textDecoration: "none", fontWeight: 600, padding: "4px 12px", border: `1px solid ${C.yellow}40`, borderRadius: 6 }}>
            Prometheus
          </a>
        </div>
      </div>

      {/* ── ROW 1: STATUS + SCORE + STATS ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr 1fr 1fr 1fr", gap: 16, marginBottom: 20 }}>
        {/* System Status */}
        <div style={{
          background: C.card, borderRadius: 14, padding: 24,
          border: `2px solid ${healthy ? C.green : C.red}`,
          boxShadow: `0 0 30px ${healthy ? C.green : C.red}15`,
          display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center",
        }}>
          <div style={{ width: 16, height: 16, borderRadius: "50%", background: healthy ? C.green : C.red,
            boxShadow: `0 0 16px ${healthy ? C.green : C.red}`, marginBottom: 12 }} />
          <div style={{ fontSize: 22, fontWeight: 800, color: healthy ? C.green : C.red }}>
            {healthy ? "HEALTHY" : "DEGRADED"}
          </div>
          <div style={{ fontSize: 11, color: C.muted, marginTop: 6 }}>
            {status && status.uptime ? Math.floor(status.uptime) + "s uptime" : "..."}
          </div>
        </div>

        {/* Resilience Gauge */}
        <div style={{ background: C.card, borderRadius: 14, padding: 16, border: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <ResilienceGauge score={score} />
        </div>

        <StatCard label="Uptime" value={resilience.uptimePct || "100"} unit="%" color={C.green} icon="&#x1F4C8;" />
        <StatCard label="Error Rate" value={resilience.errorRate || "0"} unit="%" color={resilience.errorRate > 1 ? C.red : C.green} icon="&#x26A0;" />
        <StatCard label="Experiments" value={resilience.activeExperiments || 0} unit="active" color={chaosActive ? C.red : C.cyan} icon="&#x1F9EA;" />
        <StatCard label="Alerts" value={alerts.length} unit="firing" color={alerts.length > 0 ? C.red : C.green} icon="&#x1F514;" />
      </div>

      {/* ── ROW 2: CHARTS ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
        {/* Request & Error Chart */}
        <div style={{ background: C.card, borderRadius: 14, padding: 20, border: `1px solid ${C.border}` }}>
          <h3 style={{ margin: "0 0 16px", fontSize: 14, color: C.muted, fontWeight: 600 }}>REQUESTS & ERRORS</h3>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis dataKey="time" stroke={C.muted} tick={{ fontSize: 10 }} />
              <YAxis stroke={C.muted} tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="requests" stroke={C.cyan} strokeWidth={2} dot={false} name="Total Requests" />
              <Line type="monotone" dataKey="errors" stroke={C.red} strokeWidth={2} dot={false} name="Errors" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Resilience Score Over Time */}
        <div style={{ background: C.card, borderRadius: 14, padding: 20, border: `1px solid ${C.border}` }}>
          <h3 style={{ margin: "0 0 16px", fontSize: 14, color: C.muted, fontWeight: 600 }}>RESILIENCE SCORE</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.border} />
              <XAxis dataKey="time" stroke={C.muted} tick={{ fontSize: 10 }} />
              <YAxis domain={[0, 100]} stroke={C.muted} tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text }} />
              <defs>
                <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={C.green} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={C.green} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="score" stroke={C.green} strokeWidth={2} fill="url(#scoreGradient)" name="Score" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── ROW 3: CONTROLS + EVENTS ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: 16 }}>
        {/* Chaos Controls */}
        <div style={{ background: C.card, borderRadius: 14, padding: 24, border: `1px solid ${chaosActive ? C.red + "60" : C.border}` }}>
          <h3 style={{ margin: "0 0 18px", fontSize: 14, color: C.muted, fontWeight: 600 }}>CHAOS CONTROLS</h3>

          {/* Latency */}
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12, color: C.muted, display: "block", marginBottom: 6 }}>Latency Injection</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="range" min={0} max={5000} step={100} value={delayMs}
                onChange={function (e) { setDelayMs(Number(e.target.value)); }}
                style={{ flex: 1, accentColor: C.yellow }} />
              <span style={{ fontSize: 13, color: C.yellow, fontWeight: 700, minWidth: 50, textAlign: "right" }}>{delayMs}ms</span>
              <Btn onClick={injectDelay} color={C.yellow} small disabled={autoDemo}>Inject</Btn>
            </div>
          </div>

          {/* CPU Stress */}
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12, color: C.muted, display: "block", marginBottom: 6 }}>CPU Stress</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="range" min={5} max={60} step={5} value={cpuDuration}
                onChange={function (e) { setCpuDuration(Number(e.target.value)); }}
                style={{ flex: 1, accentColor: C.purple }} />
              <span style={{ fontSize: 13, color: C.purple, fontWeight: 700, minWidth: 40, textAlign: "right" }}>{cpuDuration}s</span>
              <Btn onClick={injectCpu} color={C.purple} small disabled={autoDemo}>Stress</Btn>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
            <Btn onClick={injectFailure} color={C.red} disabled={autoDemo}>&#x1F4A5;  Inject Failure (500s)</Btn>
            <Btn onClick={resetChaos} color={C.green} disabled={autoDemo}>&#x1F504;  Reset / Auto-Heal</Btn>
            <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 12, marginTop: 4 }}>
              <Btn onClick={runAutoDemo} color={C.cyan} disabled={autoDemo}>
                {autoDemo ? "&#x23F3; Demo Running..." : "&#x1F3AC; Run Auto-Demo"}
              </Btn>
              {autoDemo && <div style={{ fontSize: 11, color: C.cyan, marginTop: 6 }}>Auto-demo in progress... watch the metrics!</div>}
            </div>
          </div>

          {/* Active Experiments */}
          {chaosActive && (
            <div style={{ marginTop: 16, padding: 12, background: C.red + "10", borderRadius: 8, border: `1px solid ${C.red}30` }}>
              <div style={{ fontSize: 12, color: C.red, fontWeight: 700 }}>ACTIVE EXPERIMENTS</div>
              {chaos.delayMs > 0 && <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>&#x23F1; Latency: {chaos.delayMs}ms</div>}
              {chaos.failureMode && <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>&#x1F4A5; Failure Mode: ON</div>}
              {chaos.cpuStress && <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>&#x1F525; CPU Stress: Active</div>}
            </div>
          )}
        </div>

        {/* Event Log */}
        <div style={{ background: C.card, borderRadius: 14, padding: 20, border: `1px solid ${C.border}`, maxHeight: 420, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 14, color: C.muted, fontWeight: 600 }}>EVENT STREAM</h3>
            <span style={{ fontSize: 11, color: C.dim }}>{events.length} events</span>
          </div>
          <div style={{ flex: 1, overflowY: "auto", paddingRight: 4 }}>
            {events.length === 0 ? (
              <div style={{ color: C.dim, fontSize: 13, textAlign: "center", padding: 40 }}>Waiting for events...</div>
            ) : (
              events.map(function (evt) {
                return (
                  <div key={evt.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "6px 0", borderBottom: `1px solid ${C.border}30`, animation: "fadeIn 0.3s" }}>
                    <span style={{ fontSize: 10, color: C.dim, minWidth: 68, fontFamily: "monospace", paddingTop: 2 }}>
                      {new Date(evt.timestamp).toLocaleTimeString()}
                    </span>
                    <EventBadge type={evt.type} />
                    <span style={{ fontSize: 12, color: C.text }}>{evt.message}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ── ARCHITECTURE BANNER ── */}
      <div style={{ marginTop: 20, background: C.card, borderRadius: 14, padding: 20, border: `1px solid ${C.border}`, textAlign: "center" }}>
        <div style={{ fontSize: 12, color: C.muted, marginBottom: 12, letterSpacing: 2, textTransform: "uppercase" }}>Architecture</div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13 }}>
          {["React Dashboard", "&#x2192;", "Node.js + WebSocket", "&#x2192;", "Kafka", "&#x2192;", "Prometheus", "&#x2192;", "Grafana"].map(function (item, i) {
            if (item === "&#x2192;") return <span key={i} style={{ color: C.dim }} dangerouslySetInnerHTML={{ __html: "&#x2192;" }} />;
            return (
              <span key={i} style={{ background: C.bg, padding: "6px 14px", borderRadius: 8, border: `1px solid ${C.border}`, color: C.cyan, fontWeight: 600 }}>
                {item}
              </span>
            );
          })}
        </div>
        <div style={{ display: "flex", justifyContent: "center", gap: 24, marginTop: 16, fontSize: 12 }}>
          <span style={{ color: C.muted }}>AlertManager &#x2192; Webhook &#x2192; Auto-Heal</span>
          <span style={{ color: C.muted }}>|</span>
          <span style={{ color: C.muted }}>LitmusChaos &#x2192; Pod Delete / Network Latency</span>
        </div>
      </div>

      {/* ── FOOTER ── */}
      <div style={{ marginTop: 20, textAlign: "center", fontSize: 12, color: C.dim, padding: 8 }}>
        ChaosForge v2.0.0 &mdash; Kubernetes Chaos Engineering & Resilience Platform
        &nbsp;|&nbsp; <a href="http://localhost:9090" target="_blank" rel="noopener noreferrer" style={{ color: C.muted }}>Prometheus :9090</a>
        &nbsp;|&nbsp; <a href="http://localhost:3002" target="_blank" rel="noopener noreferrer" style={{ color: C.muted }}>Grafana :3002</a>
        &nbsp;|&nbsp; <a href="http://localhost:9093" target="_blank" rel="noopener noreferrer" style={{ color: C.muted }}>AlertManager :9093</a>
        &nbsp;|&nbsp; <a href="http://localhost:8080" target="_blank" rel="noopener noreferrer" style={{ color: C.muted }}>Kafka UI :8080</a>
      </div>

      {/* ── ANIMATIONS ── */}
      <style>{`
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: ${C.bg}; }
        ::-webkit-scrollbar-thumb { background: ${C.dim}; border-radius: 3px; }
        * { box-sizing: border-box; margin: 0; }
        body { margin: 0; background: ${C.bg}; }
        input[type=range] { height: 4px; }
      `}</style>
    </div>
  );
}
