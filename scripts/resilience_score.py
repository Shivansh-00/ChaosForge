"""
ChaosForge Resilience Score Calculator
=======================================

Calculates a resilience score (0–100) based on:
  - Uptime percentage
  - Error rate
  - Recovery time
  - Latency P95

Formula:
  score = uptime_pct - (error_rate_penalty) - (recovery_time_penalty) - (latency_penalty)

Can pull live data from Prometheus or run in CI mode with simulated values.
"""

import argparse
import json
import sys
from urllib.request import urlopen, Request
from urllib.error import URLError
from urllib.parse import quote


def query_prometheus(base_url, query):
    """Query Prometheus instant query API."""
    url = f"{base_url}/api/v1/query?query={quote(query)}"
    req = Request(url)
    with urlopen(req, timeout=10) as resp:
        data = json.loads(resp.read().decode())
        if data["status"] == "success" and data["data"]["result"]:
            return float(data["data"]["result"][0]["value"][1])
    return None


def calculate_score(uptime_pct, error_rate, recovery_seconds, latency_p95):
    """
    Compute resilience score out of 100.

    Weights:
      - Uptime:    base score (0-100)
      - Errors:    -20 per 1% error rate
      - Recovery:  -1 per 10s of recovery time (max -20)
      - Latency:   -5 per second of P95 latency above 0.5s (max -20)
    """
    score = uptime_pct

    # Error rate penalty: each 1% error rate costs 20 points
    error_penalty = min(error_rate * 20, 40)
    score -= error_penalty

    # Recovery time penalty: each 10s costs 1 point, max 20
    recovery_penalty = min(recovery_seconds / 10, 20)
    score -= recovery_penalty

    # Latency penalty: each second above 0.5s threshold costs 5 points, max 20
    latency_excess = max(0, latency_p95 - 0.5)
    latency_penalty = min(latency_excess * 5, 20)
    score -= latency_penalty

    return max(0, min(100, round(score, 1)))


def get_live_metrics(prometheus_url):
    """Fetch live metrics from Prometheus."""
    # Uptime — ratio of successful requests
    total = query_prometheus(prometheus_url,
        "sum(rate(http_requests_total[5m]))")
    errors = query_prometheus(prometheus_url,
        'sum(rate(http_requests_total{status=~"5.."}[5m]))')

    if total and total > 0 and errors is not None:
        error_rate = (errors / total) * 100
        uptime_pct = 100 - error_rate
    else:
        uptime_pct = 100.0
        error_rate = 0.0

    # P95 latency
    latency_p95 = query_prometheus(prometheus_url,
        "histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))")
    if latency_p95 is None:
        latency_p95 = 0.05

    # Recovery time — estimated from last alert resolution
    # (simplified: use 0 if no recent incidents)
    recovery_seconds = 0.0
    alert_count = query_prometheus(prometheus_url,
        'count(ALERTS{alertstate="firing"})')
    if alert_count and alert_count > 0:
        recovery_seconds = 30.0  # assume 30s if alerts are currently firing

    return uptime_pct, error_rate, recovery_seconds, latency_p95


def print_report(uptime, error_rate, recovery, latency, score):
    """Print a formatted resilience report."""
    print()
    print("=" * 52)
    print("  ⚡ ChaosForge — Resilience Report")
    print("=" * 52)
    print(f"  Uptime:          {uptime:.1f}%")
    print(f"  Error Rate:      {error_rate:.2f}%")
    print(f"  Recovery Time:   {recovery:.0f}s")
    print(f"  Latency (P95):   {latency:.3f}s")
    print("-" * 52)

    if score >= 80:
        grade = "EXCELLENT"
        icon = "🟢"
    elif score >= 60:
        grade = "GOOD"
        icon = "🟡"
    elif score >= 40:
        grade = "DEGRADED"
        icon = "🟠"
    else:
        grade = "CRITICAL"
        icon = "🔴"

    print(f"  {icon}  Resilience Score:  {score}/100  ({grade})")
    print("=" * 52)
    print()


def main():
    parser = argparse.ArgumentParser(description="ChaosForge Resilience Score")
    parser.add_argument("--prometheus-url", default="http://localhost:30090",
                        help="Prometheus base URL")
    parser.add_argument("--mode", choices=["live", "ci"], default="live",
                        help="live=query Prometheus, ci=use simulated values")
    args = parser.parse_args()

    if args.mode == "ci" or not args.prometheus_url:
        # CI mode: simulate a post-recovery scenario
        uptime_pct = 98.5
        error_rate = 0.5
        recovery_seconds = 25.0
        latency_p95 = 0.8
    else:
        try:
            uptime_pct, error_rate, recovery_seconds, latency_p95 = \
                get_live_metrics(args.prometheus_url)
        except (URLError, ConnectionError) as e:
            print(f"Could not reach Prometheus at {args.prometheus_url}: {e}")
            print("Falling back to simulated values.")
            uptime_pct = 95.0
            error_rate = 2.5
            recovery_seconds = 25.0
            latency_p95 = 0.8

    score = calculate_score(uptime_pct, error_rate, recovery_seconds, latency_p95)
    print_report(uptime_pct, error_rate, recovery_seconds, latency_p95, score)

    # Exit with non-zero if score is critically low (useful in CI)
    if score < 40:
        sys.exit(1)


if __name__ == "__main__":
    main()
