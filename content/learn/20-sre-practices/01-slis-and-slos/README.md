# Service Level Indicators (SLIs) and Objectives (SLOs)

<!-- hero: hld -->
**Track 20: SRE Practices · Lesson 2 of 9** · Prerequisites: [00-sre-concepts-and-the-reliability-mindset](../00-sre-concepts-and-the-reliability-mindset/README.md), [12-observability-deep-dive](../../12-observability-deep-dive/README.md)

> [!sixty]
> 1. **Measure user outcomes, not server internals.** An SLI is a strictly bounded `Good Events / Total Valid Events` ratio measured at the API Gateway or edge—never CPU % or `/healthz` pings.
> 2. **Keep `SLO > SLA` with a 2x–5x buffer.** Your internal SLO must be stricter than your contractual SLA so engineering can detect and fix degradation before financial penalties trigger.
> 3. **Never average latency or percentiles.** Arithmetic means hide 10-second tail hangs, and p99s cannot be averaged across pods; use additive histogram `le` buckets instead.
> 4. **Fan-out amplifies tail latency.** Calling 20 parallel shards each hitting 99% latency causes `1 - 0.99^20 = 18.2%` of user requests to be slow.
> 5. **Filter noise out of valid events.** Exclude client `4xx` errors and `/healthz` probes from the denominator so bot scans don't mask real `5xx` outages.

> [!TIP]
> **The Golden Rule of SLI & SLO Design:**
> **Measure what users experience, not what servers consume.** An API with 95% CPU utilization that returns accurate responses in 40ms is a healthy service; an API with 5% CPU utilization whose database queries time out is broken. Define SLIs exclusively around user-visible outcomes (Availability and Latency) using the canonical ratio: $\frac{\text{Good Events}}{\text{Total Valid Events}} \times 100$.

## Roadmap

"Green dashboard, broken product" happens when teams monitor CPU and `/healthz` while customers hit 502s at the ingress. Defining crisp SLIs and SLOs turns telemetry into an exact, user-facing reliability contract.

After this lecture you will be able to:
- Separate SLIs (telemetry ratios), SLOs (internal targets), and SLAs (legal contracts) with an appropriate safety buffer.
- Choose edge measurement points and filter valid events (excluding client `4xx` and health probes) to avoid blind spots.
- Model tail latency amplification in parallel fan-out queries and aggregate Prometheus histogram `le` buckets correctly.
- Write cardinality-safe PromQL SLI queries for availability, latency, and asynchronous data freshness.

> [!key]
> Express every SLI as a bounded `Good / Valid` ratio using additive histogram buckets and bounded route labels at the user-facing edge, and set your internal SLO strictly tighter than your legal SLA.

<!-- play: learn-obs-budget-lab -->

---

## 1. What SLIs and SLOs Are, and What They Aren't

A common organizational failure is conflating internal infrastructure metrics with customer-facing reliability commitments. SRE strictly partitions reliability into three distinct tiers: **SLI** (telemetry), **SLO** (internal target), and **SLA** (external legal contract).

SLIs are **not** server-centric resource gauges like CPU %, disk usage, or JVM heap size. Those are *diagnostic causes* used during debugging, never *reliability symptoms* experienced by users.

| Term | Precise Meaning | Concrete Example |
| :--- | :--- | :--- |
| **SLI (Indicator)** | A strictly bounded ($0\% - 100\%$) ratio measuring a specific aspect of user-perceived service quality. | Proportion of valid `POST /checkout` requests returning HTTP `2xx`/`3xx` in $\le 350\text{ms}$. |
| **SLO (Objective)** | An internal target value (or range) for an SLI over a rolling compliance window, agreed upon by Product and Engineering. | `99.90%` availability and `99.0%` of requests $< 350\text{ms}$ over a rolling 30-day window. |
| **SLA (Agreement)** | A legally binding contract with customers defining financial credits or penalties if reliability drops below a threshold. | `99.50%` monthly uptime; 10% service credit if breached. |
| **Golden Signals** | The four foundational telemetry dimensions in Google SRE: **Latency, Traffic, Errors, Saturation**. | Measuring p99 latency, RPS, 5xx error ratio, and DB connection pool saturation. |
| **Valid Events** | Total events excluding noise that the server is not responsible for (e.g., `4xx` client auth errors, health probes). | Excluding HTTP `400`/`401`/`404` and `/healthz` from the denominator of an availability SLI. |

### Why It Matters

1. **The Safety Margin ($\text{SLO} > \text{SLA}$):** Your internal SLO must always be stricter than your contractual SLA (e.g., `99.90%` SLO vs. `99.50%` SLA). This buffer gives engineering time to detect, page, and remediate degradation *before* financial penalties trigger.
2. **Eliminates "Green Dashboard, Broken Product" Syndrome:** Measuring at the load balancer or API Gateway edge captures DNS, TLS, routing, and application errors together—whereas internal `/healthz` pings miss real user failures.
3. **Standardizes Cross-Team Communication:** Every microservice exposes the same universal currency (`Good / Valid`), allowing upstream teams to reason about downstream reliability without knowing internal implementation details.

---

## 2. Anatomy: The SLI -> SLO -> SLA Hierarchy & Four Golden Signals

```mermaid
flowchart TD
    SLI["1. SLI: Service Level Indicator\n(Good Events / Total Valid Events)"]
    SLO["2. SLO: Service Level Objective\n(Internal Target e.g. 99.9% over 30d)"]
    SLA["3. SLA: Service Level Agreement\n(Legal Contract e.g. 99.5% + Refunds)"]

    SLI -->|Evaluated against| SLO
    SLO -->|Safety buffer for| SLA
```

### The Four Golden Signals & Good vs. Bad SLIs

| Signal / Dimension | Bad SLI (Server-Centric Anti-Pattern) | Good SLI (User-Centric Best Practice) |
| :--- | :--- | :--- |
| **Availability (Errors)** | Server CPU load $< 80\%$ or `/healthz` returns 200. | Proportion of valid HTTP requests returning non-`5xx` status codes over total valid requests. |
| **Latency** | Arithmetic mean (average) API response time $< 200\text{ms}$. | Proportion of valid requests served in $\le 350\text{ms}$ (tail distribution via histogram buckets). |
| **Traffic / Saturation** | Raw pod count or memory RSS in GB. | Queue wait time $\le 5\text{s}$ or connection pool saturation $< 85\%$ before rejecting requests. |
| **Data Freshness** | Kafka consumer lag count in raw bytes. | Proportion of processed events whose completion timestamp is within $5\text{s}$ of enqueue timestamp. |
| **Correctness** | Zero uncaught exceptions in logs. | Proportion of response payloads passing schema/checksum validation without silent corruption. |

> [!WARNING]
> **The #1 Trap: Using Arithmetic Mean Latency as an SLI**
> Averages hide catastrophic tail latency. If 99 requests take `10ms` and 1 request takes `10,000ms` (10s timeout), the average is `109.9ms`—looking completely green while 1% of your users experience 10-second hangs. Always use **percentile thresholds** (e.g., p95, p99) or **proportion-within-threshold** buckets (`le="0.35"`).

> [!model]
> Think of **SLI → SLO → SLA** as a car's **speedometer → personal speed limit (65 mph) → legal ticket threshold (75 mph)**: you govern your driving by the internal SLO buffer so you never cross the contractual SLA cliff.

> [!pitfall]
> **Using raw `req.URL.Path` as a Prometheus label on SLI metrics.** Unbounded paths like `/orders/101` and `/orders/102` create millions of time series, OOM-ing Prometheus; always normalize to router templates (`/orders/:id`).

---

## 3. Mathematical Model: Canonical SLI Ratios & Histogram Quantiles

### 1. Canonical Availability & Latency SLI Equations

$$\text{SLI}_{\text{avail}} = \frac{\sum \text{Good Events}}{\sum \text{Total Valid Events}} \times 100\%, \qquad \text{SLI}_{\text{latency}}(T) = \frac{\sum \text{Valid Events with } t \le T}{\sum \text{Total Valid Events}} \times 100\%$$

Note why **proportion-within-threshold** ($\text{SLI}_{\text{latency}}(T)$) is superior to raw `histogram_quantile()` for SLOs: buckets are **additive across services and time windows**, whereas quantiles (p99) cannot be averaged across shards or days.

### 2. Tail Latency Amplification in Fan-Out Architectures

If a user request fans out in parallel to $n$ backend shards, and each shard has probability $p$ of being slow (e.g., $p = 0.01$ at p99), the probability that **at least one shard** is slow (making the entire user request slow) is:

$$P(\text{user request slow}) = 1 - (1 - p)^n$$

### Worked Numerical Example

Suppose a search page fans out to **$n = 20$ parallel shards**, and each shard meets a **99% latency target** ($p = 0.01$ slow requests $> 200\text{ms}$):
$$P(\text{search slow}) = 1 - (1 - 0.01)^{20} = 1 - 0.99^{20} \approx 1 - 0.8179 = 0.1821 = 18.21\%$$
Even though every shard hits its p99 target, **18.21% of user searches** experience tail latency! To keep user-facing p99 under 1%, each of the 20 shards must hit:
$$1 - (1 - p)^{20} \le 0.01 \implies p \le 1 - 0.99^{1/20} \approx 0.000502 \quad (\text{p99.95 per shard})$$

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert / Action Threshold |
| :--- | :--- | :--- |
| **Good-to-Valid Ratio** | `(total - 5xx) / (total - 4xx_client)` over rolling window. | Alert when burn rate consumes $> 2\%$ budget in 1h. |
| **Histogram `le` Bucket Ratio** | `bucket{le="0.3"} / count` measuring fast-request share. | Alert when fast-request share drops below SLO (e.g., $< 99\%$). |
| **p99 / p50 Skew Ratio** | Ratio of 99th percentile latency to median latency. | Investigate when `p99 / p50 > 10x` (GC pauses, lock contention). |
| **Valid Event Coverage** | Percentage of user journeys covered by edge-measured SLIs. | Audit quarterly; must cover 100% of Tier-0 revenue/auth paths. |
| **SLO-to-SLA Buffer** | Difference between internal SLO and external SLA (`SLO - SLA`). | Maintain at least $2\times - 5\times$ error budget buffer above SLA. |

### Worked Example: Filtering Valid Events

In 1 hour, an API Gateway logs `1,000,000` total requests:
- `940,000` HTTP `200`/`201`
- `50,000` HTTP `401`/`404` (invalid client tokens / bot 404 scans)
- `9,000` HTTP `200` on `/healthz` (internal kubelet liveness probes)
- `1,000` HTTP `500`/`504` (server errors)

If you naively include `/healthz` and `4xx`, your denominator is inflated. Excluding `/healthz` and client `4xx` leaves `941,000` valid user requests:
$$\text{SLI}_{\text{avail}} = \frac{940,000}{941,000} \times 100\% = 99.8937\%$$
This reveals a breach of a `99.90%` SLO that the naive `999,000 / 1,000,000 = 99.90%` calculation would have masked!

---

## 5. Compounding & Failure Modes

Choosing the wrong **measurement point** creates blind spots that compound during incidents:

| Measurement Point | What It Catches | What It Misses |
| :--- | :--- | :--- |
| **1. Server Process (`/metrics`)** | App exceptions, DB pool exhaustion, slow handlers. | Load balancer 502s, TLS handshake failures, OOM kills before response. |
| **2. API Gateway / Ingress** | Upstream timeouts, 502/503s, TLS errors, routing bugs. | CDN outages, regional DNS failures, client-side JS crashes. |
| **3. Synthetic Prober (External)** | DNS, CDN, TLS, and end-to-end reachability from global POPs. | Real-user payload edge cases, authenticated session bugs, low-frequency routes. |
| **4. Real-User Monitoring (RUM)** | True client-perceived latency and network errors. | Noisy client networks (cannot separate ISP drops from backend bugs). |

**Best Practice:** Measure primary availability and latency SLIs at the **API Gateway / Load Balancer**, and pair them with **authenticated synthetic journeys** for critical flows like checkout.

---

## 6. Numbers Every Engineer Must Know

| Item | Typical Value | Implication |
| :--- | :--- | :--- |
| **SLIs per Service** | 2 – 4 SLIs | More than 5 SLIs per service dilutes focus and creates dashboard clutter. |
| **Prometheus Histogram Buckets** | 7 – 12 buckets | Too many buckets explode time-series cardinality (`buckets * routes * pods`). |
| **Minimum Window for 99.9% SLO** | 28 – 30 days | Shorter windows (e.g., 24h) make a single 2-minute deploy blip look like a catastrophic breach. |
| **Human Perception Threshold** | 100ms – 300ms | Responses $< 100\text{ms}$ feel instant; $> 1,000\text{ms}$ breaks user flow. |
| **SLO-to-SLA Margin** | `99.9%` SLO -> `99.5%` SLA | Provides a $5\times$ error budget safety buffer before financial credits trigger. |
| **Async Freshness Target** | $\Delta t \le 5\text{s} - 30\text{s}$ | Background queues use event age (`t_done - t_enqueued`), not HTTP latency. |

---

## 7. Protocol / Mechanism Deep Dive: Request Instrumentation & Aggregation

**Phase 1: Request Timing at Gateway & App**

```mermaid
sequenceDiagram
    autonumber
    participant Client as End User
    participant GW as API Gateway
    participant App as App Middleware

    Client->>GW: POST /checkout
    GW->>App: Forward request (start timer)
    App->>App: Record status + duration
    App-->>GW: HTTP 200 (0.142s)
    GW-->>Client: HTTP 200 OK
```

**Phase 2: Prometheus Scrape & SLO Evaluation**

```mermaid
sequenceDiagram
    autonumber
    participant Prom as Prometheus Scraper
    participant App as App Middleware

    Prom->>App: GET /metrics (every 15s)
    App-->>Prom: http_requests_total + duration_bucket
    Note over Prom: Evaluate Good/Valid ratio over 30d window
```

| Question | SRE Design Answer |
| :--- | :--- |
| **Should HTTP `429 Too Many Requests` count as a failure?** | If triggered by an abusive scraper hitting a rate limit, exclude it. If triggered by your own under-provisioned backend rejecting legitimate traffic, count it as a failure. |
| **Why use `rate(...[30d])` instead of `increase(...[30d])`?** | `rate()` and `increase()` both handle counter resets; `sum(rate(good)) / sum(rate(total))` cleanly cancels out the time unit. |
| **How do we avoid high-cardinality label explosions?** | Never put `user_id`, `request_id`, or raw unparameterized URLs (`/users/12345`) into Prometheus labels; always use the matched route template (`/users/:id`). |
| **When NOT to use a Latency SLI?** | For asynchronous batch jobs or event consumers—use a **Data Freshness** or **Throughput** SLI instead. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Label Cardinality** | Max 3–4 bounded labels per SLI metric (`service`, `method`, `route`, `status_code`). | OpenAPI route normalization in middleware. |
| **Bucket Alignment** | Align histogram `le` boundaries exactly with your SLO latency thresholds (e.g., `0.1`, `0.25`, `0.5`, `1.0`). | Shared telemetry library across all services. |
| **4xx Exclusion** | Exclude client `4xx` errors from server availability SLIs, except internal `429` capacity rejections. | PromQL status regex `status_code!~"5.."`. |
| **SLO Review Cadence** | Re-evaluate SLO targets every quarter against actual user happiness and support tickets. | Quarterly Product + SRE review. |
| **Low-Traffic Services** | Services with $< 1\text{ RPS}$ cannot use pure request ratios; supplement with synthetic probes. | Synthetic blackbox exporter every 30s. |

---

## 9. Top Mitigations for SLI/SLO Pitfalls

1. **Measure at the Load Balancer / API Gateway Edge:** Capture requests that fail before reaching application code (TLS errors, 502s, pod OOMs).
2. **Exclude `/healthz`, `/metrics`, and Static Assets from SLI Denominators:** Synthetic liveness probes inflate request counts and mask real customer failures.
3. **Normalize Dynamic URL Parameters Before Recording Metrics:** Map `/orders/98231` to `/orders/:id` so Prometheus does not crash from millions of unique time series.
4. **Use Proportion-Within-Threshold Instead of Averaging Quantiles:** Compute `sum(rate(bucket{le="0.3"})) / sum(rate(count))` so latency SLIs remain mathematically valid across pods and regions.
5. **Pair Availability SLIs with Correctness / Business SLIs:** A bug returning HTTP `200 OK` with an empty JSON array `[]` passes an HTTP availability SLI; add schema/invariant assertions.
6. **Keep SLOs Strictly Tighter Than SLAs:** Never publish your internal SLO to customers as a legal SLA; preserve a $2\times - 5\times$ operational buffer.

---

## 10. Production Reference / War Story: The Pingdom Synthetic Illusion (`INC-6102`)

```text
INCIDENT SUMMARY: INC-6102
SEVERITY: P1 - Undetected Production Outage
IMPACT: 72 hours of total checkout failure for 100,000 customers; executive dashboard showed 100% green uptime.
ROOT CAUSE: Availability was measured via a static HTTP /healthz ping rather than user transaction outcomes.
```

### Incident Timeline

**Phase 1: Redis OOM Breaks Customer Checkouts**

```mermaid
sequenceDiagram
    autonumber
    participant User as End Users
    participant App as Checkout Service
    participant Redis as Redis Cache

    Redis->>Redis: OOM Crash (eviction failed)
    User->>App: Click Complete Purchase
    App-->>User: HTTP 500 Internal Error
    Note over User,App: 100% of purchases fail for 3 days
```

**Phase 2: Green `/healthz` Masks Outage**

```mermaid
sequenceDiagram
    autonumber
    participant Ping as Synthetic Ping
    participant App as Checkout Service

    Ping->>App: GET /healthz (every 60s)
    App-->>Ping: HTTP 200 OK (process alive)
    Note over Ping: Status page shows 100.0% UPTIME (tickets ignored)
```

### Root Cause & Fix

- **The Fallacy:** Availability was defined as $\frac{\text{Successful } \texttt{/healthz} \text{ Pings}}{\text{Total Pings}}$. Because `/healthz` was a static in-memory route, it returned `200 OK` even when Redis and Postgres were dead.
- **The Remediation:**
  1. Deprecated `/healthz` pings for SLO accounting.
  2. Defined the true user-centric SLI at the API Gateway ingress:
     $$\text{SLI}_{\text{Checkout}} = \frac{\text{HTTP } 200 \text{ responses on } \texttt{POST /checkout}}{\text{Total valid } \texttt{POST /checkout} \text{ requests}}$$
  3. Added end-to-end synthetic browser journeys that authenticate, add to cart, and exercise a sandbox payment.

---

## 11. Multi-Language Production Code Tabs: SLI Middleware & Evaluator

````carousel
```go
// sli_middleware.go
package main

import (
	"net/http"
	"strconv"
	"time"

	"github.com/prometheus/client_golang/prometheus"
)

var (
	httpRequestsTotal = prometheus.NewCounterVec(
		prometheus.CounterOpts{
			Name: "http_requests_total",
			Help: "Total HTTP requests partitioned by status, method, and route.",
		},
		[]string{"method", "route", "status_code"},
	)

	httpRequestDuration = prometheus.NewHistogramVec(
		prometheus.HistogramOpts{
			Name:    "http_request_duration_seconds",
			Help:    "HTTP request latency distributions.",
			Buckets: []float64{0.05, 0.1, 0.25, 0.35, 0.5, 1.0, 2.5},
		},
		[]string{"method", "route"},
	)
)

func init() {
	prometheus.MustRegister(httpRequestsTotal, httpRequestDuration)
}

func sliMiddleware(route string, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, statusCode: http.StatusOK}
		next(rec, r)

		duration := time.Since(start).Seconds()
		httpRequestsTotal.WithLabelValues(r.Method, route, strconv.Itoa(rec.statusCode)).Inc()
		httpRequestDuration.WithLabelValues(r.Method, route).Observe(duration)
	}
}

type statusRecorder struct {
	http.ResponseWriter
	statusCode int
}

func (rec *statusRecorder) WriteHeader(code int) {
	rec.statusCode = code
	rec.ResponseWriter.WriteHeader(code)
}
```
<!-- slide -->
```typescript
// sli_middleware.ts
import express, { Request, Response, NextFunction } from 'express';
import client from 'prom-client';

const app = express();

const requestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests for SLI availability calculation',
  labelNames: ['method', 'route', 'status_code'],
});

const latencyHistogram = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency for SLI latency calculation',
  labelNames: ['method', 'route'],
  buckets: [0.05, 0.1, 0.25, 0.35, 0.5, 1.0, 2.5],
});

export function sliTrackerMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = process.hrtime();

  res.on('finish', () => {
    // Always use matched route template to prevent cardinality explosion
    const route = req.route ? req.route.path : '/unmatched';
    const [seconds, nanoseconds] = process.hrtime(start);
    const duration = seconds + nanoseconds / 1e9;

    requestsTotal.inc({
      method: req.method,
      route,
      status_code: res.statusCode.toString(),
    });
    latencyHistogram.observe({ method: req.method, route }, duration);
  });

  next();
}

app.use(sliTrackerMiddleware);
```
<!-- slide -->
```python
# sli_middleware.py
import time
from flask import Flask, request, g
from prometheus_client import Counter, Histogram

app = Flask(__name__)

REQUESTS_TOTAL = Counter(
    "http_requests_total",
    "Total HTTP requests partitioned for SLIs",
    ["method", "route", "status_code"],
)

REQUEST_DURATION = Histogram(
    "http_request_duration_seconds",
    "Request latency distributions for SLIs",
    ["method", "route"],
    buckets=[0.05, 0.1, 0.25, 0.35, 0.5, 1.0, 2.5],
)


@app.before_request
def start_timer():
    g.start_time = time.perf_counter()


@app.after_request
def record_sli(response):
    if hasattr(g, "start_time"):
        duration = time.perf_counter() - g.start_time
        route = request.url_rule.rule if request.url_rule else "/unmatched"

        REQUESTS_TOTAL.labels(
            method=request.method,
            route=route,
            status_code=str(response.status_code),
        ).inc()

        REQUEST_DURATION.labels(method=request.method, route=route).observe(duration)
    return response
```
<!-- slide -->
```csharp
// SliMiddleware.cs
using System.Diagnostics;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using System.Diagnostics.Metrics;

public class SliMiddleware
{
    private readonly RequestDelegate _next;
    private static readonly Meter SliMeter = new("Checkout.Sli", "1.0.0");
    private static readonly Counter<long> RequestsTotal =
        SliMeter.CreateCounter<long>("http_requests_total");
    private static readonly Histogram<double> RequestDuration =
        SliMeter.CreateHistogram<double>("http_request_duration_seconds");

    public SliMiddleware(RequestDelegate next) => _next = next;

    public async Task InvokeAsync(HttpContext context)
    {
        var sw = Stopwatch.StartNew();
        try
        {
            await _next(context);
        }
        finally
        {
            sw.Stop();
            var route = context.GetEndpoint()?.DisplayName ?? "/unmatched";
            var tags = new TagList
            {
                { "method", context.Request.Method },
                { "route", route },
                { "status_code", context.Response.StatusCode.ToString() }
            };
            RequestsTotal.Add(1, tags);
            RequestDuration.Record(sw.Elapsed.TotalSeconds,
                new TagList { { "method", context.Request.Method }, { "route", route } });
        }
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

### Step 1: Query 7-Day Availability SLI via Prometheus API

```bash
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=(sum(rate(http_requests_total{job="checkout-api",status_code!~"5.."}[7d])) / sum(rate(http_requests_total{job="checkout-api"}[7d]))) * 100'
```

**Expected Output:**
```json
{
  "status": "success",
  "data": {
    "resultType": "vector",
    "result": [{ "metric": {}, "value": [1712498200.123, "99.94821"] }]
  }
}
```

### Step 2: Query Latency Compliance at 350ms Threshold

```bash
curl -s -G "http://localhost:9090/api/v1/query" \
  --data-urlencode 'query=(sum(rate(http_request_duration_seconds_bucket{job="checkout-api",le="0.35"}[24h])) / sum(rate(http_request_duration_seconds_count{job="checkout-api"}[24h]))) * 100'
```

### Step 3: Verify Fan-Out Tail Latency Amplification in Python

```bash
python3 -c "p=0.01; n=20; print(f'User slow rate: {(1-(1-p)**n)*100:.2f}%')"
```

---

## 13. Common Mistakes to Avoid

1. **Measuring `/healthz` Pings Instead of Real User Traffic:** Produces 100% green dashboards while customers see HTTP 500s.
2. **Using Arithmetic Mean Latency:** Averages mask catastrophic p99/p99.9 tail timeouts.
3. **Counting Client `4xx` Errors Against Server Availability:** Lets broken clients or bot scans burn your team's error budget.
4. **Unbounded Route Labels in Prometheus:** Recording raw URLs (`/users/1234`) causes OOM crashes in Prometheus TSDB.
5. **Setting SLO Equal to SLA:** Leaves zero margin to react before owing legal financial penalties.
6. **Creating 30 SLIs for One Service:** Pick 2–4 user-critical SLIs; everything else is a diagnostic metric.
7. **Averaging p99 Quantiles Across Shards:** Quantiles are non-additive; always aggregate raw histogram `bucket` counters first.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **SLI** | Quantitative ratio of good user-facing events to total valid events ($0\% - 100\%$). |
| **SLO** | Internal reliability target for an SLI over a rolling window (e.g., 99.9% over 30d). |
| **SLA** | External legal contract specifying financial or service-credit penalties if missed. |
| **Four Golden Signals** | Latency, Traffic, Errors, and Saturation—the core pillars of service monitoring. |
| **Tail Latency** | High-percentile response times (p95, p99, p99.9) experienced by the slowest requests. |
| **Histogram Bucket (`le`)** | Cumulative counter tracking requests completed in $\le T$ seconds. |
| **Cardinality** | Number of unique label-value combinations stored in a time-series database. |
| **Synthetic Monitoring** | Automated scripted probes simulating real user journeys from external locations. |
| **Data Freshness SLI** | Proportion of async events processed within a maximum age threshold $\Delta t$. |
| **Valid Event** | A request or operation that the service is legitimately responsible for fulfilling. |

---

## 15. System Design & SRE Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: What is the exact difference between an SLI, an SLO, and an SLA? [BASIC]</strong></summary>

- **SLI (Indicator):** The actual measured telemetry ratio (e.g., `99.94%` of checkout requests succeeded).
- **SLO (Objective):** The internal engineering target (e.g., `99.90%` over 30 days) that governs alerting and error budgets.
- **SLA (Agreement):** The external legal contract with customers (e.g., `99.50%` uptime) carrying financial refunds if breached.
</details>

<details>
<summary><strong>Q2: What are the Four Golden Signals of monitoring? [BASIC]</strong></summary>

1. **Latency:** Time to service a request (must separate fast failures from fast successes).
2. **Traffic:** Demand placed on the system (RPS, concurrent streams, messages/sec).
3. **Errors:** Rate of failing requests—both explicit (`5xx`) and implicit (`200 OK` with wrong/empty payload).
4. **Saturation:** How "full" the system is (CPU, memory, disk I/O, DB connection pool, queue depth).
</details>

<details>
<summary><strong>Q3: Why should HTTP 4xx client errors generally be excluded from Availability SLIs? [BASIC]</strong></summary>

A `401 Unauthorized` or `404 Not Found` means the client sent a bad request and the server correctly enforced the HTTP spec. Counting `4xx` against your SLO allows buggy third-party clients or malicious scanners to exhaust your error budget. (Exception: `429` caused by your own unscaled capacity).
</details>

<details>
<summary><strong>Q4: Why is "Average Latency" an invalid metric for an SRE Latency SLI? [BASIC]</strong></summary>

If 99 requests take 10ms and 1 request takes 10,000ms, the average is `(99*10 + 10000)/100 = 109.9ms`, hiding a 10-second timeout suffered by 1% of users. Always use tail percentiles (p95/p99) or proportion-within-threshold histogram buckets.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: How do you define an SLI for an asynchronous Kafka/SQS consumer pipeline? [SCENARIO]</strong></summary>

Request-response HTTP latency does not apply. Define a **Data Freshness SLI** and a **Correctness/Completion SLI**:
$$\text{SLI}_{\text{freshness}} = \frac{\text{Messages processed within } 30\text{s of enqueue timestamp}}{\text{Total valid messages enqueued}} \times 100\%$$
Track $\Delta t = t_{\text{completed}} - t_{\text{enqueued}}$ in histogram buckets.
</details>

<details>
<summary><strong>Q6: Your `/healthz` synthetic monitor is 100% green, yet customers complain checkout is down. Why? [SCENARIO]</strong></summary>

Static `/healthz` endpoints only verify the web process is alive in memory—they do not exercise Redis, Postgres, auth, or payment dependencies. Replace `/healthz`-based SLIs with **API Gateway ingress telemetry** on real user routes (`POST /checkout`) plus end-to-end authenticated synthetic journeys.
</details>

<details>
<summary><strong>Q7: How should an SLI handle a low-traffic internal service receiving only 5 requests per hour? [SCENARIO]</strong></summary>

At 5 requests/hour, 1 single failed request drops hourly availability to 80%, causing noisy false alarms. Solutions:
1. Measure over a longer window (30 days = 3,600 requests) for SLO compliance.
2. Supplement real traffic with a continuous synthetic prober (e.g., 1 request every 10s = 8,640/day) so failures are detected within minutes.
</details>

<details>
<summary><strong>Q8: Your API returns HTTP 200 OK, but due to a serialization bug the JSON body is empty. How do you catch this? [SCENARIO]</strong></summary>

This is an **implicit error**. HTTP status codes alone miss it. Add response-invariant checks (e.g., non-empty payload, schema validation, expected field presence) in middleware or API Gateway filters and emit a custom `sli_valid_responses_total{outcome="corrupt"}` counter.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why can't you average p99 latencies across 10 Kubernetes pods to get the service's p99? [TRICKY]</strong></summary>

Percentiles are non-linear and non-additive. If 9 pods have 100 RPS at 20ms p99 and 1 overloaded pod has 1,000 RPS at 800ms p99, averaging the p99s gives `(9*20 + 800)/10 = 98ms`, which is mathematically wrong. You must **sum the raw histogram buckets** across all pods first (`sum(rate(bucket[5m])) by (le)`), and compute `histogram_quantile(0.99, ...)` on the merged distribution.
</details>

<details>
<summary><strong>Q10: Explain Tail Latency Amplification in a 20-shard fan-out query. [TRICKY]</strong></summary>

If a single user request must wait for all 20 backend shards in parallel, the user's latency equals the **slowest** of the 20 shards. Even if each shard has a 99% chance of responding in $< 200\text{ms}$, the probability all 20 are fast is $0.99^{20} \approx 81.8\%$, meaning **18.2% of user requests** breach 200ms. Mitigation: **hedged requests** (send duplicate request to backup shard if primary hasn't responded by p95) and partial-result degradation.
</details>

<details>
<summary><strong>Q11: How do you prevent Prometheus cardinality explosions when tracking per-route SLIs? [TRICKY]</strong></summary>

Never use raw `req.URL.Path` (which turns `/orders/101`, `/orders/102` into millions of distinct series). Extract the **router template** (`/orders/:id`), group unknown 404 paths under `/unmatched`, and keep label dimensions to $\le 4$ bounded keys (`service`, `method`, `route`, `status_code`).
</details>

<details>
<summary><strong>Q12: Your service's SLA is 99.9% monthly. What should your internal SLO be, and why? [TRICKY]</strong></summary>

Set the internal SLO to **99.95%** (or **99.99%** if architecture supports it). A 99.95% SLO gives you a 21.6-minute internal budget vs. the 43.2-minute SLA cliff. When you burn through 21.6 minutes, internal error budget policies freeze risky deploys and fix stability *with 21.6 minutes of SLA buffer still intact*.
</details>

---

> [!cheatsheet] SLIs, SLOs, and SLAs — Master Cheat Sheet
> ### 1. Hierarchy & Canonical Formulas
> - `SLI (Telemetry) -> SLO (Internal Target) -> SLA (Legal Contract)` — Keep `SLO > SLA` (2x–5x buffer)
> - `SLI_avail = (Good Events / Total Valid Events) * 100%`
> - `SLI_latency(T) = (Valid Events with t <= T / Total Valid Events) * 100%`
> - `P(fan-out slow) = 1 - (1 - p)^n` (`n` parallel shards, `p` per-shard slow rate)
>
> ### 2. PromQL Patterns
> - Availability: `sum(rate(http_requests_total{status_code!~"5.."}[30d])) / sum(rate(http_requests_total[30d]))`
> - Latency: `sum(rate(http_request_duration_seconds_bucket{le="0.35"}[30d])) / sum(rate(http_request_duration_seconds_count[30d]))`
>
> ### 3. SLI Design Checklist
> - [ ] Measure at the API Gateway / ingress edge, not internal `/healthz`
> - [ ] Exclude client `4xx` and probe traffic from `Total Valid Events`
> - [ ] Use additive `le` histogram buckets instead of averaging per-pod p99s
> - [ ] Bound Prometheus labels (`route="/orders/:id"`) to prevent cardinality explosions

---

## Interview questions

> [!interview]
> **Why can't you average p99 latencies across 10 Kubernetes pods to get the service's p99?**  
> Percentiles are non-linear and non-additive—a single overloaded pod serving 1,000 RPS at 800ms p99 is masked if averaged equally with 9 idle pods at 20ms. You must sum the raw histogram `le` buckets across all pods (`sum(rate(..._bucket[5m])) by (le)`) and compute `histogram_quantile(0.99, ...)` on the merged distribution.

> [!interview]
> **Explain Tail Latency Amplification in a 20-shard parallel fan-out query.**  
> Because the user waits for the slowest of the 20 parallel shards, the probability all 20 respond within target is `(1 - p)^20`. Even if each shard hits 99% (`p = 0.01`), `1 - 0.99^20 ≈ 18.2%` of user requests breach the latency threshold—requiring hedged requests or per-shard p99.95 targets.

> [!interview]
> **Your `/healthz` synthetic monitor is 100% green, yet customers complain checkout is down. Why?**  
> Static `/healthz` endpoints only prove the web process is alive in memory and bypass Postgres, Redis, auth, and ingress TLS/routing. Replace `/healthz`-based SLIs with API Gateway ingress telemetry on real user routes (`POST /checkout`) and authenticated end-to-end synthetic journeys.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question SLIs & SLOs Quiz](/practice/quiz/learn-sre-01-slis-and-slos/).

<details>
<summary><strong>1. Why should your internal SLO always be stricter than your external SLA?</strong></summary>

It creates a safety buffer (`2x–5x` error budget) so engineering can detect, page, and remediate issues before breaching the legal SLA and owing customer credits.
</details>

<details>
<summary><strong>2. Which events should be excluded from the denominator (`Total Valid Events`) of an API availability SLI?</strong></summary>

Internal `/healthz` liveness probes and client-caused `4xx` errors (`400`/`401`/`404`) so they don't dilute or mask real server-side `5xx` failures.
</details>

<details>
<summary><strong>3. Why are proportion-within-threshold histogram `le` buckets preferred over raw `histogram_quantile` for SLOs?</strong></summary>

Histogram bucket counts are linear and additive across pods, services, and time windows, whereas quantiles cannot be averaged.
</details>

<details>
<summary><strong>4. What are Google SRE's Four Golden Signals?</strong></summary>

Latency, Traffic, Errors, and Saturation.
</details>

<details>
<summary><strong>5. How do you define an SLI for an asynchronous Kafka consumer pipeline?</strong></summary>

Use a Data Freshness SLI measuring the proportion of messages processed within `T` seconds of their enqueue timestamp (`t_completed - t_enqueued <= T`).
</details>

<details>
<summary><strong>6. How do you prevent Prometheus cardinality explosions when tracking per-route SLIs?</strong></summary>

Normalize dynamic IDs to router templates (`/orders/:id`), group unmatched 404 paths under `/unmatched`, and keep label dimensions to `<= 4` bounded keys.
</details>

---

## Summary

- **SLIs measure user reality:** Use bounded `Good / Valid` ratios at the API Gateway edge across Availability, Latency, Freshness, and Correctness.
- **Keep `SLO > SLA`:** Maintain a safety buffer between internal engineering targets and external legal contracts.
- **Respect tail math:** Never average latency means or per-pod p99s; use additive `le` histogram buckets and account for parallel fan-out amplification.
- **Protect your denominator and cardinality:** Exclude `/healthz` and `4xx` noise, and use templated route labels.
- **Next:** Move to [02-error-budgets](../02-error-budgets/README.md) to turn SLOs into enforceable release policies.

---

## Further Reading & Sources

- **Beyer, Jones, Petoff, Murphy** — *Site Reliability Engineering* (O'Reilly), Chapter 4: Service Level Objectives.
- **Alex Hidalgo** — *Implementing Service Level Objectives* (O'Reilly), Chapters 2–5.
- **Google SRE Workbook** — *Implementing SLOs* & *Alerting on SLOs*.
- **Prometheus Documentation** — *Histograms and Summaries* (Best Practices for Aggregating Buckets).

---

## Next

Continue to **[02-error-budgets](../02-error-budgets/README.md)** to translate SLO metrics into an operational financial currency: governing releases and feature velocity through Error Budget policies.
