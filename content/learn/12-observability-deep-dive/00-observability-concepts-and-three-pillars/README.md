# 00 - Observability Concepts & The Three Pillars

<!-- hero: hld -->
**Track 12: Observability Deep Dive · Lesson 1 of 9** · Prerequisites: [01 - Kubernetes Architecture & Concepts](../../03-kubernetes/01-kubernetes-architecture-and-concepts/README.md), [10 - Observability: Logging & Metrics](../../03-kubernetes/10-observability-logging-and-metrics/README.md)

> [!sixty]
> 1. **Metrics detect, Traces isolate, Logs explain.** Use aggregated metrics for alerting and SLOs, distributed traces to pinpoint which service or span slowed down, and structured logs for exact error payloads.
> 2. **Cardinality determines where data belongs.** Keep Prometheus metric labels strictly low-cardinality (`method`, `status`, `region`); high-cardinality fields (`user_id`, `order_id`, `trace_id`) belong in traces and log bodies.
> 3. **Loki indexes metadata labels, not raw log text.** Promoting unbounded fields into Loki stream labels fragments chunks and crashes queries; filter with line matchers (`|=`) before parsing JSON.
> 4. **W3C `traceparent` stitches the three pillars together.** Propagating a 128-bit `trace_id` across HTTP/gRPC boundaries lets exemplars jump from a Prometheus spike straight into Tempo and Loki.
> 5. **Sample traces intentionally.** `AlwaysOnSampler` at 100% in production melts storage and drops `/healthz` noise; use tail-based or ratio sampling and drop health-check spans at the Collector.

> [!TIP]
> **The Golden Rule of Observability**: **Metrics detect, Traces isolate, Logs explain.** Never use metrics for high-cardinality individual entity tracking (such as `user_id` or `order_id`), as this triggers catastrophic time-series database (TSDB) cardinality explosions. Keep metric labels bounded and low-cardinality, inject high-cardinality attributes into structured **Logs** and distributed **Traces**, and link all three via W3C `trace_id` correlation.

## Roadmap

When a checkout API starts returning 5xx errors at 2 AM, staring at isolated CPU graphs or grepping gigabytes of raw pod logs wastes precious minutes of your error budget.

After this lecture you will be able to:
- Distinguish the data models, indexing strategies, and cardinality limits of metrics, logs, and traces.
- Route high-cardinality attributes (`user_id`, `trace_id`) to traces and log bodies without blowing up TSDB memory.
- Trace a production incident from a Prometheus SLO alert through a Tempo span waterfall to a Loki error log.
- Choose head-based vs. tail-based trace sampling strategies that preserve errors without bankrupting storage.

> [!key]
> Observability is not three separate tools—it is one correlated workflow where low-cardinality metrics trigger alerts, exemplars jump to distributed traces, and `trace_id` filters unlock exact root-cause logs.

<!-- play: learn-obs-budget-lab -->

---

## 1. Visual Mental Models: The Unified Telemetry Triad

In modern microservice architectures, diagnosing outages requires pivoting seamlessly across three fundamental telemetry pillars:

**Step 1: Detect the SLO Breach (Metrics)**

```mermaid
sequenceDiagram
    autonumber
    actor SRE as On-Call SRE
    participant Prom as 1. Metrics (Prometheus)

    Note over Prom: ALERT: Checkout API 5xx = 4.2%, P99 = 2.4s
    SRE->>Prom: Inspect SLO breach on Grafana
    Prom-->>SRE: Return Exemplar trace_id=4bf92f3577b34da6
```

**Step 2: Isolate the Bottleneck (Traces)**

```mermaid
sequenceDiagram
    autonumber
    actor SRE as On-Call SRE
    participant Tempo as 2. Traces (Tempo / Jaeger)

    SRE->>Tempo: Query trace_id=4bf92f3577b34da6
    Note over Tempo: Waterfall shows 2.2s in payment-db<br/>SELECT * FROM wallets FOR UPDATE
    Tempo-->>SRE: Bottleneck isolated to payment-db
```

**Step 3: Explain & Resolve (Logs)**

```mermaid
sequenceDiagram
    autonumber
    actor SRE as On-Call SRE
    participant Loki as 3. Logs (Loki)
    participant Code as Code Fix

    SRE->>Loki: Filter logs by trace_id="4bf92f3577b34da6"
    Loki-->>SRE: FATAL: deadlock on wallet_locks_pkey
    SRE->>Code: Fix lock ordering in transaction handler
```

---

### The Dimensionality & Cardinality Spectrum

**Part 1: Low-Cardinality Pillar (Metrics) & Exemplar Link**

```mermaid
flowchart TD
    subgraph LowCard ["Low Cardinality (<1,000 values)"]
        Metrics["METRICS (Prometheus)<br/>Counters, gauges, histograms<br/>Labels: method, status, region"]
    end
    Traces["TRACES (Tempo)<br/>Sampled request DAGs"]
    Metrics -.->|Links via Exemplars| Traces
```

**Part 2: High-Cardinality Pillars (Logs & Traces)**

```mermaid
flowchart LR
    subgraph HighCard ["High / Unbounded Cardinality"]
        Logs["LOGS (Grafana Loki)<br/>• Discrete event text<br/>• Indexes labels only<br/>• Stack traces, SQL errors"]
        Traces2["TRACES (OTel / Tempo)<br/>• Distributed request graphs<br/>• 1-10% sampled<br/>• trace_id, user_id, span_id"]
    end
    Traces2 <-->|Correlated by trace_id| Logs
```

> [!model]
> Think of observability as a **hospital triage pipeline**: **Metrics** are the ICU vital-sign monitor beeping on a threshold breach, **Traces** are the MRI scan showing which organ is blocked, and **Logs** are the pathology report explaining the exact cellular failure.

> [!pitfall]
> **Adding `user_id` or `request_id` as a Prometheus metric label or Loki stream label.** Every unique label combination creates a brand-new time series in Prometheus or a separate chunk stream in Loki, causing OOM crashes and query timeouts. Keep labels bounded and push IDs into log bodies and trace span attributes.

---

## 2. Technical Comparison: The Three Telemetry Pillars

### Telemetry Specification Matrix

| Metric / Dimension | Metrics (Prometheus) | Logs (Grafana Loki) | Traces (Tempo / OTel) |
| :--- | :--- | :--- | :--- |
| **Primary Question Answered** | *"Is the system degraded, and at what scale?"* | *"What exact error message occurred and why?"* | *"Where across services did this request spend time?"* |
| **Data Model** | Numeric time-series float values + label maps | Timestamped text records + stream labels | Directed Acyclic Graphs (DAGs) of timed Spans |
| **Indexing Strategy** | Inverted index across all label keys & values | Indexes stream metadata labels only (raw text unindexed) | Indexed by 128-bit `trace_id` hash |
| **Cardinality Tolerance**| **Strictly Low (<10,000 active series per metric)**| High (Handles unbounded attributes in log bodies) | **Infinite (Handles user IDs, session tokens)** |
| **Retention Strategy** | Aggregated & downsampled (Weeks / Months) | TTL purge (7–30 days) | Heavily sampled (1%–5% retained for 3–7 days) |
| **Query Language** | PromQL | LogQL | TraceQL |

---

### The Mathematical Cardinality Explosion Formula

Prometheus creates a distinct time-series entry for every unique permutation of label values:

$$\text{Total Active Series} = \prod_{i=1}^{n} \left| \text{Distinct Values of Label } i \right|$$

*Example of a Fatal Cardinality Trap:*
```
Metric: http_requests_total
  - method:     [GET, POST, PUT, DELETE]         (4 values)
  - status:     [200, 400, 404, 500]             (4 values)
  - endpoint:   [/checkout, /login, /orders]     (3 values)
  - user_id:    [Unbounded active user IDs]      (500,000 values)

Total Series = 4 × 4 × 3 × 500,000 = 24,000,000 Time Series!
```
At ~2 KB of RAM per active series in the TSDB memory buffer, **24 million series requires ~48 GB of RAM**, causing an instant, unrecoverable Out-Of-Memory (OOM) crash.

---

## 3. Production War Story: The UUID Cardinality Explosion Crash

### Incident Overview
A digital banking fintech service deployed a new release of their core `wallet-transfer` microservice. An engineer added the `account_uuid` as a Prometheus label to `http_requests_total` to "track individual account request volumes on Grafana."

Within 90 minutes of the release during morning peak transaction volume, the Prometheus server consumed all 64 GB of allocated node memory and crashed in `OOMKilled`. The cluster monitoring system went completely blind. Simultaneously, an unrelated database connection pool leak occurred, but because alerts and dashboards were dead, the incident escalated undetected for 3 hours, blocking $12M in wire transfers.

### The Catastrophic Failure Sequence

**Phase 1: Unbounded Label Ingestion & OOM Crash**

```mermaid
sequenceDiagram
    autonumber
    actor Users as 1.8M Users
    participant App as Wallet Service
    participant Prom as Prometheus (64GB)

    App->>App: Add {account_uuid="a84f-..."}
    Users->>App: 1.8M unique UUIDs hit /metrics
    App-->>Prom: Expose 1.8M new time-series
    Note over Prom: TSDB index explodes: 8GB -> 64GB
    Prom->>Prom: Linux OOMKiller fires SIGKILL!
```

**Phase 2: Monitoring Blackout & Incident Blindness**

```mermaid
sequenceDiagram
    autonumber
    participant App as Wallet Microservice
    participant Prom as Prometheus / Alertmanager
    actor SRE as On-Call SRE

    Prom-->>SRE: Connection dropped: Alertmanager dark
    Note over App: Unrelated DB connection leak hits DB<br/>Transactions fail with 500 errors
    App-->>SRE: 100% wire transfers blocked (no alerts)
    SRE->>Prom: Check Grafana: blank dashboards, total blackout
```

### Root Cause Analysis
1. **Unbounded Label Cardinality**: Labeling metrics with high-cardinality identifiers (`account_uuid`, `user_id`, `email`, raw URI paths containing query parameters) multiplies the time series count exponentially.
2. **TSDB Inverted Index Exhaustion**: Prometheus stores label indices in memory. When the number of series crossed 15 million, memory allocation outpaced garbage collection.
3. **WAL Replay Death Loop**: When Prometheus restarted, it attempted to replay the in-memory Write-Ahead Log (WAL) containing the 15 million series, immediately running out of memory and crashing again in an infinite loop.

### The Remediation & Permanent Architectural Invariants
1. **Remove High-Cardinality Labels**: Replace `account_uuid` with a bounded label (`account_type="retail|business"`).
2. **Enforce Ingestion Relabeling Drop Rules**: Configure Prometheus scrape jobs with `metric_relabel_configs` to automatically drop dangerous labels at ingest:
   ```yaml
   metric_relabel_configs:
     - regex: '(account_uuid|user_id|session_token)'
       action: labeldrop
   ```
3. **Move Identifiers to Tracing Attributes**: Move `account_uuid` to OpenTelemetry Span attributes or structured JSON logs, where unbounded data is indexed efficiently.

---

## 4. Multi-Language Correlated Telemetry Implementations

Below are complete implementations in **Go**, **Node.js/TypeScript**, and **Python**. Each microservice emits low-cardinality Prometheus metrics, structured JSON logs, and OpenTelemetry spans linked by the W3C `traceparent` context.

### Go Implementation (OpenTelemetry + Zap + Prometheus)

```go
// internal/observability/telemetry.go
package observability

import (
	"context"
	"net/http"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/trace"
	"go.uber.org/zap"
)

var (
	tracer = otel.Tracer("order-service")

	// Strictly low-cardinality metric labels: method, status, endpoint
	HttpRequestsTotal = prometheus.NewCounterVec(
		prometheus.CounterOpts{
			Name: "http_requests_total",
			Help: "Total HTTP requests processed",
		},
		[]string{"method", "status", "endpoint"},
	)
)

func init() {
	prometheus.MustRegister(HttpRequestsTotal)
}

// CorrelatedHttpMiddleware injects trace context into structured logs and records metrics
func CorrelatedHttpMiddleware(logger *zap.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx, span := tracer.Start(r.Context(), r.Method+" "+r.URL.Path)
		defer span.End()

		traceID := span.SpanContext().TraceID().String()
		spanID := span.SpanContext().SpanID().String()

		// Inject trace context into structured logger
		reqLogger := logger.With(
			zap.String("trace_id", traceID),
			zap.String("span_id", spanID),
			zap.String("method", r.Method),
			zap.String("path", r.URL.Path),
		)

		start := time.Now()
		next.ServeHTTP(w, r.WithContext(ctx))

		duration := time.Since(start)
		status := "200" // Extracted from custom response writer in production

		// Increment low-cardinality metric
		HttpRequestsTotal.WithLabelValues(r.Method, status, r.URL.Path).Inc()

		reqLogger.Info("Request completed successfully",
			zap.Duration("duration_ms", duration),
			zap.String("status", status),
		)
	})
}
```

---

### Node.js / TypeScript Implementation (Pino + OpenTelemetry)

```typescript
// src/observability/telemetry.ts
import { Request, Response, NextFunction } from 'express';
import { trace, context } from '@opentelemetry/api';
import client from 'prom-client';
import pino from 'pino';

export const logger = pino({
  level: 'info',
  formatters: {
    level: (label) => ({ level: label }),
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

// Low-cardinality metric definition
export const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests processed',
  labelNames: ['method', 'status', 'route'],
});

export function correlatedTelemetryMiddleware(req: Request, res: Response, next: NextFunction): void {
  const currentSpan = trace.getSpan(context.active());
  const traceId = currentSpan?.spanContext().traceId || 'no-trace';
  const spanId = currentSpan?.spanContext().spanId || 'no-span';

  // Attach contextual child logger
  const requestLogger = logger.child({
    trace_id: traceId,
    span_id: spanId,
    method: req.method,
    route: req.route?.path || req.path,
  });

  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const statusCode = res.statusCode.toString();

    // 1. Metric: Low-cardinality count
    httpRequestsTotal.inc({
      method: req.method,
      status: statusCode,
      route: req.route?.path || req.path,
    });

    // 2. Log: Structured JSON carrying trace context
    requestLogger.info({
      duration_ms: duration,
      status_code: res.statusCode,
      message: 'HTTP transaction finished',
    });
  });

  next();
}
```

---

### Python Implementation (FastAPI + OpenTelemetry + Structlog)

```python
# observability/telemetry.py
import time
import structlog
from fastapi import FastAPI, Request
from starlette.middleware.base import BaseHTTPMiddleware
from opentelemetry import trace
from prometheus_client import Counter

tracer = trace.get_tracer("order-service")

HTTP_REQUESTS_TOTAL = Counter(
    "http_requests_total",
    "Total HTTP requests processed",
    ["method", "status", "endpoint"]
)

logger = structlog.get_logger()

class CorrelatedObservabilityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        with tracer.start_as_current_span(f"{request.method} {request.url.path}") as span:
            ctx = span.get_span_context()
            trace_id = format(ctx.trace_id, "032x") if ctx.trace_id else "none"
            span_id = format(ctx.span_id, "016x") if ctx.span_id else "none"

            structlog.contextvars.bind_contextvars(
                trace_id=trace_id,
                span_id=span_id,
                method=request.method,
                endpoint=request.url.path
            )

            start_time = time.time()
            response = await call_next(request)
            duration = (time.time() - start_time) * 1000

            HTTP_REQUESTS_TOTAL.labels(
                method=request.method,
                status=str(response.status_code),
                endpoint=request.url.path
            ).inc()

            logger.info("Processed request", status=response.status_code, duration_ms=duration)
            return response
```

---

## 5. Practical Hands-On Verification Laboratory

In this laboratory, you will inspect baseline cluster telemetry, calculate cardinality mathematically, verify W3C trace header propagation, and observe log-trace correlation.

### Step 1: Inspect Live Resource Telemetry via `kubectl top`

Verify that the metrics pipeline is operational on your Kubernetes cluster:

```bash
kubectl top nodes
kubectl top pods -A --sort-by=memory
```

*Expected Terminal Output:*
```text
NAME                     CPU(cores)   CPU%   MEMORY(bytes)   MEMORY%
kind-control-plane       145m         3%     780Mi           9%

NAMESPACE     NAME                               CPU(cores)   MEMORY(bytes)
monitoring    prometheus-k8s-0                   35m          280Mi
kube-system   coredns-76f75df574-8b2xm           3m           22Mi
```

---

### Step 2: Simulate Trace Context Propagation via `traceparent`

Run a test curl simulating an upstream API Gateway passing standard W3C distributed tracing headers:

```bash
# W3C Traceparent format: version - trace_id (32 hex) - parent_span_id (16 hex) - flags (01 = sampled)
TRACE_ID="4bf92f3577b34da6a3ce929d0e0e4736"
SPAN_ID="00f067aa0ba902b7"
TRACEPARENT="00-${TRACE_ID}-${SPAN_ID}-01"

curl -v -H "traceparent: ${TRACEPARENT}" http://localhost:8080/api/orders
```

*Expected Server Log Output (Structured JSON):*
```json
{
  "timestamp": "2026-11-10T08:45:10.124Z",
  "level": "info",
  "service": "order-service",
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
  "span_id": "00f067aa0ba902b7",
  "method": "GET",
  "path": "/api/orders",
  "duration_ms": 14.2,
  "status": 200,
  "message": "Transaction verified"
}
```

The log entry is now cryptographically bound to the distributed trace!

---

## 6. Command Quick-Reference Cheat Sheet

| Command / Flag | Action / Objective | Example Scenario |
| :--- | :--- | :--- |
| `curl http://localhost:8080/metrics` | Inspect raw Prometheus exposition text | Verify metric names, types, and label sets |
| `logcli query '{app="order-api"} \|= "trace_id"'` | Query Grafana Loki logs by trace ID | Pivot from trace to root-cause log lines |
| `kubectl top pods -A` | Instant cluster CPU/memory usage snapshot | Detect resource starvation during incidents |
| `prometheus_tsdb_head_series` | PromQL query to monitor active TSDB cardinality | Prevent cardinality explosion crashes |
| `traceparent: 00-<trace>-<span>-01` | W3C standardized distributed tracing header | Propagate context across HTTP boundaries |

---

## 7. Operational Validation Checkpoints

### Scenario 1: Prometheus Memory Blowup During Campaign Launch
**Context:** During a Black Friday promotion, Prometheus memory climbs from 4GB to 32GB in 40 minutes, triggering node memory alerts. Inspecting Prometheus logs shows `tsdb: compacted blocks failed: oom-killed`.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
A microservice began exporting a dynamic promotional code label (`promo_code="WINTER2026_XYZ"`) on `http_requests_total`. Because millions of unique promo codes exist, active time series jumped by 800%.

**Diagnostic Commands:**
```sql
# Identify top 10 highest-cardinality metric names in PromQL:
topk(10, count by (__name__) ({__name__=~".+"}))
```

**Resolution Steps:**
1. In the Prometheus scrape configuration, add `metric_relabel_configs` to drop the dangerous label immediately:
   ```yaml
   metric_relabel_configs:
     - action: labeldrop
       regex: 'promo_code'
   ```
2. Restart Prometheus and alert the engineering team to move `promo_code` into structured JSON logs.
</details>

---

### Scenario 2: Tracing Ingestion Storage Exhaustion (100% Sampling)
**Context:** Your distributed tracing cluster (Tempo or Jaeger) consumes 2TB of disk storage per day, threatening to fill the storage backend.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
Applications are configured with `AlwaysOnSampler` (100% head-based sampling), recording every single routine `GET /healthz` and background ping across millions of requests.

**Resolution Steps:**
1. Switch OpenTelemetry SDK to **Tail-Based Sampling** or probabilistic head-based sampling (e.g. `TraceIdRatioBased: 0.05` for 5% sampling).
2. Configure OpenTelemetry Collector filters to drop all traces targeting `/healthz`, `/metrics`, or `/ready` endpoints.
</details>

---

### Scenario 3: Loki Logs Unsearchable Due to "Label Misuse"
**Context:** An engineering team configures Fluent Bit to extract `user_id` and `request_id` as Grafana Loki stream labels. Loki query latency surges to 45 seconds, and queries crash with `max chunks per query exceeded`.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
Loki is designed around the philosophy: *"Index only metadata, not the data."* Creating high-cardinality stream labels (like `user_id` or `trace_id`) creates millions of separate microscopic streams, destroying Loki's chunk compression efficiency.

**Resolution Steps:**
1. Keep Loki stream labels strictly low-cardinality: `app`, `environment`, `namespace`, `container`.
2. Leave `user_id`, `trace_id`, and `error_message` inside the log message body. Use LogQL line filters (`|= "trace_id=..."`) or JSON parsers (`| json | trace_id = "..."`) during queries.
</details>

---

## 8. Further Reading & Official Documentation

- [Google SRE Book: Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/)
- [The Three Pillars of Observability (Charity Majors, Liz Fong-Jones)](https://www.oreilly.com/library/view/observability-engineering/9781492076438/)
- [Prometheus Documentation: Metric and Label Naming Best Practices](https://prometheus.io/docs/practices/naming/)
- [OpenTelemetry Official Architecture Specification](https://opentelemetry.io/docs/concepts/what-is-opentelemetry/)
- [Grafana Loki: Label Best Practices and Anti-Patterns](https://grafana.com/docs/loki/latest/best-practices/)

---

> [!cheatsheet] Observability Concepts & Three Pillars — Master Cheat Sheet
> ### 1. Pillar Selection & Cardinality Rules
> - **Metrics (Prometheus)** — Numeric aggregations, low-cardinality labels (`<10,000` series/metric), SLO burn-rate alerts
> - **Traces (Tempo / OTel)** — Request DAGs with spans, infinite cardinality (`trace_id`, `user_id`), sampled (1%–10% or tail-based)
> - **Logs (Loki)** — Discrete JSON events, low-cardinality stream labels (`app`, `env`, `namespace`), high-cardinality fields in body
>
> ### 2. Correlation & Sampling
> - `traceparent` — W3C Trace Context HTTP header (`00-<trace_id>-<span_id>-<flags>`)
> - **Exemplars** — Sample `trace_id` references attached to Prometheus histogram buckets
> - **Tail-Based Sampling** — Buffers spans at the Collector to keep 100% of error/slow traces and drop healthy noise
>
> ### 3. Production Hygiene Checklist
> - [ ] Keep Prometheus and Loki labels strictly bounded (never `user_id`, `order_id`, or `ip`)
> - [ ] Inject `trace_id` and `span_id` into every structured JSON log line
> - [ ] Drop `/healthz`, `/ready`, and `/metrics` spans in the OpenTelemetry Collector

---

## Interview questions

> [!interview]
> **What is the difference between monitoring and observability, and how do the three pillars work together?**  
> Monitoring tracks known failure modes using pre-defined thresholds and dashboards, whereas observability lets you ask arbitrary questions about unknown failures in production. In practice, **metrics** detect an SLO breach cheaply, **traces** isolate which microservice or database span caused the latency/error, and **logs** explain the exact exception or SQL error at that span.

> [!interview]
> **Why does putting `user_id` into a Prometheus label cause an outage, and where should `user_id` go instead?**  
> Prometheus builds an inverted index in memory for every unique label-value combination (active time series). Millions of `user_id` values multiply series count exponentially, exhausting TSDB RAM and slowing PromQL queries to a halt. `user_id` belongs as an attribute on OpenTelemetry trace spans and inside structured JSON log payloads.

> [!interview]
> **When would you choose tail-based sampling over head-based sampling for distributed traces?**  
> Head-based sampling decides at the edge before the request finishes, so a 5% ratio drops 95% of rare 500 errors and slow outliers. Tail-based sampling buffers completed traces in the OpenTelemetry Collector and retains 100% of error or high-latency traces while sampling healthy 200 OK traffic down to 1%–5%.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Observability Concepts & Three Pillars Quiz](/practice/quiz/learn-obs-00-concepts-three-pillars/).

<details>
<summary><strong>1. Which telemetry pillar is best suited for firing a low-latency SLO burn-rate alert?</strong></summary>

**Metrics** (e.g., Prometheus), because numeric time series are pre-aggregated, cheap to evaluate continuously, and retain long-term trends.
</details>

<details>
<summary><strong>2. Why does Grafana Loki avoid full-text indexing of log lines?</strong></summary>

Indexing only low-cardinality stream metadata labels (`app`, `namespace`, `env`) keeps the index tiny and stores compressed log chunks cheaply in object storage.
</details>

<details>
<summary><strong>3. What connects a Prometheus latency spike directly to a distributed trace in Grafana?</strong></summary>

**Exemplars**, which attach a sampled `trace_id` to histogram metric observations so engineers can jump from a graph point to the exact trace waterfall.
</details>

<details>
<summary><strong>4. What breaks if you configure `AlwaysOnSampler` on high-QPS microservices in production?</strong></summary>

Every routine `/healthz` and 200 OK request emits full spans, overwhelming network bandwidth, Collector memory, and trace storage budgets.
</details>

<details>
<summary><strong>5. How does W3C Trace Context propagate `trace_id` across service boundaries?</strong></summary>

Via the standardized HTTP header `traceparent` (carrying version, 128-bit `trace_id`, parent `span_id`, and trace flags).
</details>

<details>
<summary><strong>6. In Loki, why should you write `{app="checkout"} |= "deadlock" | json` instead of `{app="checkout"} | json | msg="deadlock"`?</strong></summary>

Putting the raw substring filter (`|=`) before `| json` discards non-matching lines with fast byte scanning before invoking the JSON parser.
</details>

---

## Summary

- **Unified triage workflow:** Metrics detect anomalies, traces isolate the slow/failing hop, and logs explain the root cause.
- **Cardinality discipline:** Keep Prometheus and Loki labels low-cardinality; store unbounded IDs in trace attributes and JSON log bodies.
- **W3C correlation:** Propagate `traceparent` across services and inject `trace_id` into structured logs and metric exemplars.
- **Smart trace sampling:** Drop health checks and prefer tail-based or ratio sampling over `AlwaysOnSampler` in production.
- **Next:** Move to [01 - Prometheus Fundamentals](../01-prometheus-fundamentals/README.md) to configure pull-based scraping and `ServiceMonitor` discovery.

---

## Next

Continue to [01 - Prometheus Fundamentals](../01-prometheus-fundamentals/README.md) to deploy the Prometheus Operator, configure automated scraping targets, and query cluster telemetry using PromQL.
