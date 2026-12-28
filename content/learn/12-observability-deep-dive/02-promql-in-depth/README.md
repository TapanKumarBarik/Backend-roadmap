# 02 - PromQL in Depth

<!-- hero: hld -->
**Track 12: Observability Deep Dive · Lesson 3 of 9** · Prerequisites: [01 - Prometheus Fundamentals](../01-prometheus-fundamentals/README.md), [10 - Observability: Logging & Metrics](../../03-kubernetes/10-observability-logging-and-metrics/README.md)

> [!sixty]
> 1. **Never alert on raw counter values.** Counters reset on Pod restarts; always wrap them in `rate()` (for per-second alerts) or `increase()` over a window at least 4x your scrape interval.
> 2. **Use `rate()` for alerts and dashboards, `irate()` only for burst inspection.** `rate()` averages across all samples in the window; `irate()` looks only at the last two samples and produces noisy spikes.
> 3. **Preserve `le` when computing `histogram_quantile()`.** You must aggregate with `sum by (le)` (or `sum by (le, service)`); dropping `le` yields `NaN` or `+Inf`.
> 4. **Pre-aggregate expensive queries with Recording Rules.** Heavy `histogram_quantile()` expressions across thousands of pods should be pre-computed on a 15s–30s interval into `job:metric:op` series.
> 5. **Avoid `absent()` traps in Alertmanager.** Prefer deterministic boolean expressions like `up{job="billing-api"} == 0` so alerts cleanly resolve when the target recovers.

> [!TIP]
> **The Golden Rule of PromQL Math**: **Never alert on raw counts; always alert on normalized ratios and percentiles.** A counter alone tells you nothing about degradation; wrap it in `rate()` over a window at least \(4\times\) your scrape interval. When computing latencies with **`histogram_quantile`**, **you must retain the bucket boundary label using `sum by (le)`**. Omitting `by (le)` collapses bucket thresholds and causes the quantile function to output `NaN` or `+Inf`.

## Roadmap

Writing a PromQL query that looks plausible on a calm day can silently return `NaN`, miss a counter reset, or time out during an outage if you misuse `irate()`, drop `le`, or scan too many series at once.

After this lecture you will be able to:
- Distinguish instant vectors, range vectors, and scalars, and choose `rate()` vs. `irate()` vs. `increase()`.
- Compute accurate P50/P95/P99 latencies from cumulative buckets using `histogram_quantile()` and `sum by (le)`.
- Join metrics safely with vector matching (`on`, `ignoring`, `group_left`) and compute error-rate ratios.
- Offload heavy dashboard and SLO queries into Prometheus recording rules.

> [!key]
> Every PromQL aggregation strips labels unless you keep them with `by (...)`—so `rate()` inside `sum by (le)` is the mandatory pattern for distributed latency quantiles.

<!-- play: learn-obs-budget-lab -->

---

## 1. Visual Mental Models: Rate Calculations & Quantile Interpolation

PromQL operates entirely on multi-dimensional time series. Understanding how the query engine calculates rates and estimates percentiles across discrete sample windows is vital to preventing false alarms.

### `rate()` vs `irate()` Window Evaluation

**Part 1: `rate()` — Smoothed Per-Second Trend**

```mermaid
sequenceDiagram
    autonumber
    actor Engine as PromQL Engine
    participant TSDB as TSDB
    participant Output as Computed Vector

    Note over Engine: rate(http_requests_total[5m]) (20 samples)
    Engine->>TSDB: Fetch all 20 samples in 5m window
    Note over Engine: Extrapolates first/last + counter resets<br/>Smooth trend ideal for alerting
    Engine-->>Output: Smoothed per-second rate
```

**Part 2: `irate()` — Instantaneous Burst Slope**

```mermaid
sequenceDiagram
    autonumber
    actor Engine as PromQL Engine
    participant TSDB as TSDB
    participant Output as Computed Vector

    Note over Engine: irate(http_requests_total[5m]) (20 samples)
    Engine->>TSDB: Fetch samples in 5m window
    Note over Engine: Uses ONLY last 2 raw samples<br/>Spiky, reveals bursts, unfit for alerts
    Engine-->>Output: Instant burst slope
```

> [!model]
> Think of PromQL as a **two-stage pipeline**: first `rate(metric[5m])` turns each raw cumulative counter into a smooth per-second speed, and only *then* does `sum by (...)` or `histogram_quantile()` combine those speeds across pods.

> [!pitfall]
> **Calling `rate(sum(http_requests_total)[5m])` or `sum(http_requests_total)` before `rate()`.** Summing counters *before* `rate()` hides individual pod counter resets and produces false negative spikes when a single pod restarts. Always put `rate()` on the inside and `sum()` on the outside.

---

### How `histogram_quantile` Interpolates Latency Buckets

Prometheus does not record individual request durations; instead, client libraries increment pre-allocated cumulative boundary buckets (`le` = less than or equal to):

**Step 1: Aggregate Cumulative Buckets Preserving `le`**

```mermaid
flowchart LR
    subgraph RawBuckets ["Cumulative Buckets (_bucket)"]
        B1["le='0.05': 1,200"]
        B2["le='0.1': 3,400"]
        B3["le='0.5': 4,800"]
        B4["le='1.0': 4,950"]
        B5["le='+Inf': 5,000"]
    end
    SumLe["sum by (le) (rate(...[5m]))<br/>Preserves 'le' dimension"]
    B1 & B2 & B3 & B4 & B5 --> SumLe
```

**Step 2: Interpolate Percentile Rank**

```mermaid
flowchart TD
    SumLe["Aggregated Buckets (with 'le' label)"] --> HQ["histogram_quantile(0.99, ...)<br/>Rank: 5000 * 0.99 = 4,950th"]
    HQ --> Result["P99 Latency = 1.00s"]
```

---

## 2. Technical Comparison: PromQL Data Types & Functions

### PromQL Data Types Specification

| Data Type | Description | Syntax Example | When Used |
| :--- | :--- | :--- | :--- |
| **Instant Vector** | Single sample per time series at a specific point in time | `http_requests_total{status="500"}` | Current gauges, alert condition checks |
| **Range Vector** | Set of samples across a historical time window per series | `http_requests_total[5m]` | Input to rate, increase, and aggregation functions |
| **Scalar** | A single floating-point numerical value | `0.05` | Threshold comparisons (`> 0.05`), rate multiplications |
| **String** | Literal string value (rarely used outside CLI) | `"production"` | Static filter labels |

---

### Essential Range Vector Functions Taxonomy

| Function | Mathematics / Mechanics | Best Production Use Case |
| :--- | :--- | :--- |
| **`rate(v[5m])`** | Per-second average increase with counter reset extrapolation | **Default choice for all request rates, throughput, and error budgets** |
| **`irate(v[5m])`** | Instantaneous rate calculated between last two data points | High-resolution real-time dashboards to spot micro-bursts |
| **`increase(v[1h])`** | Total counter increase over the duration (\(\text{rate} \times 3600\)) | Billing reports, daily transaction volume count |
| **`predict_linear(v[4h], 86400)`** | Linear regression predicting value 24 hours into the future | Disk space exhaustion alerts (predicts disk fill before failure) |
| **`resets(v[1h])`** | Number of counter resets (restarts) in the window | Monitoring pod crash loops and unexpected restarts |

---

### Aggregation Operators & The Label Control Axis

When aggregating across series, `by` and `without` dictate dimensional survival:

```text
# KEEP SPECIFIED LABELS (Drop all others):
sum by (status, method) (rate(http_requests_total[5m]))
# Result: One series per (status, method) combination. Pod and instance labels are discarded.

# DISCARD SPECIFIED LABELS (Keep all others):
sum without (instance, pod) (rate(http_requests_total[5m]))
# Result: Pod and instance are dropped, preserving service, namespace, method, and status.
```

---

## 3. Production War Story: The Vanishing `by (le)` False Latency Alarm

### Incident Overview
An online streaming platform had an automated PagerDuty alert configured to notify SRE leadership if P99 streaming latency exceeded 800ms for 3 minutes. 

At 03:15 AM on a Sunday, the alert fired, paging 4 senior engineers and escalating to the VP of Infrastructure. The dashboard showed P99 latency at `+Inf` (infinity). However, external synthetic probes and client telemetry indicated all streams were starting in under 120ms with zero user buffering. Total incident duration: 90 minutes of sleep deprivation and executive escalation over a syntax error.

### The Failure Sequence

**Step 1: Dimensionless Aggregation Evaluates to `+Inf`**

```mermaid
sequenceDiagram
    autonumber
    participant Alert as Alerting Rule
    participant Prom as PromQL Engine

    Note over Alert: Buggy: histogram_quantile(0.99, sum(rate(...[5m])))<br/>Omitted 'by (le)' in sum()
    Alert->>Prom: Evaluate alerting query
    Prom->>Prom: sum() drops 'le', collapsing all buckets
    Prom-->>Alert: Returns +Inf (+Inf > 0.8s is TRUE)
```

**Step 2: False PagerDuty Escalation & Discovery**

```mermaid
sequenceDiagram
    autonumber
    participant Alert as Alerting Rule
    participant PD as PagerDuty
    actor SRE as On-Call Engineer

    Alert->>PD: Trigger CRITICAL: Streaming P99 at +Inf
    PD->>SRE: 03:15 AM page & VP escalation
    SRE->>SRE: Inspects query: zero 'le' labels remain
```

### Root Cause Analysis
1. **Aggregating Away the Bucket Dimension**: The engineer wrote `sum(rate(http_duration_bucket[5m]))`. The `sum()` operator dropped all labels, including the vital `le` boundary label.
2. **PromQL Failure Semantics**: `histogram_quantile()` expects an instant vector where each series contains an `le` label specifying the upper bucket boundary. When passed a vector lacking `le`, it cannot map values to distribution percentiles and returns `+Inf` or `NaN`.
3. **Missing Recording Rule Validation**: The query had not been pre-validated as a tested recording rule in staging.

### The Remediation & Permanent Fix
The query was corrected to preserve `le`:
```sql
# ✅ CORRECT PRODUCTION PATTERN:
histogram_quantile(0.99,
  sum by (le, service) (
    rate(http_duration_bucket[5m])
  )
) > 0.8
```
The team introduced CI linting for all `PrometheusRule` manifests using `pint` (Prometheus rule linter) to verify that any query containing `histogram_quantile` strictly retains `le`.

---

## 4. Multi-Language Programmatic PromQL Automation

Production platforms often query Prometheus programmatically to evaluate deployment quality gates, trigger automated rollbacks, or export compliance metrics.

### Go Implementation (Prometheus HTTP Client API)

```go
// cmd/promql-checker/main.go
package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/prometheus/client_golang/api"
	v1 "github.com/prometheus/client_golang/api/prometheus/v1"
	"github.com/prometheus/common/model"
)

func main() {
	client, err := api.NewClient(api.Config{
		Address: "http://prometheus-k8s.monitoring.svc:9090",
	})
	if err != nil {
		log.Fatalf("Error creating client: %v", err)
	}

	v1api := v1.NewAPI(client)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Query: Compute P99 latency across all services
	query := `histogram_quantile(0.99, sum by (le, service) (rate(http_request_duration_seconds_bucket[5m])))`

	result, warnings, err := v1api.Query(ctx, query, time.Now())
	if err != nil {
		log.Fatalf("PromQL query failed: %v", err)
	}
	if len(warnings) > 0 {
		log.Printf("Warnings: %v\n", warnings)
	}

	// Parse vector results
	vector, ok := result.(model.Vector)
	if !ok {
		log.Fatalf("Unexpected result format: %v", result)
	}

	for _, sample := range vector {
		service := sample.Metric["service"]
		p99Value := float64(sample.Value)
		fmt.Printf("Service: %s | P99 Latency: %.4f seconds\n", service, p99Value)

		// Quality gate evaluation
		if p99Value > 0.5 {
			log.Fatalf("SLA BREACH: Service %s P99 latency (%.4fs) exceeded 500ms target!", service, p99Value)
		}
	}
}
```

---

### Node.js / TypeScript Implementation (Axios PromQL Client)

```typescript
// src/metrics/promqlService.ts
import axios from 'axios';

interface PromQLMetricSample {
  metric: Record<string, string>;
  value: [number, string]; // [timestamp, string_value]
}

interface PromQLQueryResponse {
  status: string;
  data: {
    resultType: string;
    result: PromQLMetricSample[];
  };
}

export class PromQLQueryService {
  constructor(private readonly prometheusUrl: string) {}

  async get5xxErrorRatio(jobName: string): Promise<number> {
    const query = `sum(rate(http_requests_total{job="${jobName}", status=~"5.."}[5m])) / sum(rate(http_requests_total{job="${jobName}"}[5m]))`;
    const response = await axios.get<PromQLQueryResponse>(`${this.prometheusUrl}/api/v1/query`, {
      params: { query },
      timeout: 5000,
    });

    if (response.data.status !== 'success' || !response.data.data.result.length) {
      return 0.0; // Zero errors or no traffic
    }

    const rawVal = response.data.data.result[0].value[1];
    const ratio = parseFloat(rawVal);
    console.log(`Current 5xx Error Ratio for [${jobName}]: ${(ratio * 100).toFixed(2)}%`);
    return isNaN(ratio) ? 0.0 : ratio;
  }
}
```

---

### Python Implementation (Requests PromQL Client)

```python
# metrics/promql_evaluator.py
import requests
from typing import Dict, Any

class PromQLEvaluator:
    def __init__(self, base_url: str = "http://localhost:9090"):
        self.base_url = base_url.rstrip("/")

    def query_instant(self, query: str) -> Dict[str, float]:
        url = f"{self.base_url}/api/v1/query"
        res = requests.get(url, params={"query": query}, timeout=5)
        res.raise_for_status()
        data = res.json()

        if data.get("status") != "success":
            raise RuntimeError(f"Prometheus query error: {data}")

        results = {}
        for item in data.get("data", {}).get("result", []):
            label = item.get("metric", {}).get("service", "default")
            val = float(item.get("value", [0, 0])[1])
            results[label] = val
        return results

if __name__ == "__main__":
    evaluator = PromQLEvaluator()
    # Check current CPU usage by service
    query = 'sum by (service) (rate(container_cpu_usage_seconds_total[5m]))'
    print("Live CPU Usage:", evaluator.query_instant(query))
```

---

## 5. Practical Hands-On Verification Laboratory

In this laboratory, you will author a production `PrometheusRule` Custom Resource containing both pre-computed **Recording Rules** and automated **Alerting Rules**, apply it to your cluster, and verify evaluation.

### Step 1: Write Production `PrometheusRule` Manifest

Save as `02-rules.yaml`:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: order-api-observability-rules
  namespace: monitoring
  labels:
    role: alert-rules
    release: prometheus # Ensures Prometheus Operator loads this rule!
spec:
  groups:
    - name: order_api.rules
      rules:
        # 1. RECORDING RULE: Pre-computes per-second request rate by status
        - record: job:http_requests:rate5m
          expr: sum by (job, status) (rate(http_requests_total[5m]))

        # 2. RECORDING RULE: Pre-computes P99 latency preserving 'le'
        - record: job:http_request_duration_seconds:p99
          expr: histogram_quantile(0.99, sum by (le, job) (rate(http_request_duration_seconds_bucket[5m])))

        # 3. ALERTING RULE: High 5xx Error Ratio Alert
        - alert: HighHttpErrorRate
          expr: |
            sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
            /
            sum by (job) (rate(http_requests_total[5m])) > 0.05
          for: 3m
          labels:
            severity: critical
            team: backend-platform
          annotations:
            summary: "High HTTP 5xx error rate on {{ $labels.job }}"
            description: "5xx error ratio is {{ $value | humanizePercentage }} (exceeds 5% threshold for 3m)."

        # 4. ALERTING RULE: P99 Latency SLA Breach
        - alert: LatencySlaBreached
          expr: job:http_request_duration_seconds:p99 > 1.0
          for: 5m
          labels:
            severity: warning
          annotations:
            summary: "P99 latency breached SLA on {{ $labels.job }}"
            description: "P99 response time is {{ $value | humanizeDuration }} (exceeds 1s threshold)."
```

Apply to cluster:

```bash
kubectl apply -f 02-rules.yaml
```

---

### Step 2: Verify Rule Ingestion via Prometheus Rules API

Query the Prometheus Rule API to confirm the operator parsed and loaded the rules:

```bash
kubectl port-forward -n monitoring svc/prometheus-operated 9090:9090 &
curl -s http://localhost:9090/api/v1/rules | jq '.data.groups[] | select(.name=="order_api.rules") | {name: .name, rulesCount: (.rules | length)}'
```

*Expected Terminal Output:*
```json
{
  "name": "order_api.rules",
  "rulesCount": 4
}
```

---

### Step 3: Query the Pre-Computed Recording Rule

Query the newly created recording rule metric directly:

```bash
curl -s "http://localhost:9090/api/v1/query?query=job:http_requests:rate5m" | jq .data.result
```

Notice that Prometheus now serves the pre-computed series in **under 2 milliseconds**, completely eliminating the CPU overhead of evaluating raw rate calculations across thousands of individual containers!

---

## 6. Command Quick-Reference Cheat Sheet

| PromQL Expression | Objective / Calculation | Example Scenario |
| :--- | :--- | :--- |
| `rate(m[5m])` | Smooth per-second counter increase over 5 minutes | Measuring request throughput |
| `sum by (code) (...)` | Aggregate series while retaining the `code` label | Status code breakdown chart |
| `histogram_quantile(0.95, sum by (le) (...))` | Calculate 95th percentile latency | SLO / Latency SLA tracking |
| `topk(5, rate(m[5m]))` | Return top 5 highest series | Identifying noisy neighbor microservices |
| `predict_linear(disk_free[4h], 86400) < 0` | Forecast if disk will exhaust within 24 hours | Early warning disk capacity alert |
| `metric1 / on(instance) metric2` | Divide two metrics matching by `instance` label | Normalized error percentage ratio |

---

## 7. Operational Validation Checkpoints

### Scenario 1: `many-to-many matching not allowed` Error
**Context:** You attempt to calculate the error ratio by dividing error requests by total requests:
`rate(errors_total[5m]) / rate(requests_total[5m])`
Prometheus returns error:
`many-to-many matching not allowed: matching labels must be unique on one side`

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
Vector matching failure. In PromQL, dividing two vectors requires that both sides share identical label sets, or one side must be explicitly reduced via aggregation. If `errors_total` contains labels that `requests_total` does not, Prometheus cannot align the rows.

**Resolution Steps:**
Use the `on()` or `ignoring()` label matching modifier, or aggregate with `sum by`:
```sql
# Aggregate to common labels first:
sum by (service, endpoint) (rate(errors_total[5m]))
/
sum by (service, endpoint) (rate(requests_total[5m]))
```
</details>

---

### Scenario 2: `rate()` Returns Empty Results During Low-Traffic Lulls
**Context:** During overnight testing, a dashboard panel querying `rate(http_requests_total[30s])` displays `No Data` or jagged gaps.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
The range window (`[30s]`) is too small relative to the scrape interval (15s). To calculate a slope, `rate()` requires **at least two valid samples** within the window. If any sample is delayed or dropped, the window contains only 1 sample, and `rate()` mathematically returns empty.

**Resolution Steps:**
Follow the \(4\times\) Scrape Rule: If scrape interval is 15s, use at least `[1m]` or `[2m]` range window:
```sql
rate(http_requests_total[2m])
```
</details>

---

### Scenario 3: `absent()` Alert Never Clears After Resolution
**Context:** An alert monitoring for service presence `absent(up{job="billing-api"} == 1)` fires when the service dies. When the service recovers, the alert remains stuck in `FIRING` state.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
`absent()` returns `1` when the target series is completely missing from Prometheus, and returns an empty vector when the series exists. In some Alertmanager setups, transitioning to an empty vector leaves stale alert fingerprints.

**Resolution Steps:**
Instead of `absent()`, alert directly on the boolean target state:
```sql
up{job="billing-api"} == 0
```
This guarantees an active metric transitions deterministically from `0` (firing) to `1` (resolved).
</details>

---

## 8. Further Reading & Official Documentation

- [Prometheus Official Documentation: PromQL Basics](https://prometheus.io/docs/prometheus/latest/querying/basics/)
- [Prometheus Recording Rules & Naming Conventions](https://prometheus.io/docs/practices/rules/)
- [Robust Perception: Understanding histogram_quantile](https://www.robustperception.io/how-does-a-prometheus-histogram-work/)
- [Google SRE Book: Service Level Objectives & Error Budgets](https://sre.google/sre-book/service-level-objectives/)
- [Pint: The Prometheus Rule Linter](https://cloudflare.github.io/pint/)

---

> [!cheatsheet] PromQL in Depth — Master Cheat Sheet
> ### 1. Core Functions & Operators
> - `rate(counter[5m])` — Per-second average rate over 5m; handles counter resets; use for alerts & graphs
> - `irate(counter[5m])` — Instantaneous rate from last 2 samples only; use for short burst inspection
> - `increase(counter[1h])` — Total counter growth over 1h (extrapolated)
> - `histogram_quantile(0.99, sum by (le) (rate(lat_bucket[5m])))` — Cluster-wide P99 latency
>
> ### 2. Aggregation & Vector Matching
> - `sum by (service) (...)` — Aggregate while keeping only `service` label
> - `on (pod) group_left (node)` — Many-to-one join enriching pod metrics with node metadata
> - `rate(err[5m]) / rate(tot[5m])` — Normalized error ratio (never raw `err / tot`)
>
> ### 3. Query & Rule Hygiene Checklist
> - [ ] Wrap counters in `rate()` *before* `sum()`
> - [ ] Use a range window `>= 4 * scrape_interval` (e.g., `[1m]` or `[5m]` for 15s scrapes)
> - [ ] Pre-compute expensive `histogram_quantile` queries with Recording Rules (`level:metric:op`)

---

## Interview questions

> [!interview]
> **Why must `rate()` always be applied before `sum()`, rather than `sum()` before `rate()`?**  
> `rate()` automatically detects and compensates for individual Pod counter resets when a container restarts. If you `sum()` first, a single Pod resetting from 10,000 to 0 looks like a sudden drop in the total sum, producing bogus negative-rate artifacts.

> [!interview]
> **Why does `histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[5m])))` return `NaN`?**  
> `sum(...)` without `by (le)` strips every label including the `le` bucket boundary label. `histogram_quantile()` requires the `le` label to interpolate across cumulative buckets; the fix is `sum by (le) (...)`.

> [!interview]
> **When should you use a Prometheus Recording Rule?**  
> When a PromQL expression—such as a multi-service `histogram_quantile()` or high-cardinality error-ratio query—is evaluated frequently on shared Grafana dashboards or alerting rules and needs to be pre-computed on a regular scrape interval.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question PromQL in Depth Quiz](/practice/quiz/learn-obs-02-promql-in-depth/).

<details>
<summary><strong>1. With a 15-second scrape interval, why is `rate(http_requests_total[15s])` unreliable?</strong></summary>

A 15s window often contains only 1 sample (or 0 if a scrape is slightly delayed), causing `rate()` to return empty results. Use at least 4x the scrape interval (`[1m]` or `[5m]`).
</details>

<details>
<summary><strong>2. What is the key difference between `rate()` and `irate()`?</strong></summary>

`rate()` computes the average per-second rate across all samples in the range window, whereas `irate()` computes the rate using only the last two data points.
</details>

<details>
<summary><strong>3. Which label MUST be preserved when aggregating histogram buckets before `histogram_quantile()`?</strong></summary>

The `le` (less than or equal to) bucket boundary label, e.g., `sum by (le, job) (...)`.
</details>

<details>
<summary><strong>4. What does `group_left` do in a PromQL binary operation?</strong></summary>

It performs a many-to-one vector join, allowing the left-hand side to have multiple matching series per right-hand series and optionally copying extra labels from the right-hand side.
</details>

<details>
<summary><strong>5. Why is `absent(up{job="api"} == 1)` risky for Alertmanager?</strong></summary>

When the series reappears, `absent()` returns an empty vector rather than `0`, which can delay or complicate alert resolution compared to `up{job="api"} == 0`.
</details>

<details>
<summary><strong>6. What is the standard naming convention for Prometheus Recording Rules?</strong></summary>

`level:metric:operations` (for example, `job:http_requests_total:rate5m`).
</details>

---

## Summary

- **Rates over raw counts:** Always wrap counters in `rate()` (using a `>= 4x` scrape window) before summing across pods.
- **`rate()` vs. `irate()`:** Use `rate()` for alerts and SLOs; reserve `irate()` for zooming into short-lived spikes.
- **Histograms:** Keep `le` via `sum by (le)` before passing to `histogram_quantile()`.
- **Scale queries:** Pre-aggregate heavy dashboard and SLO expressions with Recording Rules.
- **Next:** Move to [03 - Grafana Dashboards](../03-grafana-dashboards/README.md) to visualize PromQL queries with RED/USE layouts and GitOps provisioning.

---

## Next

Continue to [03 - Grafana Dashboards](../03-grafana-dashboards/README.md) to visualize PromQL queries, configure dynamic template variables, and design production operational dashboards.
