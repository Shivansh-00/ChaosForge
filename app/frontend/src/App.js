import React, { useState, useEffect, useCallback } from "react";

const API = process.env.REACT_APP_API_URL || "http://localhost:3000";

function ResilienceGauge({ score }) {
  const color = score >= 80 ? "#22c55e" : score >= 50 ? "#eab308" : "#ef4444";
  return (
    <div style={{ textAlign: "center" }}>
      <div
        style={{
          width: 140,
          height: 140,
          borderRadius: "50%",
          border: `8px solid ${color}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          margin: "0 auto",
          background: "#111",
        }}
      >
        <span style={{ fontSize: 36, fontWeight: 700, color }}>{score}</span>
      </div>
      <p style={{ marginTop: 8, color: "#aaa", fontSize: 14 }}>
        Resilience Score
      </p>
    </div>
  );
}

export default function App() {
  const [status, setStatus] = useState(null);
  const [log, setLog] = useState([]);
  const [delayMs, setDelayMs] = useState(2000);
  const [score, setScore] = useState(100);
  const [chaosActive, setChaosActive] = useState(false);

  const addLog = useCallback((msg) => {
    setLog((prev) => [
      { time: new Date().toLocaleTimeString(), msg },
      ...prev.slice(0, 49),
    ]);
  }, []);

  // Poll status
  useEffect(() => {
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`${API}/api/status`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setStatus(data);
      } catch {
        setStatus({ healthy: false });
      }
    }, 3000);
    return () => clearInterval(poll);
  }, []);

  // Recalculate score when status changes
  useEffect(() => {
    if (!status) return;
    setScore((prev) => {
      if (!status.healthy) return Math.max(0, prev - 5);
      if (status.chaos?.delayMs > 0) return Math.max(0, prev - 2);
      return Math.min(100, prev + 1);
    });
  }, [status]);

  async function injectDelay() {
    await fetch(`${API}/chaos/delay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ms: delayMs }),
    });
    setChaosActive(true);
    addLog(`Injected ${delayMs}ms latency`);
  }

  async function injectFailure() {
    await fetch(`${API}/chaos/failure`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: true }),
    });
    setChaosActive(true);
    addLog("Enabled failure mode — 500 errors");
  }

  async function resetChaos() {
    await fetch(`${API}/chaos/reset`, { method: "POST" });
    setChaosActive(false);
    addLog("Chaos reset — system recovering");
  }

  const healthy = status?.healthy !== false;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0a0a0a",
        color: "#e5e5e5",
        fontFamily: "'Segoe UI', sans-serif",
        padding: 32,
      }}
    >
      <h1 style={{ fontSize: 28, fontWeight: 700 }}>
        ⚡ ChaosForge{" "}
        <span style={{ fontWeight: 400, fontSize: 16, color: "#888" }}>
          Resilience Dashboard
        </span>
      </h1>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 24,
          marginTop: 24,
        }}
      >
        {/* Status Card */}
        <div
          style={{
            background: "#161616",
            borderRadius: 12,
            padding: 24,
            border: `1px solid ${healthy ? "#22c55e" : "#ef4444"}`,
          }}
        >
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>System Status</h2>
          <div
            style={{
              fontSize: 40,
              fontWeight: 700,
              color: healthy ? "#22c55e" : "#ef4444",
            }}
          >
            {healthy ? "HEALTHY" : "DEGRADED"}
          </div>
          {status && (
            <p style={{ color: "#888", fontSize: 13, marginTop: 8 }}>
              Uptime:{" "}
              {status.uptime ? `${Math.floor(status.uptime)}s` : "N/A"}
              {status.chaos?.delayMs > 0 &&
                ` · Delay: ${status.chaos.delayMs}ms`}
            </p>
          )}
        </div>

        {/* Resilience Score */}
        <div
          style={{
            background: "#161616",
            borderRadius: 12,
            padding: 24,
            border: "1px solid #333",
          }}
        >
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>Resilience</h2>
          <ResilienceGauge score={score} />
        </div>

        {/* Chaos Controls */}
        <div
          style={{
            background: "#161616",
            borderRadius: 12,
            padding: 24,
            border: `1px solid ${chaosActive ? "#ef4444" : "#333"}`,
          }}
        >
          <h2 style={{ fontSize: 16, marginBottom: 12 }}>Chaos Controls</h2>
          <div
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="number"
                min={0}
                max={30000}
                value={delayMs}
                onChange={(e) => setDelayMs(Number(e.target.value))}
                style={{
                  width: 80,
                  padding: "6px 8px",
                  borderRadius: 6,
                  border: "1px solid #555",
                  background: "#222",
                  color: "#fff",
                }}
              />
              <button onClick={injectDelay} style={btnStyle("#eab308")}>
                Inject Latency
              </button>
            </div>
            <button onClick={injectFailure} style={btnStyle("#ef4444")}>
              💥 Inject Failure
            </button>
            <button onClick={resetChaos} style={btnStyle("#22c55e")}>
              🔄 Reset / Heal
            </button>
          </div>
        </div>
      </div>

      {/* Event Log */}
      <div
        style={{
          marginTop: 32,
          background: "#111",
          borderRadius: 12,
          padding: 20,
          border: "1px solid #333",
          maxHeight: 300,
          overflowY: "auto",
        }}
      >
        <h2 style={{ fontSize: 16, marginBottom: 12 }}>Event Log</h2>
        {log.length === 0 ? (
          <p style={{ color: "#555" }}>No events yet.</p>
        ) : (
          log.map((entry, i) => (
            <div key={i} style={{ fontSize: 13, color: "#ccc", padding: "3px 0" }}>
              <span style={{ color: "#666", marginRight: 8 }}>{entry.time}</span>
              {entry.msg}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function btnStyle(color) {
  return {
    padding: "8px 16px",
    borderRadius: 6,
    border: "none",
    background: color,
    color: "#000",
    fontWeight: 600,
    cursor: "pointer",
    fontSize: 13,
  };
}
