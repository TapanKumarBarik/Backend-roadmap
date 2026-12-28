# Correlating the Three Pillars

<!-- hero: hld -->
**Track 12: Observability Deep Dive · Lesson 8 of 9** · Prerequisites: [05 - Distributed Tracing & OpenTelemetry](../05-distributed-tracing-and-opentelemetry/README.md), [06 - Alerting & On-Call Basics](../06-alerting-and-on-call-basics/README.md)

> [!sixty]
> 1. **The 32-char W3C `trace_id` is your universal primary key.** Embedding `trace_id` in Prometheus exemplars, Tempo spans, and Loki JSON logs collapses hours of siloed grepping into 1-click jumps.
> 2. **Exemplars bridge Metrics → Traces.** Prometheus requires `--enable-feature=exemplar-storage` and OpenMetrics scraping (`EnableOpenMetrics: true`) to store `# {trace_id="..."}` on histogram buckets.
> 3. **Trace-to-Logs bridges Traces → Logs.** Configuring `tracesToLogs` on Grafana's Tempo data source lets you click "Logs for this span" to run a scoped LogQL query automatically.
> 4. **Derived Fields bridge Logs → Traces.** A regex on Grafana's Loki data source extracts `trace_id` from raw log lines and turns it into a clickable link straight into Tempo.
> 5. **Exemplars do not cause cardinality explosions.** Unlike metric labels, exemplars live in a fixed-size circular buffer in Prometheus memory, making high-cardinality `trace_id`s 100% safe.

> [!TIP]
> **The Golden Rule of Observability Correlation:**
> **The Trace ID is your universal primary key.** Collecting metrics, logs, and traces in isolated silos creates high operational overhead during incidents. Unify them by embedding the 32-character W3C `trace_id` into your Prometheus exemplars and structured log payloads. Wire Grafana data sources with **Exemplars**, **Derived Fields**, and **Trace-to-Logs** bindings so an engineer can navigate from an alert to root cause with a single click.

## Roadmap

Having Prometheus, Loki, and Tempo running in separate browser tabs still leaves engineers copy-pasting timestamps and guessing which log line belongs to a slow request.

After this lecture you will be able to:
- Wire Prometheus **Exemplars** (`--enable-feature=exemplar-storage` + OpenMetrics) to Tempo traces in Grafana.
- Configure Loki **Derived Fields** with regex capture groups to link log lines back to Tempo waterfalls.
- Configure Tempo **Trace-to-Logs** (`tracesToLogs`) to jump from a slow span straight to scoped Loki logs.
- Execute the end-to-end P1 triage loop: Metrics (scope) → Traces (bottleneck) → Logs (root cause).

> [!key]
> Correlation turns three separate data stores into one click-through debugger by binding `trace_id` across Exemplars, `tracesToLogs`, and `derivedFields`.

<!-- play: learn-obs-budget-lab -->

---

## 1. Architecture & The Telemetry Correlation Loop

Observability is not three independent tools; it is a single investigative workflow. During a production incident, each pillar answers a distinct question:
1. **Metrics** (Prometheus): **Alerting** — *Is there an anomaly, and what is its blast radius?*
2. **Traces** (Tempo): **Localization** — *Which service and sub-operation is bottlenecked or throwing errors?*
3. **Logs** (Loki): **Diagnosis** — *What exact internal error message, database query, or payload caused the failure?*

**Forward Investigation: Metrics → Traces → Logs**

```mermaid
flowchart TD
    Metrics["Prometheus Metrics<br/>(Aggregate Trends & Latency)"] -->|1. Click Exemplar Diamond| Traces["Tempo Traces<br/>(Distributed Call Waterfalls)"]
    Traces -->|2. Click 'Logs for this Span'| Logs["Loki Logs<br/>(Discrete Narrative & Context)"]
```

**Reverse Pivoting: Logs → Traces & Metrics**

```mermaid
flowchart TD
    Logs["Loki Logs<br/>(trace_id: 4bf92...)"] -->|3. Click Derived Field Link| Traces["Tempo Traces<br/>(Full Request Waterfall)"]
    Logs -->|"4. LogQL Metric Query<br/>sum(rate(...))"| Metrics["Prometheus Metrics<br/>(Quantify Blast Radius)"]
```

### The Incident Investigation Workflow

**Step 1: Alert & Exemplar Selection (Metrics)**

```mermaid
sequenceDiagram
    autonumber
    actor Eng as On-Call Engineer
    participant Grafana as Grafana Dashboard
    participant Prom as Prometheus

    Eng->>Grafana: Alert: APIP99LatencyBreach > 2.0s
    Grafana->>Prom: Render p99 graph with Exemplars
    Eng->>Grafana: Clicks 2.8s Exemplar diamond
    Note over Grafana: Extracts trace_id: 4bf92f3577b34da6
```

**Step 2: Trace Waterfall & Log Diagnosis (Traces → Logs)**

```mermaid
sequenceDiagram
    autonumber
    actor Eng as On-Call Engineer
    participant Tempo as Tempo (Traces)
    participant Loki as Loki (Logs)

    Eng->>Tempo: Open Trace 4bf92f3577b34da6
    Note over Tempo: 'db_query_orders' span took 2.6s
    Eng->>Loki: Click 'Logs for this Span'
    Loki-->>Eng: "deadlock detected (order_id=98124)"
    Note over Eng: Root cause found in 45s
```

---

## 2. Telemetry Glue: Exemplars, Derived Fields & Trace-to-Logs

Connecting the three pillars requires three precise configuration interfaces within Grafana and your instrumentation.

```mermaid
flowchart TD
    Prom["Prometheus Metric Panel<br/>(Exemplar: trace_id=4bf92...)"] -->|1. Single Click| Tempo["Tempo Trace Waterfall<br/>(Span: POST /checkout 2.4s)"]
    Tempo -->|2. Click: Logs for Span| Loki["Loki Structured Logs<br/>(trace_id=4bf92..., Lock wait timeout)"]
    Loki -->|3. Click Derived Field Link| Tempo
```

> [!model]
> Think of `trace_id` as a **hyperlink primary key** shared across three databases: Exemplars are the foreign key from Metrics to Traces, `tracesToLogs` is the foreign key from Traces to Logs, and Derived Fields are the reverse link from Logs back to Traces.

> [!pitfall]
> **Enabling `ObserveWithExemplar` in app code without enabling OpenMetrics and `--enable-feature=exemplar-storage` in Prometheus.** Prometheus silently ignores exemplars on standard text scrapes unless `EnableOpenMetrics: true` and the exemplar-storage feature flag are both active.

| Mechanism | Source $\to$ Target | How It Works | Configuration Location |
| :--- | :--- | :--- | :--- |
| **Exemplars** | Prometheus $\to$ Tempo | Prometheus scrapes OpenMetrics payloads where histogram buckets include an exemplar comment `# {trace_id="..."}`. Grafana draws clickable diamonds on graph panels. | Prometheus scrape flag `--enable-feature=exemplar-storage` + Grafana Prometheus data source exemplar config. |
| **Derived Fields** | Loki $\to$ Tempo | Grafana runs a regular expression against raw log text, captures the `trace_id`, and formats it as an internal hyperlink pointing to Tempo. | Grafana Loki Data Source settings (`derivedFields`). |
| **Trace-to-Logs** | Tempo $\to$ Loki | When viewing a span in Tempo, Grafana extracts the span's service name and timestamp window and automatically constructs a LogQL query for Loki. | Grafana Tempo Data Source settings (`tracesToLogs`). |

---

## 3. Production War Story: The 4-Hour MTTR Silo Nightmare

```
INCIDENT SUMMARY: INC-8821
SEVERITY: P1 - Production Checkout Outage
IMPACT: 4 hours 15 minutes to diagnose an intermittently failing database index; $320,000 lost revenue.
ROOT CAUSE: Disconnected telemetry tools forced engineers to perform manual timestamp guesswork across isolated platforms.
```

### The Incident Timeline (Before Correlation)

**Phase 1: Metrics & Log Silo Dead-End**

```mermaid
sequenceDiagram
    autonumber
    participant Eng as SRE Team
    participant MetricTool as Grafana (Metrics)
    participant LogTool as Splunk (Logs)

    Note over Eng: PagerDuty fires: API Latency > 3s
    Eng->>MetricTool: Checks latency spike (50 pods)
    Note over Eng: No request ID in metrics.<br/>Copies 14:22:15 UTC timestamp.
    Eng->>LogTool: Searches "error" at 14:22:15
    Note over LogTool: 400,000 log lines returned.<br/>Cannot isolate failing request.
```

**Phase 2: Standalone APM & Clock Drift**

```mermaid
sequenceDiagram
    autonumber
    participant Eng as SRE Team
    participant LogTool as Splunk (Logs)
    participant APM as Standalone APM

    Eng->>APM: Logs into third tool
    Eng->>APM: Searches traces duration > 2s
    Note over APM,LogTool: VM clock drift breaks<br/>timestamp correlation
    Note over Eng: 4 hours spent guessing in Slack
```

### The Post-Mortem

- **The Problem**: Telemetry was fragmented into three non-communicating tools. SREs spent 90% of incident time copying timestamps between dashboards, trying to guess which log line belonged to which slow trace.
- **The Remediation**:
  1. Standardized on Grafana + Prometheus + Loki + Tempo.
  2. Injected W3C `traceparent` headers into all application logs.
  3. Configured Grafana Derived Fields and Exemplars across all cluster data sources.
  4. **Result**: On the next recurring deadlock incident, MTTR (Mean Time to Resolution) dropped from **255 minutes** to **2 minutes 30 seconds**.

---

## 4. Declarative Infrastructure: Grafana Unified Data Sources

Deploy these production declarative configurations in your Grafana provisioning directory or Kubernetes ConfigMap to activate seamless two-way correlation.

### Complete Provisioned Data Source Manifest (`datasources.yaml`)

```yaml
apiVersion: 1

datasources:
  # 1. PROMETHEUS (With Exemplars linked to Tempo)
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://kps-prometheus.monitoring.svc.cluster.local:9090
    isDefault: true
    jsonData:
      httpMethod: POST
      timeInterval: 15s
      exemplarTraceIdDestinations:
        - name: trace_id
          datasourceUid: tempo-datasource-uid
          urlDisplayLabel: "View in Tempo"

  # 2. GRAFANA TEMPO (With Trace-to-Logs linked to Loki)
  - name: Tempo
    uid: tempo-datasource-uid
    type: tempo
    access: proxy
    url: http://tempo.monitoring.svc.cluster.local:3200
    jsonData:
      httpMethod: GET
      tracesToLogs:
        datasourceUid: loki-datasource-uid
        tags: ["app", "service.name"]
        mappedTags:
          - key: "service.name"
            value: "app"
        mapTagNamesEnabled: true
        filterByTrace: true
        filterBySpan: true
        spanStartTimeShift: "-500ms"
        spanEndTimeShift: "500ms"
      serviceMap:
        datasourceUid: prometheus

  # 3. GRAFANA LOKI (With Derived Fields linked to Tempo)
  - name: Loki
    uid: loki-datasource-uid
    type: loki
    access: proxy
    url: http://loki.monitoring.svc.cluster.local:3100
    jsonData:
      maxLines: 1000
      derivedFields:
        - name: TraceID
          matcherRegex: '(?i)(?:trace_id|traceId|traceparent)["=:\s]+(?:00-)?([a-fA-F0-9]{32})'
          url: '$${__value.raw}'
          datasourceUid: tempo-datasource-uid
          urlDisplayLabel: "Open Trace"
```

---

## 5. Multi-Language Application Telemetry Integration

For correlation to work, your application code must link all three pillars:
1. Wrap spans with OpenTelemetry.
2. Inject active `trace_id` into structured log statements.
3. Record metrics with Prometheus exemplars using the active trace ID.

### Go (`go.opentelemetry.io/otel` + `uber-go/zap` + `prometheus/client_golang`)

```go
package main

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
	logger *zap.Logger
	tracer trace.Tracer

	// Prometheus Histogram supporting Exemplars
	httpDuration = prometheus.NewHistogramVec(
		prometheus.HistogramOpts{
			Name:    "http_request_duration_seconds",
			Help:    "Duration of HTTP requests in seconds.",
			Buckets: prometheus.DefBuckets,
		},
		[]string{"path", "status"},
	)
)

func init() {
	prometheus.MustRegister(httpDuration)
	tracer = otel.Tracer("order-gateway")
	logger, _ = zap.NewProduction()
}

func checkoutHandler(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	ctx, span := tracer.Start(r.Context(), "checkoutHandler")
	defer span.End()

	traceID := span.SpanContext().TraceID().String()

	// 1. Log with explicit trace_id (for Loki Derived Fields)
	reqLogger := logger.With(
		zap.String("trace_id", traceID),
		zap.String("path", r.URL.Path),
	)
	reqLogger.Info("handling checkout request", zap.String("user", "alice"))

	// Simulate work
	time.Sleep(120 * time.Millisecond)

	duration := time.Since(start).Seconds()

	// 2. Record metric with Exemplar (links Prometheus -> Tempo)
	if traceID != "" {
		httpDuration.WithLabelValues(r.URL.Path, "200").(prometheus.ExemplarObserver).ObserveWithExemplar(
			duration,
			prometheus.Labels{"trace_id": traceID},
		)
	} else {
		httpDuration.WithLabelValues(r.URL.Path, "200").Observe(duration)
	}

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"success"}`))
}

func main() {
	// Must expose promhttp.HandlerOpts{EnableOpenMetrics: true} for Exemplars!
	http.Handle("/metrics", promhttp.HandlerFor(
		prometheus.DefaultGatherer,
		promhttp.HandlerOpts{EnableOpenMetrics: true},
	))
	http.HandleFunc("/checkout", checkoutHandler)
	http.ListenAndServe(":8080", nil)
}
```

### Node.js / TypeScript (`@opentelemetry/api` + `pino` + `prom-client`)

```typescript
import express from 'express';
import { trace } from '@opentelemetry/api';
import pino from 'pino';
import client from 'prom-client';

const app = express();
const logger = pino();
const tracer = trace.getTracer('payment-service');

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['path', 'status'],
  buckets: [0.05, 0.1, 0.5, 1, 2.5],
  enableExemplars: true, // Enables Exemplar support in prom-client
});

app.get('/pay', async (req, res) => {
  const span = tracer.startSpan('processPayment');
  const traceId = span.spanContext().traceId;
  const start = process.hrtime();

  // 1. Structured logging with trace_id attached
  const log = logger.child({ trace_id: traceId });
  log.info({ amount: 99.5 }, 'Processing credit card transaction');

  // Simulate latency
  await new Promise((r) => setTimeout(r, 200));

  const [seconds, nanoseconds] = process.hrtime(start);
  const duration = seconds + nanoseconds / 1e9;

  // 2. Record metric with Exemplar
  httpRequestDuration.observe(
    { path: '/pay', status: '200' },
    duration
  );

  span.end();
  res.json({ status: 'approved' });
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

app.listen(8080, () => console.log('Listening on :8080'));
```

### Python (`opentelemetry` + `structlog` + `prometheus_client`)

```python
import time
from flask import Flask, request, jsonify
from opentelemetry import trace
import structlog
from prometheus_client import Histogram, generate_latest, CONTENT_TYPE_LATEST

app = Flask(__name__)
tracer = trace.get_tracer("inventory-api")
log = structlog.get_logger()

# Histogram definition
LATENCY_HISTOGRAM = Histogram(
    "http_request_duration_seconds",
    "Request latency in seconds",
    ["endpoint"],
)

@app.route("/check", methods=["GET"])
def check_inventory():
    start = time.time()
    with tracer.start_as_current_span("check_inventory_span") as span:
        trace_id = format(span.get_span_context().trace_id, "032x")
        
        # 1. Log with trace_id in context
        ctx_log = log.bind(trace_id=trace_id, endpoint="/check")
        ctx_log.info("inventory queried", sku="SKU-882")

        time.sleep(0.08) # Simulate query
        duration = time.time() - start

        # 2. Record metric
        LATENCY_HISTOGRAM.labels(endpoint="/check").observe(duration)

        return jsonify({"available": True, "trace_id": trace_id}), 200

@app.route("/metrics", methods=["GET"])
def metrics():
    return generate_latest(), 200, {"Content-Type": CONTENT_TYPE_LATEST}

if __name__ == "__main__":
    app.run(port=8080)
```

---

## 6. Practical Hands-On Verification CLI Workflows

Follow this verification loop to test that OpenMetrics exemplars and trace linking are working end to end.

### Step 1: Scrape Metrics with OpenMetrics Header

Prometheus exemplars are only transmitted over the wire when the HTTP client requests the `application/openmetrics-text` format. Verify your application endpoint with `curl`:

```bash
curl -s -H "Accept: application/openmetrics-text; version=1.0.0, text/plain;q=0.1" \
  http://localhost:8080/metrics | grep -E '# \{trace_id='
```

**Expected Wire Output:**
```
http_request_duration_seconds_bucket{path="/checkout",status="200",le="0.25"} 14 # {trace_id="4bf92f3577b34da6a3ce929d0e0e4736"} 0.124 1712498200.123
http_request_duration_seconds_bucket{path="/checkout",status="200",le="0.5"} 15 # {trace_id="4bf92f3577b34da6a3ce929d0e0e4736"} 0.124 1712498200.123
```

Notice the `# {trace_id="..."}` annotation appended to the histogram bucket count!

### Step 2: Query Grafana Loki for the Correlated Trace ID

Run a LogQL query searching for that exact trace ID to confirm that the logs can be filtered immediately:

```bash
curl -s -G "http://localhost:3100/loki/api/v1/query" \
  --data-urlencode 'query={app="order-gateway"} |= "4bf92f3577b34da6a3ce929d0e0e4736"'
```

**Expected Output:**
```json
{
  "status": "success",
  "data": {
    "resultType": "streams",
    "result": [
      {
        "stream": { "app": "order-gateway", "env": "production" },
        "values": [
          [
            "1712498200125000000",
            "{\"level\":\"info\",\"trace_id\":\"4bf92f3577b34da6a3ce929d0e0e4736\",\"path\":\"/checkout\",\"user\":\"alice\",\"msg\":\"handling checkout request\"}"
          ]
        ]
      }
    ]
  }
}
```

---

## 7. Operational Validation Checkpoints

Test your understanding of full-stack telemetry correlation with these production incident scenarios.

<details>
<summary><b>Checkpoint 1: Why don't Exemplar diamonds appear on your Grafana latency graph?</b></summary>

**Scenario:** You instrumented Go code with `ObserveWithExemplar`, but Grafana graphs show a flat line with zero clickable exemplar diamonds.

**Root Causes & Resolution:**
1. **Prometheus Feature Flag Disabled:** Prometheus must be launched with the `--enable-feature=exemplar-storage` flag. In `kube-prometheus-stack`, set `prometheus.prometheusSpec.enableFeatures: [exemplar-storage]`.
2. **Scrape Accept Header:** Prometheus must scrape the target with the OpenMetrics media type (`application/openmetrics-text`). Ensure your metrics handler uses `promhttp.HandlerOpts{EnableOpenMetrics: true}`.
3. **Grafana Data Source Configuration:** In Grafana Data Source settings for Prometheus, you must explicitly enable **Exemplars** and map the label name `trace_id` to your Tempo data source UID.
</details>

<details>
<summary><b>Checkpoint 2: How do you configure a Grafana Derived Field to handle multiple trace ID formats?</b></summary>

**Scenario:** Different services format log keys differently: some use `"trace_id":"..."`, others use `traceparent=00-...`, and legacy logs use `traceId=...`.

**Production Solution:**
Define a resilient regular expression in the Loki data source Derived Fields:

```
(?i)(?:trace_id|traceId|traceparent)["=:\s]+(?:00-)?([a-fA-F0-9]{32})
```

**Regex Breakdown:**
- `(?i)`: Case-insensitive matching.
- `(?:trace_id|traceId|traceparent)`: Matches any common field name.
- `["=:\s]+`: Matches delimiters (`="`, `:`, ` `).
- `(?:00-)?`: Optionally strips the W3C spec prefix if present.
- `([a-fA-F0-9]{32})`: Capturing Group 1. Extracts the raw 32-character hex Trace ID and passes it to Tempo's URL template: `$${__value.raw}`.
</details>

<details>
<summary><b>Checkpoint 3: What is the optimal triage traversal sequence across the three pillars during a live P1?</b></summary>

**Production Triage Sequence:**
1. **Metrics First (Detection & Scope):** Inspect Prometheus alert and Grafana dashboard. Use `sum by (service)` to identify *which* component breached its error budget and verify blast radius.
2. **Traces Second (Localization & Causality):** Click the high-latency / error exemplar on the metric graph to jump directly into Tempo. Inspect the waterfall to pinpoint the single slow network hop or failed sub-operation.
3. **Logs Third (Root Cause Diagnosis):** From the failing span in Tempo, click "Logs for this span" to jump to Loki. Inspect the exact runtime panic, SQL syntax error, or unhandled exception payload.
</details>

---

> [!cheatsheet] Correlating the Three Pillars — Master Cheat Sheet
> ### 1. Three Grafana Correlation Bridges
> - **Exemplars (Metrics → Traces):** Prometheus `--enable-feature=exemplar-storage` + OpenMetrics `# {trace_id="..."}`
> - **Trace-to-Logs (Traces → Logs):** Tempo `tracesToLogs` config querying Loki by `trace_id` + span time window
> - **Derived Fields (Logs → Traces):** Loki `derivedFields` regex capturing 32-hex `([a-fA-F0-9]{32})` → Tempo URL
>
> ### 2. P1 Triage Traversal
> - **Step 1 (Metrics):** Check alert & `sum by (service)` to gauge blast radius
> - **Step 2 (Traces):** Click high-latency/error Exemplar diamond to isolate slow span in Tempo
> - **Step 3 (Logs):** Click "Logs for this span" to read exact exception/SQL error in Loki
>
> ### 3. Correlation Verification Checklist
> - [ ] Enable `promhttp.HandlerOpts{EnableOpenMetrics: true}` on `/metrics`
> - [ ] Set `enableFeatures: [exemplar-storage]` on the `Prometheus` CR
> - [ ] Configure `derivedFields` in Loki and `tracesToLogs` in Tempo with matching `trace_id` regex

---

## Interview questions

> [!interview]
> **Why do Prometheus Exemplars not cause a cardinality explosion even though every `trace_id` is unique?**  
> Exemplars are not stored as time-series labels in Prometheus's inverted TSDB index. They are stored in a fixed-size in-memory circular buffer (default ~110,000 samples) that overwrites oldest exemplars, so memory stays bounded.

> [!interview]
> **What three pieces must be aligned for Exemplar diamonds to appear on a Grafana latency panel?**  
> First, the app must expose OpenMetrics (`EnableOpenMetrics: true`) and attach `trace_id` exemplars to histogram observations. Second, Prometheus must run with `--enable-feature=exemplar-storage`. Third, Grafana's Prometheus data source must map the `trace_id` label to the Tempo data source UID and enable Exemplars on the panel.

> [!interview]
> **Walk through how you pivot from a raw Loki error log to its distributed trace and blast radius.**  
> Click the **Derived Field** link on `trace_id` inside the Loki log line to open the full span waterfall in Tempo; then run a LogQL metric query (`sum(rate({app="..."} |= "error" [5m]))`) or check Prometheus RED panels to quantify total affected requests.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Correlating the Three Pillars Quiz](/practice/quiz/learn-obs-07-correlating-three-pillars/).

<details>
<summary><strong>1. Which Prometheus feature flag must be enabled to store Exemplars?</strong></summary>

`--enable-feature=exemplar-storage`.
</details>

<details>
<summary><strong>2. Why must `/metrics` handlers enable OpenMetrics (`EnableOpenMetrics: true`) for Exemplars?</strong></summary>

Exemplar comments (`# {trace_id="..."} 2.4 1712...`) are part of the OpenMetrics exposition format, not legacy Prometheus text format.
</details>

<details>
<summary><strong>3. Which Grafana Loki data source feature turns a `trace_id` inside a log line into a clickable link to Tempo?</strong></summary>

**Derived Fields** (`derivedFields`), using a regex capture group to extract the 32-hex `trace_id`.
</details>

<details>
<summary><strong>4. Which Grafana Tempo data source feature lets you jump from a selected span to its Loki logs?</strong></summary>

**Trace-to-Logs** (`tracesToLogs`), which builds a LogQL query scoped by service/tags and the span's timestamp window.
</details>

<details>
<summary><strong>5. In the optimal P1 triage order, what is the role of Traces between Metrics and Logs?</strong></summary>

Traces localize *which* microservice hop or database span caused the latency or failure before you inspect Logs for the exact error message.
</details>

<details>
<summary><strong>6. True or false: Attaching a unique `trace_id` to every Exemplar creates millions of new TSDB series in Prometheus.</strong></summary>

**False** — Exemplars are stored in a fixed-size circular buffer, separate from the TSDB label index.
</details>

---

## Summary

- **Universal primary key:** Embed the 32-character W3C `trace_id` in Exemplars, Tempo spans, and Loki JSON logs.
- **Metrics → Traces:** Enable OpenMetrics, `--enable-feature=exemplar-storage`, and Grafana Exemplars.
- **Traces → Logs & Logs → Traces:** Configure Tempo `tracesToLogs` and Loki `derivedFields` regexes.
- **Safe cardinality:** Exemplars use a fixed circular buffer and never bloat Prometheus TSDB series counts.
- **Next:** Move to [08 - Capstone Project](../08-capstone-project/README.md) to deploy the complete correlated stack end to end.

---

## Next

Continue to **[08-capstone-project](../08-capstone-project/README.md)** to assemble Prometheus scraping, PromQL dashboards, Loki structured logging, OpenTelemetry tracing, Alertmanager routing, and unified correlation into a production microservice capstone project.
